import {desktopGuidance} from './desktop-guidance.js';
import {plotId} from './plot-id.js';
import {areaValue} from './area-scale.js';
import {area,length,projectPoint,validLoop} from './pdf-objects.js';
import {inside} from './pdf-offset.js';
import {overlaps} from './rakba-geometry.js';
import {indexLayer,readLabels} from './parcel-align.js';
import {r as book} from './_next/static/chunks/colourNames-BoETVYye.js';
import {workbook} from './ledger.js';
import {csvRows} from './rakba-import.js';

const acre=4046.8564224;
export const id=(v,survey='SS')=>plotId(v).replace(new RegExp('^'+survey.toLowerCase()+'[-–—_:]?(?=[0-9])'),'').replace(/^(\d+)\.0+$/,'$1');
export function columns(header,survey='SS'){
 const keys=Array.from(header,v=>String(v??'').toLowerCase().replace(/[^a-z]/g,''));
 const prefix=survey.toLowerCase();
 const find=predicate=>{
  const explicit=keys.findIndex(k=>k.startsWith(prefix)&&predicate(k.slice(2)));
  return explicit>=0?explicit:keys.findIndex(k=>!/^([rs]s)/.test(k)&&predicate(k)&&k!=='')
 };
 return [find(k=>/^(plot|number|no|khesra|khesara|$)/.test(k)&&!/area|rakba|acre/.test(k)),find(k=>/acre/.test(k))]
}
const normalizeText=(objects,survey)=>objects.map(o=>o.type==='text'&&/^\s*[rs]s[\s–—:_-]*\d/i.test(o.text)?{...o,text:id(o.text,survey)}:o);
export function layerFilter(labels,mode){
 const ids=new Set(labels.map(l=>id(l.value,mode))),remaining=new Set(ids),rows=[];
 return {rows,total:ids.size,get found(){return ids.size-remaining.size},
  take(row,column){
   const key=id(row[column],mode);
   if(ids.has(key)){rows.push(row);remaining.delete(key)}
   return !remaining.size
  }
 }
}
if(typeof WorkerGlobalScope!=='undefined'&&self instanceof WorkerGlobalScope){
 self.onmessage=({data:{lines,labels,group,type,width,height,table,a,b,mode}})=>{
  const types=new Map(lines.map(o=>[o,type]));
  const {cells}=indexLayer(lines,{types},new Map(),{},{width,height},group,type);
  self.postMessage(references(table,a,b,{labels,cells},mode))
 }
}
export function surveyLayer(objects,refs,names,bm,vp,group,survey,wanted){
 const type=survey==='RS'?'red':'blue',types=new Map(refs.types);
 for(const o of objects)if(o.group===group&&o.type==='line'&&!o.filled&&!types.has(o))types.set(o,type);
 const source=normalizeText(objects,survey);
 return indexLayer(source,{...refs,types},names,bm,vp,group,type,wanted)
}
const contains=(c,p)=>p.x>=c.box.x&&p.y>=c.box.y&&p.x<=c.box.x+c.box.width&&p.y<=c.box.y+c.box.height&&inside(c.points,p);
export function references(table,a,b,layer,survey="SS"){
 if(a<0||b<0||a===b)throw Error('Choose separate '+survey+' number and acreage columns.');
 const rows=table.slice(1).map((r,i)=>({row:r.number||i+2,ss:id(r[a],survey),acres:areaValue(r[b])}));
 const byId=new Map(),counts=new Map(),labels=layer.labels.map(l=>({...l,value:id(l.value,survey)}));
 for(const l of labels){
  if(!byId.has(l.value))byId.set(l.value,[]);
  byId.get(l.value).push(l)
 }
 for(const r of rows)counts.set(r.ss,(counts.get(r.ss)||0)+1);
 function inspect(r){
  if(!/^\d+[a-z]?(?:\/\d+[a-z]?)*$/.test(r.ss))return 'Invalid '+survey+' number';
  if(counts.get(r.ss)>1)return 'Duplicate Excel number';
  if(!r.acres||!Number.isFinite(r.acres*acre))return 'Invalid acreage';
  const hits=byId.get(r.ss)||[];
  if(hits.length!==1)return hits.length?'Duplicate map label':'Label missing';
  const p=hits[0],cells=layer.cells.filter(c=>contains(c,p));
  if(cells.length!==1)return cells.length?'Ambiguous boundary':'No closed boundary';
  const c=cells[0],ps=c.points;
  if(!ps.every(v=>Number.isFinite(v.x)&&Number.isFinite(v.y))||!validLoop(ps))return 'Invalid boundary';
  if(ps.some((v,i)=>length(p,projectPoint(p,v,ps[(i+1)%ps.length]))<1e-7))return 'Label on edge';
  if(labels.some(l=>l!==p&&contains(c,l)))return 'Multiple plot labels';
  const pixels=area(ps),mpp=Math.sqrt(r.acres*acre/pixels);
  if(!(mpp>0&&Number.isFinite(mpp)))return 'Invalid scale';
  Object.assign(r,{pixels,mpp,cell:c,p});
  return ''
 }
 for(const r of rows)r.reason=inspect(r);
 const candidates=rows.filter(r=>r.cell).sort((x,y)=>x.cell.box.x-y.cell.box.x);
 for(let i=0;i<candidates.length;i++){
  const u=candidates[i],a=u.cell.box;
  for(let j=i+1;j<candidates.length;j++){
   const v=candidates[j],b=v.cell.box;
   if(b.x>=a.x+a.width)break;
   if(b.y>=a.y+a.height||a.y>=b.y+b.height)continue;
   if(overlaps(u.cell.points,v.cell.points))u.reason=v.reason='Overlapping boundaries'
  }
 }
 for(const r of rows)r.use=!r.reason;
 return rows
}
export function estimate(rows,survey="SS"){
 const selected=rows.filter(r=>r.use&&!r.reason&&r.cell&&r.pixels>0&&Number.isFinite(r.mpp)&&r.mpp>0);
 if(selected.length<5||new Set(selected.map(r=>r.ss)).size!==selected.length||new Set(selected.map(r=>r.cell)).size!==selected.length)throw Error('Select at least five distinct valid '+survey+' boundaries.');
 const sorted=selected.map(r=>r.mpp).sort((a,b)=>a-b),i=Math.floor(sorted.length/2);
 const mpp=sorted.length%2?sorted[i]:(sorted[i-1]+sorted[i])/2;
 const errors=selected.map(r=>Math.abs(mpp*mpp*r.pixels/(r.acres*acre)-1)*100);
 // The existing area calibration stores one area / pixel pair. Encode the
 // median as an equivalent reference so restoring it reproduces the estimate.
 const total=selected.reduce((s,r)=>s+r.acres,0);
 if(!Number.isFinite(total*acre/(mpp*mpp))||total<1e-12||total>=1e21)throw Error('Check the acreage values and scale.');
 return {mpp,count:selected.length,peak:Math.max(...errors),cal:{pixels:total*acre/(mpp*mpp),value:total.toFixed(12),unit:'acre',plotName:'Excel '+survey+' · '+selected.length+' plots · median estimate'}}
}
export function excelScale({objects,refs,names,bm,vp,page,live,fresh}){
 const d=document.createElement('dialog');d.className='xs-scale';
 d.innerHTML=`<header><div><small>MAP SCALE</small><h2>Estimate scale from Excel</h2></div><button data-k="close">Close</button></header>
 <p>Use at least five separate plots with recorded areas in acres. Replace all example rows with your own records. Only numbers on the selected layer are matched. Reading stops once all are found. Your Excel Mapping file stays separate.</p>
 <fieldset class="xs-survey"><legend>1 · Which area statement are you uploading?</legend>
 <label><input type="radio" name="survey" value="RS"> RS · Red map</label>
 <label><input type="radio" name="survey" value="SS"> SS · Blue map</label></fieldset>
 <div data-k="upload" hidden><div class="xs-input"><label>Excel or CSV<input type="file" accept=".xlsx,.csv" data-k="file"></label><label><span data-k="layerName"></span> boundary layer<select data-k="layer"></select></label><button data-k="sample">Excel template ↓</button></div></div>
 <div hidden data-k="controls"><div class="xs-input"><label>2 · <span data-k="plotName"></span> plot number<select data-k="ss"></select></label><label>Rakba (acre)<select data-k="area"></select></label><button data-k="match">Match plots</button></div></div>
 <p role="status" data-k="msg"></p>
 <div hidden data-k="review"><small data-k="scope"></small><div class="xs-input"><b data-k="count"></b><label><input type="checkbox" data-k="issues"> Show excluded only</label></div>
 <div class="xs-table"><table><thead><tr><th>Use</th><th>Row</th><th data-k="heading"></th><th>Acre</th><th>Map px²</th><th>Scale</th><th>Review</th></tr></thead><tbody></tbody></table></div>
 <div data-k="pages" hidden><button data-k="prev">Previous</button> <span data-k="range"></span> <button data-k="next">Next</button></div>
 <p>3 · Select reliable matches. The median of their individual scale estimates reduces the influence of unusual plots.</p>
 <div data-k="preview" hidden></div>
 <footer><button data-k="calculate">Calculate & preview</button><button class="primary" data-k="apply" disabled>Apply scale</button></footer></div>`;
 desktopGuidance(d,'Wide worksheets and boundary rows are easier to review on a larger screen. Mobile upload works; check the worksheet, columns and scale result before applying.','चौड़ी वर्कशीट और सीमा वाली पंक्तियाँ बड़ी स्क्रीन पर जाँचना आसान है। मोबाइल से फ़ाइल अपलोड हो सकती है; लागू करने से पहले वर्कशीट, कॉलम और स्केल परिणाम देखें।');
 const $=key=>d.querySelector('[data-k="'+key+'"]'),body=d.querySelector('tbody'),say=t=>$('msg').textContent=t;
 const layer=$('layer'),resolution=bm.scale*(page.userUnit||1),ratio=v=>'1:'+(v*72*resolution/.0254).toFixed(2);
 let rows=[],result,revision=0,stopWorker;
 let survey='';
 for(const radio of d.querySelectorAll('[name=survey]'))radio.onchange=()=>{
  survey=radio.value;clear();rows=[];body.replaceChildren();$('review').hidden=true;
  for(const k of ['layerName','plotName','heading'])$(k).textContent=survey;
  $('upload').hidden=false;layer.replaceChildren();
  const type=survey==='RS'?'red':'blue',other=type==='red'?'blue':'red';
  const groups=[...new Set([...refs[type].map(x=>x.o.group),...objects.filter(o=>o.type==='line'&&!o.filled&&refs.types.get(o)!==other).map(o=>o.group)])].filter(g=>bm.styles?.[g]?.opacity!==0);
  for(const group of groups)layer.add(new Option(names.get(group)||group,group));
  say(groups.length?'Select the '+survey+' statement and check the boundary layer.':'Show the '+survey+' vector layer in Edit PDF first.');
  if($('file').files[0])match(true)
 };
 function clear(){result=null;$('apply').disabled=true;$('preview').hidden=true}
 function count(){
  const n=rows.filter(r=>r.use).length,valid=rows.filter(r=>!r.reason).length;
  $('count').textContent=n+' selected · '+valid+' valid · '+(rows.length-valid)+' rejected';
  $('calculate').disabled=n<5;
  say(n<5?'Need '+(5-n)+' more valid selected plots. Excluded rows do not count.':'Review the outlines and deselect any incorrect matches.')
 }
 let start=0;
 const size=100;
 $('prev').onclick=()=>{start-=size;paint()};
 $('next').onclick=()=>{start+=size;paint()};
 function paint(){
  body.replaceChildren();
  const visible=$('issues').checked?rows.filter(r=>!r.use):rows;
  start=Math.max(0,Math.min(start,Math.floor((visible.length-1)/size)*size));
  $('pages').hidden=visible.length<=size;
  $('prev').disabled=start===0;
  $('next').disabled=start+size>=visible.length;
  $('range').textContent=(start+1)+'–'+Math.min(start+size,visible.length)+' of '+visible.length;
  body.parentElement.parentElement.scrollTop=0;
  for(const r of visible.slice(start,start+size)){
   const tr=body.insertRow(),check=document.createElement('input');
   check.type='checkbox';check.disabled=!!r.reason;check.checked=r.use;check.setAttribute('aria-label','Include row '+r.row);
   check.onchange=()=>{r.use=check.checked;clear();count();if($('issues').checked)paint()};
   tr.insertCell().append(check);
   for(const t of [r.row,r.ss||'—',r.acres||'—',r.pixels?.toFixed(2)||'—',r.mpp?ratio(r.mpp):'—'])tr.insertCell().textContent=t;
   const cell=tr.insertCell();
   if(r.reason){cell.textContent=r.reason;continue}
   const {x,y,width,height}=r.cell.box,k=Math.max(width,height)/55;
   const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
   svg.setAttribute('viewBox',[x-k*3,y-k*3,width+k*6,height+k*6].join(' '));
   svg.innerHTML='<polygon fill="#def5ee" stroke="currentColor"/><circle fill="#292865"/>';
   svg.style.color=survey==='RS'?'#bd3343':'#2559ab';svg.firstChild.setAttribute('points',r.cell.points.map(p=>p.x+','+p.y).join(' '));svg.firstChild.setAttribute('stroke-width',k);
   for(const [key,v] of Object.entries({cx:r.p.x,cy:r.p.y,r:2*k}))svg.lastChild.setAttribute(key,v);
   svg.setAttribute('aria-label',survey+' '+r.ss+' outline and label position');cell.append(svg);
   if(result){const delta=100*((result.mpp/r.mpp)**2-1);cell.append((delta>0?'+':'')+delta.toFixed(2)+'% area')}
  }
 }
 // Only keep records for numbers present on this survey layer. The last
 // needed ID may precede or follow the numerically largest plot.
 async function match(reset=false){
  const file=$('file').files[0],token=++revision;
  stopWorker?.();start=0;clear();rows=[];body.replaceChildren();
  $('review').hidden=true;$('issues').checked=false;
  if(reset===true)$('controls').hidden=true;
  const current=()=>token===revision&&d.open;
  d.removeAttribute('aria-busy');
  if(!file||!layer.value){say(!layer.value?'Show the '+survey+' vector layer first.':'Choose an area statement.');return}
  const mode=survey,group=layer.value;
  const pause=async msg=>{
   say(msg);await new Promise(resolve=>setTimeout(resolve,20));
   if(!current())throw Error('Cancelled');
  };
  d.setAttribute('aria-busy','true');
  $('msg').textContent='Opening statement…';
  $('msg').scrollIntoView({block:'nearest'});
  try{
   if(file.size>8e6)throw Error('Choose a CSV or XLSX under 8 MB.');
   await pause('Finding '+mode+' plot numbers on this layer…');
   const type=mode==='RS'?'red':'blue';
   const source=normalizeText(objects,mode);
   const labels=readLabels(source,names,group,type,new Set());
   const active=layerFilter(labels,mode);
   if(!active.total)throw Error('No '+mode+' plot numbers detected. Check the selected layer.');
   await pause('Reading statement for '+active.total+' '+mode+' plot numbers…');
   let a,b,header,seen=0,last=performance.now();
   async function collect(batch){
    if(!current())return true;
    for(const row of batch){
     if(!header){
      if(!row.some(x=>String(x).trim()))continue;
      header=row;
      if(reset===true||$('controls').hidden)mapColumns(header);
      a=+$('ss').value;b=+$('area').value;
      if(a<0||b<0||a===b)throw Error('Select two different columns. Rakba must be in acres.');
      continue
     }
     seen++;
     if(active.take(row,a))return true;
    }
    if(performance.now()-last>60){
     await pause('Reading row '+seen+' · '+active.found+' of '+active.total+' '+mode+' numbers found…');
     last=performance.now()
    }
    return false
   }
   if(/\.csv$/i.test(file.name)){
    let batch=[];
    for(const row of csvRows(await file.text())){
     batch.push(row);
     if(batch.length===96){if(await collect(batch)){batch=[];break}batch=[]}
    }
    if(batch.length)await collect(batch)
   }else await workbook(file,true,collect);
   if(!current())return;
   if(!header||!seen)throw Error('Use a header row followed by plot records.');
   if(!active.found)throw Error('No matching '+mode+' numbers on this layer. Check the plot column and layer.');
   await pause('Checking closed boundaries for '+active.found+' '+mode+' plots…');
   const table=[header,...active.rows];
   const local=()=>references(table,a,b,surveyLayer(objects,refs,names,bm,vp,group,mode,new Set()),mode);
   let matches;
   if(typeof Worker==='function'&&objects.length>300){
    try{
     const lines=objects.filter(o=>o.group===group&&o.type==='line'&&!o.filled&&(refs.types.get(o)||type)===type)
      .map(o=>({points:o.points.map(({x,y})=>({x,y})),closed:o.closed,group,type:'line'}));
     matches=await new Promise((resolve,reject)=>{
      const worker=new Worker(import.meta.url,{type:'module'});
      const finish=(fn,v)=>{worker.terminate();stopWorker=null;fn(v)};
      stopWorker=()=>finish(reject,Error('Cancelled'));
      worker.onerror=e=>{e.preventDefault();finish(reject,Error('Worker unavailable'))};
      worker.onmessage=({data})=>finish(resolve,data);
      try{worker.postMessage({lines,labels,group,type,width:vp.width,height:vp.height,table,a,b,mode})}
      catch(e){finish(reject,e)}
     })
    }catch(e){if(!current())return;matches=local()}
   }else matches=local();
   if(!current())return;
   rows=matches;
   $('scope').textContent=active.found+' of '+active.total+' '+mode+' numbers found · '+(seen-active.rows.length)+' unrelated rows skipped'+(active.found===active.total?' · Stopped at row '+active.rows.at(-1).number:'');
   $('review').hidden=false;count();paint()
  }catch(e){if(current())say(e.message)}
  finally{if(current())d.removeAttribute('aria-busy')}
 }
 function mapColumns(header){
  const defaults=columns(header,survey);
   for(const [i,key] of ['ss','area'].entries()){
    const select=$(key);select.replaceChildren(new Option('Choose column',-1));
    header.forEach((v,j)=>{
     const opt=new Option(v||'Column '+(j+1),j);
     const prefix=String(v).toUpperCase().replace(/[^A-Z]/g,'').slice(0,2);
     opt.disabled=['RS','SS'].includes(prefix)&&prefix!==survey;select.add(opt)
    });
    select.value=defaults[i]
   }
   $('controls').hidden=false;
 }
 $('file').onchange=()=>match(true);
 $('sample').onclick=()=>{
  const a=document.createElement('a');a.download=survey+'-scale.xlsx';
  a.href=URL.createObjectURL(book([{name:'Scale references',rows:[[survey+' Plot Number','Rakba (Acre)'],[survey+'-1',.025],[survey+'-2',.041],[survey+'-3',.018],[survey+'-4',.032],[survey+'-5',.056]]}]));
  a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000)
 };
 $('ss').onchange=$('area').onchange=layer.onchange=$('match').onclick=match;
 $('issues').onchange=()=>{start=0;paint()};
 $('calculate').onclick=()=>{
  try{
   result=estimate(rows,survey);paint();
   const v=live(),p=$('preview');p.hidden=false;
   p.textContent=survey+' approximate scale '+ratio(result.mpp)+' · '+result.mpp.toPrecision(7)+' m/px · '+result.count+' plots. '+(v.scale>0?'Current '+ratio(v.scale)+'. ':'')+'Largest area difference '+result.peak.toFixed(2)+'%. '+(result.peak>10?'Check unusual matches and units carefully. ':'')+'Apply updates the whole sheet. Existing boundaries stay in place. Excel Mapping drafts may need fresh review at this scale.';
   $('apply').disabled=false
  }catch(e){clear();say(e.message)}
 };
 $('apply').onclick=()=>{
  if(!result)return;
  if(!fresh()||page!==live().page){clear();say('The active map changed. Reopen Excel scale.');return}
  live().applyExcelScale(estimate(rows,survey).cal);d.close()
 };
 $('close').onclick=()=>d.close();d.onkeydown=e=>e.stopPropagation();d.onclose=()=>{revision++;stopWorker?.();d.remove()};document.body.append(d);d.showModal()
}
