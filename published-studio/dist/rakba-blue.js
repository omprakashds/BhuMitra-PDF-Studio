import {localLines} from './shared-side.js';
import {inspectJoins} from './rakba-joints.js';
import {edges,length,projectPoint} from './pdf-objects.js';
import {inside,createOffset} from './pdf-offset.js';
import {intersection} from './linework.js';
import {bounds} from './print-boundary.js';
import {newStroke} from './drawn-line.js';
import {layerPen} from './line-style.js';
import {edgeId,labelPoint} from './rakba-geometry.js';

const eps=1e-7;
const touches=(a,b)=>a.x<=b.x+b.width+eps&&b.x<=a.x+a.width+eps&&a.y<=b.y+b.height+eps&&b.y<=a.y+a.height+eps;
const on=(p,a,b)=>length(p,projectPoint(p,a,b))<eps;
const loop=points=>edges({points,closed:true});
function runs(segments,closed){
 const paths=[];
 for(const [a,b] of segments){
  if(length(a,b)<eps)continue;
  const last=paths.at(-1);
  if(last&&length(last.at(-1),a)<eps)last.push(b);
  else paths.push([a,b])
 }
 if(closed&&paths.length>1&&length(paths.at(-1).at(-1),paths[0][0])<eps){
  const tail=paths.pop();paths[0]=tail.concat(paths[0].slice(1))
 }
 return paths
}
// Adjacent source parcels can each draw the same side, in reverse order
// and with different vertex counts. Compare only the clipped remnants.
function distinctRemnants(remnants){
 const spans=[],seen=new Set(),result=[];
 for(const r of remnants){
  const o=r.o;
  r.style=JSON.stringify([o.ink,o.mm,o.draw?.width,o.rakba?.rs,o.rakba?.when]);
  if(!o.draw?.independent)for(const [a,b] of edges({points:r.points}))spans.push({a,b,style:r.style})
 }
 for(const {o,points,style} of remnants){
  if(o.draw?.independent){result.push({o,points});continue}
  const kept=[];
  for(const [a,b] of edges({points})){
   const cuts=[a,b],center={x:(a.x+b.x)/2,y:(a.y+b.y)/2};
   for(const line of localLines(spans,center,length(a,b)/2+eps)){
    if(line.style!==style)continue;
    for(const p of [line.a,line.b])if(on(p,a,b))cuts.push(p)
   }
   cuts.sort((u,v)=>length(a,u)-length(a,v));
   for(let j=1;j<cuts.length;j++){
    const u=cuts[j-1],v=cuts[j],id=style+edgeId(u,v);
    if(length(u,v)<eps||seen.has(id))continue;
    seen.add(id);kept.push([u,v])
   }
  }
  for(const ps of runs(kept,length(points[0],points.at(-1))<eps))result.push({o,points:ps})
 }
 return result
}
// Clip line intervals, including entirely enclosed strokes, collinear
// overlaps, concave re-entries and endpoints landing on the new perimeter.
function trim(o,zones,adjusted=false){
 const keep=[];let changed=adjusted;
 for(const [a,b] of edges(o)){
  const box=bounds([a,b]),near=zones.filter(z=>touches(box,z.box));
  if(!near.length){keep.push([a,b]);continue}
  const cuts=[a,b];
  for(const z of near)for(const [u,v] of z.edges){
   const hit=intersection(a,b,u,v);
   if(hit)cuts.push(projectPoint(hit,a,b));
   else for(const p of [u,v])if(on(p,a,b))cuts.push(p)
  }
  cuts.sort((p,q)=>length(a,p)-length(a,q));
  for(let j=1;j<cuts.length;j++){
   const p=cuts[j-1],q=cuts[j];
   if(length(p,q)<eps)continue;
   const mid={x:(p.x+q.x)/2,y:(p.y+q.y)/2};
   if(near.some(z=>inside(z.ring,mid)||z.edges.some(([u,v])=>on(mid,u,v)))){changed=true;continue}
   // A corner touching the middle of an outside stroke is a T junction.
   if(length(p,a)>eps||length(q,b)>eps)changed=true;
   keep.push([p,q]);
   for(const z of near)for(const t of [p,q])if(z.edges.some(([u,v])=>on(t,u,v)))z.joints.push(t)
  }
 }
 return changed?runs(keep,o.closed):null
}
// A cut divider can end midway along a long, otherwise untouched PDF
// stroke. Persist that T in the vector path too, not just the face graph.
function nodeEnds(untouched,remnants,held,replace,geometry,contacts){
 const tips=contacts.map(p=>({a:p,b:p}));
 for(const {points,o} of remnants){
  if(o.draw?.independent||length(points[0],points.at(-1))<eps)continue;
  for(const p of [points[0],points.at(-1)])tips.push({a:p,b:p})
 }
 const box=tips.length?bounds(tips.map(t=>t.a)):null;
 for(const o of untouched){
  if(!box||o.bends?.length||o.draw?.independent||o.source&&!o.linked||
     !touches(bounds(o.points),box)){geometry?.push(o);continue}
  const ps=[];
  for(const [a,b] of edges(o)){
   ps.push(a);
   const mid={x:(a.x+b.x)/2,y:(a.y+b.y)/2};
   const cuts=localLines(tips,mid,length(a,b)/2+eps).map(t=>t.a)
    .filter(p=>on(p,a,b)&&length(b,p)>eps&&length(a,p)>eps)
    .sort((p,q)=>length(a,p)-length(a,q));
   for(const p of cuts){
    if(length(ps.at(-1),p)<=eps||held.some(h=>loop(h.points).some(([u,v])=>on(p,u,v))))continue;
    ps.push(p)
   }
  }
  if(!o.closed)ps.push(o.points.at(-1));
  if(ps.length===o.points.length){geometry?.push(o);continue}
  replace(o,o.closed?[ps.concat(ps[0])]:[ps])
 }
}
export {inspectJoins};
export function blueEdit({objects,refs,names,bm,changes,page},group,updates,repairs=[],geometry=null){
 if(!group||!updates.length)throw Error('Select the blue SS layer and recalculate first.');
 if(bm.styles?.[group]?.lock)throw Error('Unlock the blue SS layer before applying.');
 const lines=objects.filter(o=>o.type==='line'&&!o.filled&&!o.removed&&o.group===group&&refs.types.get(o)==='blue');
 if(!lines.length)throw Error('Show the blue SS lines and recalculate.');
 const pen=layerPen(bm,group,names.get(group),lines,lines.find(o=>!o.draw)||lines[0]);
 const zones=updates.map(u=>({...u,box:bounds(u.ring),edges:loop(u.ring),joints:[]}));
 const next={...changes},removed=new Set(),added=[];
 // Include the new number in the same undoable vector edit as its boundaries.
 for(const z of zones)for(const [i,r] of (z.rows||[]).entries()){
  if(!r.surplus&&!r.unlabelled)continue;
  const labels=next.labels||[],scale=(bm.scale||1)*(page?.userUnit||1);
  const previous=labels.find(l=>l.group===group&&l.surplusProject===z.project&&l.surplusRS===z.id&&l.text===r.ss);
  const rest=labels.filter(l=>l!==previous);
  if(rest.some(l=>l.group===group&&l.text===r.ss))throw Error('SS '+r.ss+' is already in use. Recalculate first.');
  const part=z.parts[i],p=labelPoint(part),box=bounds(part);
  const inset=Math.min(...loop(part).map(([a,b])=>length(p,projectPoint(p,a,b))));
  const size=Math.min(8,box.height*.35/scale,1.75*inset/(scale*Math.hypot(.66*r.ss.length,1.1)));
  next.labels=[...rest,{...p,key:previous?.key||'label/'+crypto.randomUUID(),group,text:r.ss,size,angle:0,align:'center',color:'#2255bb',surplusProject:z.project,surplusRS:z.id}]
 }
 const patchPoints=new Map();
 for(const {o,index,target,blocked} of repairs){
  if(blocked)continue;
  if(!patchPoints.has(o))patchPoints.set(o,o.points.slice());
  patchPoints.get(o)[index]=target
 }
 const remnants=[],untouched=[];
 let count=0;
 function replace(o,outside){
  count++;
  if(o.source){removed.add(o.key);delete next[o.key]}
  else{
   const patch=next[o.key]||{};
   next[o.key]={...patch,removed:{...patch.removed,[o.index]:true}}
  }
  for(const points of outside)remnants.push({o,points})
 }
 for(const o of lines){
  const points=patchPoints.get(o)||o.points;
  const box=bounds(points),near=zones.filter(z=>touches(z.box,box));
  if(!near.length){untouched.push(o);continue}
  const outside=trim({...o,points},near,points!==o.points);
  if(!outside){untouched.push(o);continue}
  replace(o,outside)
 }
 // The far end of a short repair may meet another clipped stroke.
 // Split both retained and untouched carriers at that exact contact.
 const contacts=zones.flatMap(z=>(z.connections||[]).flatMap(ps=>[ps[0],ps.at(-1)]));
 if(contacts.length)for(const rem of remnants){
  const pts=[rem.points[0]];
  for(const [a,b] of edges({points:rem.points})){
   for(const p of contacts.filter(p=>on(p,a,b)&&length(p,b)>eps).sort((u,v)=>length(a,u)-length(a,v))){
    if(length(p,pts.at(-1))>eps)pts.push(p)
   }
   pts.push(b)
  }
  rem.points=pts
 }
 nodeEnds(untouched,remnants,(changes.land?.held||[]).filter(h=>h.group===group),replace,geometry,contacts);
 for(const {o,points:ps} of distinctRemnants(remnants)){
   const closed=ps.length>3&&length(ps[0],ps.at(-1))<eps;
   geometry?.push({type:'line',points:closed?ps.slice(0,-1):ps,closed,remnant:!o.draw?.independent,draw:o.draw,bends:o.bends,rakba:o.rakba,source:o.source,linked:o.linked});
   const copy=createOffset({},o,closed?ps.slice(0,-1):ps,closed,'copy/'+crypto.randomUUID()).copies[0];
   copy.linked=!o.source||!!o.linked;
   const original=o.source&&changes.copies?.find(c=>c.key===o.key);
   if(original?.rakba)copy.rakba=original.rakba;
   if(original?.inherit!=null)copy.inherit=original.inherit;
   added.push(copy)
 }
 // Node all shared sides. Each segment is drawn once even if two
 // adjacent SS plots or two RS groups use the same side.
 const seen=new Set();
 for(const z of zones){
  for(const points of z.connections||[]){
   geometry?.push({type:'line',points,closed:false,remnant:true});
   const copy=newStroke({},points,false,group,pen.ink,pen.width).copies[0];
   copy.rakba={rs:z.id,when:z.when};added.push(copy)
  }
  for(const points of z.bridges||[]){
   z.joints.push(points[1]);
   geometry?.push({type:'line',points,closed:false,remnant:true});
   const copy=newStroke({},points,false,group,pen.ink,pen.width).copies[0];
   copy.rakba={rs:z.id,when:z.when};added.push(copy)
  }
  const joints=[...z.joints,...z.parts.flat(),...zones.filter(y=>y!==z&&touches(z.box,y.box)).flatMap(y=>[...y.joints,...y.parts.flat()])];
  for(const part of z.parts){
   const segments=[];
   for(const [a,b] of loop(part)){
    const cuts=[a,...joints.filter(p=>on(p,a,b)),b].sort((p,q)=>length(a,p)-length(a,q));
    for(let i=1;i<cuts.length;i++){
     const u=cuts[i-1],v=cuts[i],id=edgeId(u,v);
     if(length(u,v)<eps||seen.has(id))continue;
     seen.add(id);segments.push([u,v])
    }
   }
   for(const ps of runs(segments,true)){
    const closed=length(ps[0],ps.at(-1))<eps;
    if(closed)ps.pop();
    geometry?.push({type:"line",points:ps,closed});
    const copy=newStroke({},ps,closed,group,pen.ink,pen.width).copies[0];
    copy.rakba={rs:z.id,when:z.when};added.push(copy)
   }
  }
 }
 if(!seen.size)throw Error('No closed divisions to apply.');
 next.copies=[...(changes.copies||[]).filter(c=>!removed.has(c.key)),...added];
 const junctions=new Map();
 for(const z of zones)if(z.parts.length)for(const {x,y} of z.joints){
  junctions.set(Math.round(x*1e6)+':'+Math.round(y*1e6),{x,y})
 }
 return {next,count,junctions:[...junctions.values()]}
}

export function previewTrim(o,ring){
 return trim(o,[{ring,edges:loop(ring),joints:[],box:bounds(ring)}])
}
