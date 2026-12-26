import {sheetTraces,matchingViews} from "./sheet-traces.js";
import {cleanNumber} from "./khesra.js";
import {splitInk,raster} from "./parcel-detail.js";

const round=n=>+n.toFixed(5);
const columns=["Khesra / plot","Decimal","Acres","Square metres","Square feet","Check","Source","X (px)","Y (px)"];
function row(label,m2,note,source,p={}){
 const areas=m2>0&&Number.isFinite(m2)?[m2/40.468564224,m2/4046.8564224,m2,m2/.09290304].map(round):[null,null,null,null];
 return [label,...areas,note,source,p.x,p.y]
}
export function pixelFactor(scale,ref,width,height,mode){
 if(scale>0&&Number.isFinite(scale)&&["area","calibrate","gps"].includes(mode))return [scale**2,mode];
 if(ref&&/^EPSG:32[67]\d\d$/.test(ref.epsg)&&width===ref.width&&height===ref.height){
   const [x,y,X,Y]=ref.bounds;
   if(X>x&&Y>y)return [(X-x)*(Y-y)/width/height,"Projected map extent · "+ref.epsg]
 }
 return scale>0&&Number.isFinite(scale)?[scale**2,"Current map scale · check calibration"]:[0,"Uncalibrated · areas left blank"]
}

// Enumerate all enclosed white regions on WMS sheets. Multiple labels in
// a single region are never allowed to generate duplicate area amounts.
export function parcels(frame,labels){
 const {width:w,height:h,ink}=frame;
 const ids=new Int32Array(ink.length),queue=new Int32Array(ink.length),regions=[null],unknown=[];
 for(let i=0;i<ink.length;i++){
   if(ids[i]||ink[i]===2)continue;
   const id=regions.length;
   let end=1,edge=false,sx=0,sy=0;
   ids[i]=id;queue[0]=i;
   const add=j=>{if(!ids[j]&&ink[j]!==2){ids[j]=id;queue[end++]=j}};
   for(let k=0;k<end;k++){
     const j=queue[k],x=j%w,y=(j-x)/w;sx+=x;sy+=y;
     if(x===0||y===0||x===w-1||y===h-1)edge=true;
     if(x)add(j-1);if(x<w-1)add(j+1);if(y)add(j-w);if(y<h-1)add(j+w)
   }
   if(edge||end<24){regions.push(null);continue}
   const mid=Math.floor(sy/end)*w+Math.floor(sx/end);
   const start=ids[mid]===id?mid:queue[Math.floor(end/2)];
   regions.push({x:start%w+.5,y:Math.floor(start/w)+.5,labels:[],size:end})
 }
 for(const p of labels){
   const x=Math.floor(p.x),y=Math.floor(p.y),r=x>=0&&y>=0&&x<w&&y<h?regions[ids[y*w+x]]:null;
   if(r)r.labels.push(p);
   else unknown.push({labels:[p],issue:"Open edge or number on line"})
 }
 return regions.filter(Boolean).concat(unknown)
}
function workerReader(WorkerClass,img,segments,signal){
 const w=new WorkerClass();
 let next=0,pending;
 function end(){w.terminate();pending?.(null)}
 signal.addEventListener("abort",end,{once:true});
 w.onmessage=({data})=>{if(data.type==="detect"&&data.id===next)pending?.(data)};
 w.onerror=()=>end();
 w.postMessage({type:"load",image:img,segments},[img.data.buffer]);
 return {close(){signal.removeEventListener("abort",end);end()},read(point,detail){
   return new Promise((resolve,reject)=>{
     if(signal.aborted)return reject(Error("Cancelled"));
     const timer=setTimeout(()=>{w.terminate();reject(Error("Detection timed out. Try a smaller sheet."))},20000);
     pending=v=>{clearTimeout(timer);pending=null;v?resolve(v):reject(Error("Detection stopped"))};
     w.postMessage({type:"detect",id:++next,point,search:true,detail})
   })
 }}
}

export async function areaBook({image,vectors,vectorWarning,segments,labels,added,scale,ref,mode,title,wms,WorkerClass,signal,progress}){
 const {width,height}=image,[factor,basis]=pixelFactor(scale,ref,width,height,mode);
 const manual=[columns],automatic=[columns],review=[columns];
 for(const p of added)manual.push(row(p.name,p.pixels*factor,p.locked?"Locked":"Added",p.layer||"Project"));
 const list=[];
 const known=new Set(vectors?.map(p=>p.value));
 for(const p of labels){
   const text=cleanNumber(p.text).replace(/^(rs|ss)[–—:_-]?(?=\d)/,'').replace(/^(\d+)\.0+$/,'$1');
   if(vectors&&known.has(text))continue;
   if(!/^\d+[a-z]?(?:\/\d+[a-z]?)*$/.test(text)){
     if(/^(?:(?:plot|khesra|खेसरा)[.:#-]?)?\d+[a-z०-९0-9/._-]*$/i.test(text))review.push(row(p.text,0,'Check number format','Sheet label',p));
   }else if(vectors)review.push(row(text,0,'No matching vector label','Sheet label',p));
   else list.push({...p,text})
 }
 const indexed=wms&&sheetTraces(image);
 if(vectors){
   for(const p of vectors){
    const issue=p.issue||(!factor?'Check scale':'');
    (issue?review:automatic).push(row(p.value,issue?0:p.pixels*factor,issue||'Vector boundary',p.source,p))
   }
 }else if(indexed){
   for(const p of indexed)automatic.push(row(p.text,p.area*factor,factor?p.check:"Check scale",p.method,p));
 }else{
 let jobs;
 if(wms){
   const frame=splitInk(image);
   jobs=parcels(frame,list);
   image=raster(frame,0,true)
 }else jobs=list.map(p=>({x:p.x,y:p.y,labels:[p]}));
 const names=new Map(),used=new Map();
 for(const p of list)if(!p.review)names.set(p.text,(names.get(p.text)||0)+1);
 let detector,failed=false;
 try{
   for(let i=0;i<jobs.length;i++){
     if(signal.aborted)throw Error("Cancelled");
     if(i%10===0)progress(i,jobs.length);
     const job=jobs[i],hits=job.labels;
     const certain=hits.filter(p=>!p.review);
     const p=certain[0]||hits[0]||job;
     const src=p.ai?"AI digit check":p.exactInk?"Printed digits":p.detailOCR||p.confidence!=null?"OCR":p.text?"Sheet label":"Unlabelled";
     let issue=job.issue||(!hits.length?"No number found":certain.length!==1?"Check number or shared boundary":names.get(p.text)>1?"Repeated number":p.confidence!=null&&p.confidence<60?"Check OCR":null);
     if(!factor&&!issue)issue="Check scale";
     if(issue&&hits.length){
       for(const h of hits)review.push(row(h.text,0,h.ai&&h.review?"Check AI number":issue,h.ai?"AI digit check":src,h));
       continue
     }
     for(const h of hits)if(h!==p)review.push(row(h.text,0,"Uncertain reading in labelled plot",h.ai?"AI digit check":src,h));
     let res;
     if(!failed)try{
       detector??=workerReader(WorkerClass,image,segments,signal);
       res=await detector.read({x:job.x,y:job.y},wms)
     }catch(err){
       if(signal.aborted)throw err;
       failed=true
     }
     if(!res){
       review.push(row(p.text||"",0,"Detection stopped · retry",src,p));
       continue
     }
     const r=res.region,b=r?.bounds;
     if(!r||!(r.pixelArea>0)||!b||res.outline?.length<3||b.minX<=0||b.minY<=0||b.maxX>=width-1||b.maxY>=height-1||
        (job.size&&(r.pixelArea<job.size*.7||r.pixelArea>job.size*1.8))){
       review.push(row(p.text||"",0,"Check boundary",src,p));continue
     }
     const key=[b.minX,b.minY,b.maxX,b.maxY,Math.round(r.pixelArea)].join();
     if(used.has(key)){
       const prev=used.get(key);
       if(prev){prev[5]="Shared boundary";prev.fill(null,1,5)}
       review.push(row(p.text||"",0,"Shared boundary",src,p));continue
     }
     const status=issue||(res.quality?.state==="needs-review"?"Check outline":"Estimate");
     const result=row(p.text||"",r.pixelArea*factor,status,src,p);
     used.set(key,result);
     (issue?review:automatic).push(result);
   }
 }finally{detector?.close()}
 }
 const estimates=[columns];
 for(const r of automatic.slice(1)){
   (r[1]==null?review:estimates).push(r);
   if(indexed&&r[1]!=null&&(r[6]==="Interior pixels"||r[5].startsWith("Excludes")||matchingViews[+r[0]-1]<2))review.push([...r])
 }
 for(const rows of [estimates,review])rows.splice(1,rows.length-1,...rows.slice(1).sort((a,b)=>String(a[0]).localeCompare(String(b[0]),"en",{numeric:true})));
 if(indexed){
   for(const rows of [estimates,review]){
     rows[0]=[...columns,"Matching views"];
     for(const r of rows.slice(1)){
       const count=matchingViews[Number(r[0])-1];
       if(count<2)r[5]+=" · check label position";
       r.push(count)
     }
   }
 }
 // Place every estimate and unresolved record in one searchable register.
 // Added plots stay separate because they may cover the same land.
 const unique=[...estimates.slice(1),...review.slice(1).filter(r=>!indexed||r[1]==null)].sort((a,b)=>Number(!a[0])-Number(!b[0])||String(a[0]).localeCompare(String(b[0]),'en',{numeric:true}));
 const summary=[["Map",title],["Area basis",basis],["Metres² per pixel",factor||null],["Added plots",manual.length-1],["Sheet estimates",estimates.length-1],["Review rows",review.length-1],
 ["Scope","All added plots and the active base sheet. Added plots may overlap estimates. Do not sum the two lists."],
 ["Review","Blank areas are unresolved. Check duplicates, unknown numbers and open lines on the map."],
 ["Coverage",vectors?"Visible PDF boundaries by layer. Unlabelled faces can include roads or other features. Check blank areas in Review.":indexed?"Dhawai RS 07 Sheet 00 · Matching views count distinct map renders with this number inside the outline. Review repeats flagged plots. Interior pixels omit boundary ink.":wms?"Enclosed regions of at least 24 pixels checked. Unlabelled regions can include roads or other features.":"Only readable labels checked. Missing text or OCR can leave plots out."],
 ["Use","Map estimates only. Verify the scale, plot numbers and boundaries before relying on areas."]];
 if(vectorWarning)summary.push(["Vector check",vectorWarning]);
 summary.push(["All plots rows",unique.length],["Register","All plots combines estimates and review records. Added plots are separate. Do not add sheet totals together."]);
 return [{name:"All plots",rows:[indexed?estimates[0]:columns,...unique]},{name:"Sheet estimates",rows:estimates},{name:"Added plots",rows:manual},{name:"Review",rows:review},{name:"Summary",rows:summary}]
}
