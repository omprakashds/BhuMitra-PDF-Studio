import {sheetTraces,traceLabels} from "./sheet-traces.js";
import {centrePaths,strokeNetwork} from "./line-display.js";
import {separateTouchingDigits,displayDigits,fixedDigits,numberIndex} from "./fixed-digits.js";
import {outlines,paint} from "./ink-contours.js";
import {detailCrop} from "./bihar-sheet.js";

// Bihar WMS draws fixed-size lettering and one-pixel strokes even on small
// geographic extents. Keep the original samples for the detector, separate
// from the heavier strokes and enlarged glyphs used only for display.
export function splitInk({width:w,height:h,data}){
 const ink=new Uint8Array(w*h), queue=[],labels=[];
 for(let i=0,j=0;i<ink.length;i++,j+=4)
   if(data[j+3]>70 && data[j]+2*data[j+1]+data[j+2]<660)ink[i]=1;
 for(let start=0;start<ink.length;start++){
   if(ink[start]!==1)continue;
   queue.length=0;queue.push(start);ink[start]=2;
   let x0=w,x1=0,y0=h,y1=0;
   for(let k=0;k<queue.length;k++){
     const i=queue[k],x=i%w,y=(i-x)/w;
     x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);
     for(let v=Math.max(0,y-1);v<=Math.min(h-1,y+1);v++)
      for(let u=Math.max(0,x-1);u<=Math.min(w-1,x+1);u++){
       const n=v*w+u;if(ink[n]===1){queue.push(n);ink[n]=2}
      }
   }
   if(y1-y0<5||y1-y0>11||x1-x0>33||x1-x0<1||queue.length<8||
      x0<2||y0<2||x1>=w-2||y1>=h-2)continue;
   for(const i of queue)ink[i]=3;
   labels.push({x0,x1,y0,y1});
 }
 labels.sort((a,b)=>a.x0-b.x0);
 const groups=[];
 for(const g of labels){
   const prev=groups.find(p=>g.x0<=p.x1+5&&Math.abs(p.y0-g.y0)<=2&&Math.abs(p.y1-g.y1)<=2&&g.x1-p.x0<56);
   if(!prev){groups.push(g);continue}
   prev.x1=Math.max(prev.x1,g.x1);prev.y0=Math.min(prev.y0,g.y0);prev.y1=Math.max(prev.y1,g.y1);
 }
 return {ink,groups,width:w,height:h}
}

// Draw a symmetric stroke around original line centres. Only thicken
// for display. Never use the display brush to bridge a detection gap.
export function raster(frame,radius,hideText){
 const {width:w,height:h,ink}=frame;
 const bytes=new Uint8ClampedArray(w*h*4);bytes.fill(255);
 const pix=new Uint32Array(bytes.buffer);
 for(let i=0;i<ink.length;i++){
   if(!ink[i])continue;
   if(ink[i]===3){if(!hideText)pix[i]=0xff000000;continue}
   const x=i%w,y=(i-x)/w;
   for(let j=Math.max(-radius,-y);j<=Math.min(radius,h-y-1);j++){
     const d=Math.floor(Math.sqrt(radius*radius-j*j));
     pix.fill(0xff000000,i+j*w-Math.min(d,x),i+j*w+Math.min(w-x,d+1))
   }
 }
 return {data:bytes,width:w,height:h}
}
export function drawDetail(image,canvas,rect,scale,zoom=0,dpr=1){
 const temp=document.createElement("canvas"),w=temp.width=image.width,h=temp.height=image.height;
 const ctx=temp.getContext("2d",{willReadFrequently:true});
 ctx.drawImage(image,0,0);image.close();
 const original={...splitInk(ctx.getImageData(0,0,w,h)),rect};
 const frame=separateTouchingDigits(original);
 const ratio=canvas.width/w;
 const desired=Math.max(0,Math.min(5*dpr,Math.max(scale*.26,zoom*dpr/800))/ratio-.5);
 const brush=Math.min(10,Math.floor(desired));
 const base=raster(frame,brush,true);
 const dest=canvas.getContext("2d");
 const stamps=[],occupied=[];
 for(const g of frame.groups){
   const gw=g.x1-g.x0+1,gh=g.y1-g.y0+1;
   const cx=g.x0+gw/2,cy=g.y0+gh/2;
   const text=displayDigits(frame,g);
   // A fragment next to a line might be only part of a longer label.
   // Keep it aligned with the original instead of enlarging it separately.
   const isolated=fixedDigits(original,g);
   let size=isolated?Math.min(42,Math.max(1,Math.min(136*dpr,Math.max(scale*3,zoom*dpr/27))/ratio/gh)):1;
   for(;size>1;size*=.8){
     const left=Math.floor(cx-gw*size/2),top=Math.floor(cy-gh*size/2);
     const right=Math.ceil(cx+gw*size/2),bottom=Math.ceil(cy+gh*size/2);
     if(left<0||top<0||right>=w||bottom>=h)continue;
     let clear=!occupied.some(b=>left<=b.right&&right>=b.left&&top<=b.bottom&&bottom>=b.top);
     for(let y=top;y<=bottom&&clear;y++)for(let x=left;x<=right;x++){
       if(base.data[(y*w+x)*4]===0||frame.ink[y*w+x]===3&&(x<g.x0||x>g.x1||y<g.y0||y>g.y1)){clear=false;break}
     }
     if(clear){occupied.push({left,right,top,bottom});break}
   }
   size=Math.max(1,size);
   stamps.push([g,cx,cy,gw,gh,size,text]);
 }
 const network=centrePaths(frame);
 const paths=network?null:outlines(w,h,i=>base.data[i*4]===0);
 dest.fillStyle="#fff";dest.fillRect(0,0,canvas.width,canvas.height);
 dest.save();dest.scale(ratio,canvas.height/h);
 if(network){
   const stroke=Math.min(9,Math.max(2,zoom/400,scale/dpr*.24))*dpr;
   strokeNetwork(dest,network,stroke/ratio);
 }else if(paths){
   paint(dest,paths,false,brush===0?.66:.91);
   if(desired>brush){
     dest.strokeStyle="#000";dest.lineJoin="round";
     dest.lineWidth=Math.min(2,2*(desired-brush));dest.stroke()
   }
 }
 else{
   ctx.putImageData(new ImageData(base.data,w,h),0,0);
   dest.drawImage(temp,0,0)
 }
 for(const [g,cx,cy,gw,gh,size,text] of stamps){
   dest.save();
   dest.translate(cx-gw*size/2,cy-gh*size/2);
   dest.scale(size,size);
   dest.fillStyle="#000";
   if(text){
     // Use a large font in local coordinates so the browser does not
     // hint the small reference glyphs before magnification.
     dest.scale(1/16,1/16);
     dest.font='160px Arial, Roboto, "Liberation Sans", sans-serif';
     dest.textAlign="center";dest.textBaseline="middle";
     dest.fillText(text,gw*8,gh*8+5,gw*16)
   }else{
     // Preserve every original stroke, including tiny counters and diagonal
     // joins. Polygon smoothing can turn one-pixel stems into triangles.
     paintOriginalInk(dest,frame,g)
   }
   dest.restore()
 }
 dest.restore();
 temp.width=temp.height=1;
 canvas.parcelFrame=original;
 return canvas
}
export function remap(hit,frame){
 const {rect:r,width:w,height:h}=frame,{region,outline}=hit;
 if(!region||!outline||outline.length<3)return null;
 const sx=r.width/w,sy=r.height/h;
 if(region.bounds.minX<=2||region.bounds.minY<=2||region.bounds.maxX>=w-3||region.bounds.maxY>=h-3)return null;
 const points=outline.map(p=>({x:r.x+p.x*sx,y:r.y+p.y*sy}));
 if(points.some(p=>!Number.isFinite(p.x+p.y)||p.x<=r.x||p.y<=r.y||p.x>=r.x+r.width||p.y>=r.y+r.height))return null;
 const x0=Math.floor(r.x+region.origin.x*sx),y0=Math.floor(r.y+region.origin.y*sy);
 const width=Math.ceil(r.x+(region.origin.x+region.width)*sx)-x0,height=Math.ceil(r.y+(region.origin.y+region.height)*sy)-y0;
 const mask=new Uint8Array(width*height);
 for(let j=0;j<height;j++)for(let i=0;i<width;i++){
   const x=Math.floor((x0+i+.5-r.x)/sx)-region.origin.x,y=Math.floor((y0+j+.5-r.y)/sy)-region.origin.y;
   if(x>=0&&y>=0&&x<region.width&&y<region.height)mask[j*width+i]=region.mask[y*region.width+x]
 }
 return {outline:points,region:{width,height,mask,origin:{x:x0,y:y0},bounds:{minX:x0,minY:y0,maxX:x0+width-1,maxY:y0+height-1},pixelArea:region.pixelArea*sx*sy},
  quality:hit.quality,detail:true,line:{offset:(hit.line?.offset||0)*sx,thickness:(hit.line?.thickness||0)*sx}}
}
export function contains(frame,p){
 const r=frame?.rect;
 return !!r&&p.x>r.x&&p.x<r.x+r.width&&p.y>r.y&&p.y<r.y+r.height
}
export function detectFrame(frame,p,WorkerClass,signal){
 const {width,height,rect}=frame;
 const point={x:(p.x-rect.x)*width/rect.width,y:(p.y-rect.y)*height/rect.height};
 return new Promise(resolve=>{
   if(signal.aborted)return resolve(null);
   const worker=new WorkerClass();
   const finish=result=>{clearTimeout(timer);worker.terminate();signal.removeEventListener("abort",abort);resolve(result)};
   const abort=()=>finish(null),timer=setTimeout(abort,12000);
   signal.addEventListener("abort",abort,{once:true});
   worker.onerror=abort;
   worker.onmessage=({data})=>{if(data.type==="detect")finish(remap(data,frame))};
   const image=raster(frame,0,true);
   worker.postMessage({type:"load",image},[image.data.buffer]);
   worker.postMessage({type:"detect",id:1,point,search:false,detail:true});
 })
}
export async function centered(sheet,p,size,signal){
 const {width,height}=sheet.mapReference;
 const side=Math.min(1750,Math.max(160,Math.round(size)));
 const w=Math.min(width,side),h=Math.min(height,side);
 const rect={x:Math.max(0,Math.min(width-w,Math.round(p.x-w/2))),y:Math.max(0,Math.min(height-h,Math.round(p.y-h/2))),width:w,height:h};
 const img=await detailCrop(sheet,rect,signal);
 if(!img)return null;
 const c=document.createElement("canvas");c.width=img.width;c.height=img.height;
 const ctx=c.getContext("2d");ctx.drawImage(img,0,0);img.close();
 const frame={...splitInk(ctx.getImageData(0,0,c.width,c.height)),rect};
 c.width=c.height=1;
 return frame
}

// Read the same pixels as the displayed sheet. Do not reuse an index across
// renders: WMS may reposition or suppress labels as the extent changes.
export async function indexBitmap(blob,ref){
 const img=await createImageBitmap(blob);
 const canvas=document.createElement("canvas");
 try{
   if(img.width!==ref.width||img.height!==ref.height)return [];
   canvas.width=img.width;canvas.height=img.height;
   const ctx=canvas.getContext("2d",{willReadFrequently:true});
   ctx.drawImage(img,0,0);
   const pixels=ctx.getImageData(0,0,img.width,img.height),list=sheetTraces(pixels);
   if(list)return traceLabels(list);
   const hits=numberIndex(splitInk(pixels));
   const seen=new Set(),dupes=new Set();
   for(const h of hits){if(seen.has(h.text))dupes.add(h.text);seen.add(h.text)}
   return hits.filter(h=>!dupes.has(h.text))
 }finally{img.close();canvas.width=canvas.height=1}
}

// Draw the union in one fill, avoiding antialias seams between adjacent runs.
export function paintOriginalInk(ctx,{ink,width},g){
 ctx.beginPath();
 for(let y=g.y0;y<=g.y1;y++){
   let start=-1;
   for(let x=g.x0;x<=g.x1+1;x++){
     if(x<=g.x1&&ink[y*width+x]===3){
       if(start===-1)start=x;
     }else if(start>=0){
       ctx.rect(start-g.x0,y-g.y0,x-start,1);
       start=-1
     }
   }
 }
 ctx.fill()
}
