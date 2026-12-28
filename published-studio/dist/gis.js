import {desktopGuidance} from './desktop-guidance.js';
import {identity} from './drawn-line.js';
import {outlines,sheetLines,byLayer} from './mauja.js';
import {area,edges,length,nodeId,projectPoint,validLoop} from './pdf-objects.js';
import {inside} from './pdf-offset.js';
import {intersection} from './linework.js';
import {rectangle,chooseBoundary,boundaryInfo} from './print-boundary.js';
import {labelObject} from './map-labels.js';

const pairs=(points,closed=true)=>edges({points,closed});
const eq=(a,b)=>a===b||JSON.stringify(a)===JSON.stringify(b);
const on=(p,a,b)=>length(p,projectPoint(p,a,b))<1e-5;
const mix=(a,b,t)=>({x:a.x+t*(b.x-a.x),y:a.y+t*(b.y-a.y)});
const clean=ps=>ps.map(({x,y})=>({x,y}));
export function containsPath(r,ps,closed=false){
 const sides=pairs(r),within=p=>Number.isFinite(p.x+p.y)&&(inside(r,p)||sides.some(([a,b])=>on(p,a,b)));
 if(!ps.every(within))return false;
 // Split at every crossing, including a run along a concave perimeter.
 return pairs(ps,closed).every(([a,b])=>{
  const ts=[0,1],d=length(a,b);
  if(!d)return true;
  for(const [c,e] of sides){
   const hit=intersection(a,b,c,e);
   if(hit)ts.push(hit.t);
   else if(on(c,a,b))ts.push(length(a,c)/d)
  }
  ts.sort((x,y)=>x-y);
  return ts.every((t,i)=>!i||within(mix(a,b,(t+ts[i-1])/2)))
 })
}
export function limits(bm){
 if(!bm)return {};
 if(!bm.limits){
  let data={};
  try{data=JSON.parse(localStorage.getItem(bm.key+':limits'))||{}}catch{}
  if(data.scale&&data.scale!==bm.scale)for(const k of ['map','plot'])if(data[k])data[k]=data[k].map(p=>mix({x:0,y:0},p,bm.scale/data.scale));
  bm.limits=data
 }
 return bm.limits
}
const rings=bm=>[limits(bm).map,limits(bm).plot].filter(Boolean);
export const locked=bm=>rings(bm).length>0;
const warning='Boundary locked. Keep edits inside and leave the perimeter in place.';
let timer;
export function tell(msg=warning){
 if(typeof document==='undefined')return;
 let box=document.getElementById('gis-notice');
 if(!box){box=document.createElement('div');box.id='gis-notice';box.role='status';document.body.append(box)}
 box.textContent=msg;clearTimeout(timer);timer=setTimeout(()=>box.remove(),2600)
}
export function allow(bm,ps,closed=false){
 if(!locked(bm)||ps&&rings(bm).every(r=>containsPath(r,ps,closed)))return true;
 tell();return false
}
export function canClose(bm,ps){
 if(!validLoop(ps)){tell('The plot crosses itself or collapses. Adjust the corner.');return false}
 return allow(bm,ps,true)
}
function safe(bm,old,now,closed,freeze=true,replacements=[]){
 for(const r of rings(bm)){
  if(!containsPath(r,old,closed)||!containsPath(r,now,closed))return false;
  if(!freeze||!old.length)continue;
  if(!preserves(r,pairs(old,closed),pairs(now,closed).concat(replacements)))return false;

 }
 return true
}
function preserves(r,before,after){
 const border=pairs(r);
  for(const [a,b] of before){
   if(after.some(([c,d])=>on(a,c,d)&&on(b,c,d)))continue;
   // Permit inserting a node along the same fixed edge.
   const d=length(a,b);
   if(!d)continue;
   const spans=segments=>segments.flatMap(([c,e])=>{
    const t=p=>((p.x-a.x)*(b.x-a.x)+(p.y-a.y)*(b.y-a.y))/(d*d);
    const x=t(c),y=t(e);
    if(length(c,mix(a,b,x))>1e-5||length(e,mix(a,b,y))>1e-5)return [];
    const lo=Math.max(0,Math.min(x,y)),hi=Math.min(1,Math.max(x,y));
    return hi-lo>1e-7?[[lo,hi]]:[]
   });
   for(const [lo,hi] of spans(border)){
    let end=lo;
    for(const [x,y] of spans(after).sort((a,b)=>a[0]-b[0]))if(x<=end+1e-7)end=Math.max(y,end);
    if(end<hi-1e-7)return false
   }
  }
 return true
}
// For vertex edits compare just the incident edges. A different part of
// an imported path may already extend beyond a traced map outline.
export function canShift(bm,old,now,closed){
 if(!locked(bm))return true;
 if(old.length!==now.length||!old.length)return safe(bm,old,now,closed);
 const moved=old.map((p,i)=>length(p,now[i])>1e-8);
 const after=pairs(now,closed);
 for(let i=0;i<after.length;i++){
  const j=(i+1)%old.length;
  if(!moved[i]&&!moved[j])continue;
  if(!safe(bm,[old[i],old[j]],after[i],false,true,after))return false
 }
 return true
}
function changes(a=[],b=[] ,key='key'){
 const x=new Map(a.map(o=>[o[key],o])),y=new Map(b.map(o=>[o[key],o]));
 return [...new Set([...x.keys(),...y.keys()])].map(k=>[x.get(k),y.get(k)]).filter(([u,v])=>!eq(u,v))
}
export function guardSurvey(bm,prev,next){
 if(!bm||!next||next===prev)return next;
 const has=locked(bm),reject=()=>{tell();return prev};
 const diff=prev.doc!==next.doc?changes(prev.doc.plots,next.doc.plots,'id'):[];
 // A split or merge may replace the parent with several new parcel IDs.
 const replacements=has&&diff.length>1?diff.flatMap(([,q])=>q&&q.id!==next.doc.openPlotId?pairs(q.points):[]):[];
 if(diff.length&&bm.review){bm.review=null;bm.revision=(bm.revision||0)+1}
 if(next.doc.openPlotId!==prev.doc.openPlotId&&prev.doc.openPlotId){
  const finished=next.doc.plots.find(p=>p.id===prev.doc.openPlotId);
  if(finished&&!canClose(bm,finished.points))return prev
 }
 for(const [p,q] of diff){
  const a=p?.points||[],b=q?.points||[],closed=q&&q.id!==next.doc.openPlotId;
  if(eq(a,b)&&(!closed||prev.doc.openPlotId!==q.id))continue;
  if(closed&&!validLoop(b)){tell('The plot crosses itself or collapses. Adjust the corner.');return prev}
  if(has&&!safe(bm,a,b,closed||!q&&p.id!==prev.doc.openPlotId,p?.id!==prev.doc.openPlotId,replacements))return reject()
 }
 const a=prev.bat,b=next.bat;
 if(has&&a!==b&&b){
  if(!eq(a?.cutPoints,b.cutPoints)&&!safe(bm,[],b.cutPoints||[],false))return reject();
  if(b.partition&&!eq(a?.partition,b.partition)){
   for(const p of b.partition.pieces||[])for(const ps of [p.points,...(p.holes||[])])if(!ps||!safe(bm,[],ps,true))return reject()
  }
 }
 return next
}
const world=(m,p)=>({x:m.a*p.x+m.c*p.y+m.e,y:m.b*p.x+m.d*p.y+m.f});
// Worked-plot locks protect the matching sheet edges. Unlike a map limit,
// they do not restrict unrelated edits to the inside of a single polygon.
export function lockedPlotConflict(plots,prev,next,objects){
 const locks=plots.filter(p=>p.locked&&!p.onSheet&&p.points?.length>=3);
 if(!locks.length)return null;
 const groups=new Map(),keys=new Set();
 const add=(group,side,points,closed)=>{
  if(!groups.has(group))groups.set(group,{before:[],after:[]});
  groups.get(group)[side].push(...pairs(points,closed))
 };
 for(const [old,now] of changes(prev.copies,next.copies)){
  for(const [copy,state,side] of [[old,prev,'before'],[now,next,'after']]){
   if(!copy)continue;
   keys.add(copy.key);
   const src=copy.draw?null:objects.find(o=>o.key===copy.source);
   const m=copy.draw?identity:src?.m;
   if(!m)return {unknown:true};
   add(copy.draw?.group??src.group,side,copy.points.map((p,i)=>world(m,state[copy.key]?.[i]||p)),copy.closed)
  }
 }
 // Undo can restore changes on a layer that was subsequently hidden.
 // A missing source transform cannot establish that the edit is safe.
 const known=new Set(objects.map(o=>o.key));
 for(const k of new Set([...Object.keys(prev),...Object.keys(next)])){
  if(!/^(p|copy)\//.test(k)||known.has(k)||keys.has(k)||eq(prev[k],next[k]))continue;
  if(locks.some(p=>!p.foundLayer||k.startsWith('copy/')||k.startsWith('p/'+p.foundLayer+'/')))return {unknown:true}
 }
 for(const o of objects){
  if(o.type!=='line'||keys.has(o.key)||eq(prev[o.key],next[o.key]))continue;
  const edit=next[o.key];
  if(!o.removed)add(o.group,'before',o.points,o.closed);
  if(!edit?.removed?.[o.index]){
   const ps=o.points.map((p,i)=>edit?.[p.at]?world(o.m,edit[p.at]):o.original[i]);
   add(o.group,'after',ps,o.closed)
  }
 }
 for(const plot of locks){
  for(const [group,{before,after}] of groups){
   if(plot.foundLayer&&plot.foundLayer!==group)continue;
   if(!preserves(plot.points,before,after))return plot;
   if(!plot.foundLayer)continue;
   // Reject new interior cuts, including a segment crossing a narrow corner.
   // An existing line retained by a replacement is not a new cut.
   const border=pairs(plot.points);
   for(const [a,b] of after){
    if(before.some(([u,v])=>on(a,u,v)&&on(b,u,v)))continue;
    const hits=[0,1];
    for(const [u,v] of border){
     const hit=intersection(a,b,u,v);
     if(hit&&hit.t>0&&hit.t<1)hits.push(hit.t)
    }
    hits.sort((x,y)=>x-y);
    for(let i=1;i<hits.length;i++){
     if(hits[i]-hits[i-1]<1e-8)continue;
     const mid=mix(a,b,(hits[i-1]+hits[i])/2);
     if(inside(plot.points,mid)&&!border.some(([u,v])=>on(mid,u,v)))return plot
    }
   }
  }
 }
 return null
}
export function permitPdf(bm,prev,next,objects){
 if(!locked(bm))return true;
 for(const labels of changes(prev.labels,next.labels)){
  const [a,b]=labels.map(l=>l?labelObject(l,bm.scale*bm.userUnit).points:[]);
  if(!safe(bm,a,b,true,false))return false
 }
 const keys=new Set([...Object.keys(prev),...Object.keys(next)].filter(k=>!['labels','copies','land'].includes(k)&&!eq(prev[k],next[k])));
 // A bend or vertex deletion replaces an entire stroke. Reconcile unchanged
 // perimeter segments across the replacement and its undo before saving.
 const copyDiff=changes(prev.copies,next.copies),replacement=[];
 for(const [,b] of copyDiff)if(b){
  const m=b.draw?identity:objects.find(o=>o.key===b.source)?.m;
  if(!m)return false;
  replacement.push(...pairs(b.points.map((p,i)=>world(m,next[b.key]?.[i]||p)),b.closed))
 }
 for(const o of objects)if(o.removed&&keys.has(o.key)&&!next[o.key]?.removed?.[o.index]){
  const ps=o.points.map((p,i)=>next[o.key]?.[p.at]?world(o.m,next[o.key][p.at]):o.original[i]);
  replacement.push(...pairs(ps,o.closed))
 }
 for(const [a,b] of copyDiff){
  const key=(a||b).key,m=(a||b).draw?identity:objects.find(o=>o.key===(a||b).source)?.m;
  if(!m)return false;
  const pts=(copy,data)=>copy?copy.points.map((p,i)=>world(m,data[key]?.[i]||p)):[];
  if(!safe(bm,pts(a,prev),pts(b,next),(a||b).closed,true,replacement))return false;
  keys.delete(key)
 }
 const checked=new Set();
 for(const o of objects){
  if(!keys.has(o.key))continue;
  checked.add(o.key);
  const edit=next[o.key];
  if(o.type==='text'){
   const {x=0,y=0,text=o.original}=edit||{},h=o.size;
   let w=text.length*.57*h,left=0,top=h,bottom=0;
   if(typeof document!=='undefined'){
    const ctx=document.createElement('canvas').getContext('2d');
    ctx.font=h+'px sans-serif';
    const t=ctx.measureText(text);
    w=Math.max(t.width,t.actualBoundingBoxRight);left=Math.max(0,t.actualBoundingBoxLeft);
    top=Math.max(h,t.actualBoundingBoxAscent);bottom=Math.max(0,t.actualBoundingBoxDescent)
   }
   const ps=rectangle({x:x-left,y:y+bottom},{x:x+w,y:y-top}).map(p=>world(o.m,p));
   if(!safe(bm,o.points,ps,true,false))return false
  }else{
   const gone=!!edit?.removed?.[o.index];
   if(gone&&o.removed)continue;
   if(gone===!!o.removed&&o.points.every(p=>eq(prev[o.key]?.[p.at],edit?.[p.at])))continue;
   const ps=gone?[]:o.points.map((p,i)=>edit?.[p.at]?world(o.m,edit[p.at]):o.original[i]);
   if(!gone&&!o.removed){
    if(!canShift(bm,o.points,ps,o.closed))return false
   }else if(!safe(bm,o.removed?[]:o.points,ps,o.closed,true,replacement))return false
  }
 }
 return checked.size===keys.size
}
export function moveShared(doc,id,i,p){
 const src=doc.plots.find(q=>q.id===id)?.points;
 if(!src?.[i])return doc;
 const adj=[src.at(i-1),src[(i+1)%src.length]].map(nodeId);
 const plots=doc.plots.map(q=>{
  const a=q.points;
  const j=q.id===id?i:doc.openPlotId===id||doc.openPlotId===q.id?-1:a.findIndex((v,k)=>nodeId(v)===nodeId(src[i])&&[a.at(k-1),a[(k+1)%a.length]].some(t=>adj.includes(nodeId(t))));
  return j<0?q:{...q,points:a.map((v,k)=>j===k?p:v),region:null,dims:undefined}
 });
 if(plots.some((q,k)=>q!==doc.plots[k]&&q.locked)){tell('Unlock the adjoining plot before moving its shared corner.');return doc}
 return {...doc,plots}
}
export function areas(list,scale){
 if(!(scale>0)||list.length<2)return;
 let delta=0;
 const values=list.map(([a,b])=>{const v=area(b)*scale**2;delta+=v-area(a)*scale**2;return v.toFixed(2)});
 tell('Shared areas · '+values.slice(0,5).join(' + ')+' m² · Total change '+delta.toFixed(2)+' m²')
}
export function preview(bm,doc,z,id,i,p){
 const next=moveShared(doc,id,i,p);
 const diff=next.plots.flatMap((q,k)=>q===doc.plots[k]?[]:[[doc.plots[k].points,q.points]]);
 if(diff.every(([a,b])=>safe(bm,a,b,true)))areas(diff,z);
 else tell()
}
// Vertical slabs split at vertices and crossings. Between events the two
// bounding lines are linear, so midpoint height gives the exact strip area.
export function audit(polys,limit,detail=false,totalsOnly=false){
 const affected=new Set(),outside=new Set();
 let covered=0,excess=0,beyond=0;
 const gaps=[],overlaps=[],xs=new Set(),lines=[];
 let invalid=0,gap=0,overlap=0;
 function add(ps,id){
  for(let [a,b] of pairs(ps)){
   if(a.x>b.x)[a,b]=[b,a];
   xs.add(a.x);xs.add(b.x);
   if(a.x!==b.x)lines.push({a,b,id,y:x=>a.y+(x-a.x)*(b.y-a.y)/(b.x-a.x)})
  }
 }
 if(limit)add(limit,-1);
 polys.forEach((p,i)=>{
  if(!validLoop(p)){invalid++;return}
  if(!detail&&limit&&Math.abs(area(p)-area(limit))<1e-5&&containsPath(limit,p,true))return;
  add(p,i)
 });
 lines.sort((a,b)=>a.a.x-b.a.x);
 let active=[],steps=0;
 for(const l of lines){
  active=active.filter(v=>v.b.x>l.a.x);
  for(const v of active){
   if(++steps>5e6)throw Error('Select a smaller layer for review.');
   const h=intersection(v.a,v.b,l.a,l.b);
   if(h)xs.add(h.x)
  }
  active.push(l)
 }
 const cuts=[...xs].sort((a,b)=>a-b);
 active=[];let j=0;
 for(let i=1;i<cuts.length;i++){
  const a=cuts[i-1],b=cuts[i],x=(a+b)/2;
  if(b-a<1e-8)continue;
  while(j<lines.length&&lines[j].a.x<=x)active.push(lines[j++]);
  active=active.filter(l=>l.b.x>x).sort((a,b)=>a.y(x)-b.y(x));
  if((steps+=active.length)>1e7)throw Error('Select a smaller layer for review.');
  const ids=new Set();let within=!limit;
  for(let k=0;k<active.length-1;k++){
   const v=active[k],w=active[k+1],id=v.id;
   if(id===-1)within=!within;else if(ids.has(id))ids.delete(id);else ids.add(id);
   const h=w.y(x)-v.y(x);
   if(h<1e-7)continue;
   if(detail){
    const strip=h*(b-a);
    if(ids.size&&!within){beyond+=strip;for(const i of ids)outside.add(i)}
    if(ids.size&&within){
     covered+=strip;excess+=strip*(ids.size-1);
     if(ids.size>1)for(const i of ids)affected.add(i)
    }
    if(!limit&&!ids.size)continue
   }
   if(!within||ids.size===1)continue;
   if(totalsOnly)continue;
   const box=[{x:a,y:v.y(a)},{x:b,y:v.y(b)},{x:b,y:w.y(b)},{x:a,y:w.y(a)}];
   if(ids.size){overlap+=h*(b-a);overlaps.push(box)}else{gap+=h*(b-a);gaps.push(box)}
  }
 }
 return {gaps,overlaps,gap,overlap,invalid,...(detail?{covered,excess,beyond,affected,outside}:{})}
}
export function monitor(ref){
 let frame,c,last,before;
 function tick(){
  frame=requestAnimationFrame(tick);
  const live=ref.current,bm=live?.page?.bm,stage=document.querySelector('.map-stage');
  const btn=document.querySelector('#gis-button'),limitsNow=limits(bm);
  if(btn){
   const isHi=document.documentElement.lang==='hi';
   const isLocked=locked(bm);
   const label=isHi
    ?(isLocked?(limitsNow.plot?(limitsNow.map?'नक्शा + प्लॉट अनलॉक':'प्लॉट अनलॉक'):limitsNow.mauja?'मौजा सीमा अनलॉक':'नक्शा अनलॉक'):'मौजा सीमा लॉक')
    :(isLocked?(limitsNow.plot?(limitsNow.map?'Map + Plot Unlock':'Plot Unlock'):limitsNow.mauja?'Mauja Boundary Unlock':'Map Unlock'):'Mauja Boundary Lock');
   const stateKey=(isHi?'hi:':'en:')+(isLocked?'1:':'0:')+label;
   if(btn.dataset.bmState!==stateKey){
    btn.dataset.bmState=stateKey;
    btn.setAttribute('aria-pressed',isLocked?'true':'false');
    btn.setAttribute('aria-label',label);
    btn.title=isHi?(isLocked?'सीमा लॉक हटाएँ या बदलें':'मौजा सीमा लॉक करें'):(isLocked?'Unlock or edit boundary lock':'Lock Mauja boundary');
    const icon=isLocked
     ?'<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 7.3-2.2"/></svg>'
     :'<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>';
    btn.innerHTML=icon+'<span>'+label+'</span>';
   }
  }
  if(!stage||!bm||!locked(bm)&&!bm.review){c?.remove();c=null;return}
  const v=live.viewport();if(!v)return;
  if(!c||c.parentNode!==stage){
   c?.remove();c=document.createElement('canvas');c.className='studio-selection gis-overlay';c.style.zIndex=6;stage.append(c);last=null
  }
  const z=devicePixelRatio,w=stage.clientWidth,h=stage.clientHeight;
  const key=[w,h,z,v.tx,v.ty,v.scale,v.rotation,bm.revision].join();
  if(key===last&&bm===before)return;
  last=key;before=bm;
  c.width=w*z;c.height=h*z;const g=c.getContext('2d');
  g.scale(z,z);g.translate(v.tx,v.ty);g.rotate(v.rotation);g.scale(v.scale,v.scale);
  function path(ps){ps.forEach(({x,y},i)=>i?g.lineTo(x,y):g.moveTo(x,y));g.closePath()}
  if(bm.review){g.fillStyle=bm.review.color;g.beginPath();bm.review.boxes.forEach(path);g.fill()}
  for(const [ps,color] of [[limitsNow.map,'#5242cd'],[limitsNow.plot,'#008564']])if(ps){
   g.beginPath();path(ps);g.strokeStyle='#ffffffbb';g.lineWidth=4/v.scale;g.stroke();
   g.setLineDash([9/v.scale,4/v.scale]);g.lineWidth=2.5/v.scale;g.strokeStyle=color;g.stroke();g.setLineDash([])
  }
 }
 tick();return ()=>{cancelAnimationFrame(frame);c?.remove()}
}
export function openGIS(page,live,detect=false){
 if(!page?.bm)return;
 const bm=page.bm,L=limits(bm),dock=document.querySelector('.pdf-dock'),view=live(),vp=page.getViewport({scale:bm.scale});
 const d=document.createElement('dialog');d.className='studio-dialog gis';
 d.innerHTML='<header><h2>Boundary lock</h2><button>Done</button></header><p>Keep edits within a fixed outline. Locks apply to this PDF page on this device. They won’t print.</p><section></section><section></section><h3>Check boundaries</h3><p>Review closed shapes for overlaps. Lock an outline to check uncovered land, including roads. The outline itself is excluded.</p><div></div><output role="status"></output>';
 d.querySelector('button').onclick=()=>d.close();d.onclose=()=>d.remove();
 desktopGuidance(d,'Tracing the full Mauja outline and checking detected boundaries is easier with a large map view. On mobile, zoom around the whole outline and inspect the candidate before locking; you can unlock it here if needed.','पूरी मौजा सीमा ट्रेस करना और पहचानी गई सीमाएँ जाँचना बड़े नक्शे पर आसान है। मोबाइल पर लॉक से पहले पूरी सीमा ज़ूम करके देखें; ज़रूरत हो तो यहीं अनलॉक कर सकते हैं।');
 const out=d.querySelector('output'),row=d.querySelector('div');
 const action=(el,label,fn)=>{const b=document.createElement('button');b.textContent=label;b.onclick=fn;el.append(b);return b};
 const refresh=()=>{bm.revision=(bm.revision||0)+1};
 const describe=ps=>view.scale>0?view.format(area(ps)*view.scale**2):area(ps).toFixed(1)+' px²';
 function set(k,ps,mauja=false){
  try{
   if(ps)boundaryInfo(ps,page);
   const data={...L,[k]:ps?clean(ps):null,scale:bm.scale};
   if(k==='map')data.mauja=!!ps&&mauja;
   if(data.map&&data.plot&&!containsPath(data.map,data.plot,true))throw Error('The plot must be inside the map. Check both outlines.');
   localStorage.setItem(bm.key+':limits',JSON.stringify(data));
   bm.limits=data;bm.review=null;refresh();window.dispatchEvent(new Event("bm-map-limit"));d.close();tell(ps?(k==='map'&&mauja?'Mauja boundary lock · ':'Boundary locked · ')+describe(ps):'Boundary unlocked')
  }catch(e){if(!d.open){openGIS(page,live);document.querySelector('.gis output').textContent=e.message}else out.textContent=e.message}
 }
 const selected=dock?.gis?.();
 function maujaPanel(el){
  const p=document.createElement('p');p.textContent='Find the outer line of the village. Review the full perimeter before locking it. For scans, trace the mauja manually.';el.append(p);
  const source=document.createElement('select');source.setAttribute('aria-label','Mauja boundary source');
  source.add(new Option('Visible PDF layers · separately','pdf'));
  if(selected?.lines)source.add(new Option('Current PDF layer','layer'));
  if(view.plots.some(q=>q.id!==view.open))source.add(new Option('Saved plot outlines','plots'));
  source.add(new Option('Combine visible PDF layers','combined'));
  el.append(source);
  const feedback=document.createElement('output');
  const find=action(el,'Detect mauja boundary',async()=>{
   find.disabled=source.disabled=true;
   feedback.textContent='Following connected boundaries…';
   try{
    await new Promise(resolve=>setTimeout(resolve,30));
    const lines=source.value==='plots'?view.plots.filter(q=>q.id!==view.open).map(q=>({type:'line',points:q.points,closed:true})):
     source.value==='layer'?selected.lines.filter(o=>o.group===selected.group):selected?.lines||await sheetLines(page,view.config);
    if(!d.open||live().page!==page)return;
    const options=source.value==='combined'?outlines(lines,vp.width,vp.height):byLayer(lines,vp.width,vp.height);
    const names=new Map(await bm.doc.getOptionalContentConfig());
    if(!d.open||live().page!==page)return;
    if(!options.length){feedback.textContent='No closed village outline found. Try another layer or trace the mauja. Open gaps are left unjoined.';return}
    d.close();
    const preview=i=>{
     const {points:ps,group}=options[i];
     const name=source.value==='plots'?'Saved plots':!group?'Combined layers':names.get(group)?.name||(group==='base'?'Page content':group);
     view.focusObject(ps);
     chooseBoundary({page,live,polygon:true,previous:ps,title:'Mauja preview',review:{
      count:options.length,index:i,change:preview
     },describe:points=>name+' · '+describe(points)+' · Verify all village edges. Only this outline will lock.',
      done:points=>points?set('map',points,true):openGIS(page,live)})
    };
    preview(0)
   }catch(e){feedback.textContent=e.message||'Could not read the lines. Trace the mauja manually.'}
   finally{find.disabled=source.disabled=false}
  });
  find.className='primary';if(detect)queueMicrotask(()=>{if(d.open)find.click()});
  action(el,'Trace mauja',()=>{
   d.close();chooseBoundary({page,live,polygon:true,title:'Trace mauja',describe,done:ps=>ps?set('map',ps,true):openGIS(page,live)})
  });
  el.append(feedback)
 }

 d.querySelectorAll('section').forEach((el,i)=>{
  const k=i?'plot':'map',ps=L[k],title=i?'Plot':L.mauja||!ps?'Whole mauja':'Whole map';
  const h=document.createElement('h3');h.textContent=title+' · '+(ps?'Locked':'Unlocked');el.append(h);
  if(ps){
   const p=document.createElement('p');p.textContent=describe(ps);el.append(p);
   action(el,'Locate',()=>{d.close();view.focusObject(ps)});
   action(el,'Unlock '+(!i&&L.mauja?'mauja':k),()=>set(k,null));return
  }
  if(!i){
   maujaPanel(el);
   const more=document.createElement('details');more.innerHTML='<summary>Other map limits</summary>';el.append(more);el=more
  }
  if(!i)action(el,'Full PDF page',()=>set(k,rectangle({x:0,y:0},{x:vp.width,y:vp.height})));
  if(selected?.ring)action(el,'Use PDF outline',()=>set(k,selected.ring));
  if(view.activePlot)action(el,'Use selected plot',()=>set(k,view.activePlot.points));
  for(const polygon of (i?[true,false]:[false]))action(el,polygon?'Trace '+k:'Rectangle',()=>{
   d.close();chooseBoundary({page,live,polygon,title:title+' lock',describe,done:p=>p?set(k,p):openGIS(page,live)})
  })
 });
 function check(ps){
  out.replaceChildren();
  if(!ps.length){out.textContent='No closed shapes to review.';return}
  try{
   const ref=L.plot||L.map,r=audit(ps,ref);
   out.textContent=ps.length+' shapes · '+r.invalid+' invalid · '+(ref?'Inside '+(L.plot?'plot':'map'):'Overlaps only');
   for(const [label,n,boxes,color] of [['Overlaps',r.overlap,r.overlaps,'#ec284e99'],['Gaps',r.gap,r.gaps,'#f59e0bb0']]){
    if(label==='Gaps'&&!ref)continue;
    const value=view.scale>0?(n*view.scale**2).toFixed(3)+' m²':n.toFixed(2)+' px²';
    action(out,label+' · '+value,()=>{
     bm.review={boxes,color};refresh();d.close();view.focusObject(boxes.flat())
    }).disabled=!boxes.length
   }
  }catch(e){out.textContent=e.message}
 }
 action(row,'Saved plots',()=>check(view.plots.filter(p=>p.id!==view.open).map(p=>p.points)));
 if(selected)action(row,'PDF layer',()=>check(selected.polys));
 if(bm.review)action(row,'Clear highlight',()=>{bm.review=null;refresh();d.close()});
 document.body.append(d);d.showModal()
}
