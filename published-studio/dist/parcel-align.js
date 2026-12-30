import {layerFamily} from './layers.js';
import {plotId} from './plot-id.js';
import {union} from './plot-union.js';
import {outlines} from './mauja.js';
import {area,edges,length,nodeId,projectPoint,validLoop,commitVertex} from './pdf-objects.js';
import {inside} from './pdf-offset.js';
import {bounds} from './print-boundary.js';
import {localCheck} from './point-motion.js';
import {intersection,replacePaths} from './linework.js';
import {colour,localLines} from './align.js';

const clean=t=>String(t).trim().toLowerCase().replace(/[०-९]/g,d=>String(d.charCodeAt(0)-2406));
export const numbers=t=>[...new Set(clean(t).split(/[\s,;।]+/).filter(Boolean))];
const contains=(b,p)=>p.x>=b.x&&p.y>=b.y&&p.x<=b.x+b.width&&p.y<=b.y+b.height;
const overlaps=(a,b)=>a.x<=b.x+b.width&&b.x<=a.x+a.width&&a.y<=b.y+b.height&&b.y<=a.y+a.height;
const mid=(a,b)=>({x:(a.x+b.x)/2,y:(a.y+b.y)/2});
const sides=points=>edges({points,closed:true});
function closest(p,poly){
 let q,d=Infinity;
 for(const [a,b] of sides(poly)){
  const r=projectPoint(p,a,b),gap=length(p,r);
  if(gap<d){d=gap;q=r}
 }
 return {q,d}
}
// ArcGIS often writes boundaries and label text to sibling OCGs, then
// positions each digit with a separate Tj inside one BT/ET text object.
export const layerKey=name=>name?.replace(/\s+-\s+Default$/i,'').trim().toLowerCase();
export function readLabels(objects,names,group,type,wanted){
 const labels=[],name=layerFamily(names.get(group));
 let last=null;
 for(const o of objects){
  if(o.type!=='text'||o.group!==group&&(!name||layerFamily(names.get(o.group))!==name))continue;
  const ink=o.color||o.ink;
  if(ink&&type!=='other'&&colour({group,ink},new Map(),{})===(type==='red'?'blue':'red'))continue;
  const value=clean(o.text).replace(/[⁄∕]/g,'/').replace(/\s+/g,'');
  if(!value)continue;
  const [a,b,c]=o.points,h=length(b,c),w=length(a,b);
  const part={keys:[o.key],value,start:a,end:b,center:mid(a,c),h,group:o.group,run:o.textRun};
  if(last&&part.run!=null&&last.run===part.run&&last.group===part.group&&h>0&&w>0&&
    Math.abs(last.h-h)<h*.2&&length(last.end,a)<.38*h){
   const dx=(b.x-a.x)/w,dy=(b.y-a.y)/w;
   const gap=(a.x-last.end.x)*dx+(a.y-last.end.y)*dy;
   const off=(a.y-last.end.y)*dx-(a.x-last.end.x)*dy;
   if(gap>-.31*h&&Math.abs(off)<.15*h){
    last.keys.push(o.key);last.value+=value;last.end=b;last.center=mid(last.start,c);continue
   }
  }
  labels.push(part);last=part
 }
 if(wanted)for(const part of labels)part.value=plotId(part.value);
 return labels.filter(p=>wanted?.has(p.value)||/^\d+[a-z]?(?:\/\d+[a-z]?)*$/.test(p.value)).map(p=>({...p.center,value:p.value,keys:p.keys}))
}
function junctions(lines){
 const unique=new Map(),cache=new Map();
 for(const o of lines)for(const p of o.points)unique.set(nodeId(p),{a:p,b:p});
 const vertices=[...unique.values()];
 return (a,b)=>{
  const key=spanKey(a,b);
  if(!cache.has(key)){
   const centre=mid(a,b),radius=length(a,b)/2+1e-5,ps=[];
   for(const {a:p} of localLines(vertices,centre,radius)){
    if(p.x<Math.min(a.x,b.x)-1e-5||p.y<Math.min(a.y,b.y)-1e-5||p.x>Math.max(a.x,b.x)+1e-5||p.y>Math.max(a.y,b.y)+1e-5)continue;
    if(nodeId(p)===nodeId(a)||nodeId(p)===nodeId(b)||length(p,a)<=1e-5||length(p,b)<=1e-5)continue;
    if(length(p,projectPoint(p,a,b))<1e-5)ps.push({x:p.x,y:p.y})
   }
   cache.set(key,ps)
  }
  return cache.get(key).slice().sort((p,q)=>length(a,p)-length(a,q))
 }
}
export function indexLayer(objects,refs,names,bm,vp,group,type,wanted){
 let lines=objects.filter(o=>o.group===group&&refs.types.get(o)===type&&!o.filled);
 const labels=readLabels(objects,names,group,type,wanted);
 // Native closed parcel paths do not need intersection reconstruction.
 const rings=lines.every(o=>o.closed)?lines.filter(o=>validLoop(o.points)).map(({points})=>({points,size:area(points)})):outlines(lines,vp.width,vp.height,true);
 // A PDF may draw the same side once as A—B and once as A—J—B.
 // Node both representations before fitting. Never snap nearby roads or
 // invent a junction at a crossing between two uninterrupted strokes.
 if(type==='blue'){
  const join=junctions(lines);
  lines=lines.map(o=>{
   if(o.bends?.length)return o;
   const points=expandPath(o,join);
   return points.length===o.points.length?o:{...o,points,noded:true}
  });
  for(const c of rings)c.points=expandPath({points:c.points,closed:true},join)
 }
 const cells=rings.map(c=>({...c,box:bounds(c.points)}));
 const segments=lines.flatMap(o=>edges(o).map(([a,b])=>({a,b,o,box:bounds([a,b])})));
 return {held:bm.changes?.land?.held||[],lines,labels,cells,segments,group,locked:bm.styles?.[group]?.lock}
}
function at(index,p){return index.cells.filter(c=>contains(c.box,p)&&inside(c.points,p))}
function corners(pts){
 return pts.filter((p,i)=>length(p,projectPoint(p,pts[(i+pts.length-1)%pts.length],pts[(i+1)%pts.length]))>1e-5)
}
// Preserve every blue junction. Match red bends in cyclic order, then
// distribute extra blue vertices along the corresponding straight side.
function fitRing(red,blue,tol){
 const r=corners(red),n=blue.length,m=r.length;
 const winding=pts=>sides(pts).reduce((s,[a,b])=>s+a.x*b.y-b.x*a.y,0);
 if(winding(r)*winding(blue)<0)r.reverse();
 if(m<3||n<m||n*m>2000000)return;
 const options=r.map(p=>blue.map((q,i)=>({i,d:length(p,q)})).filter(v=>v.d<=tol));
 if(options.some(a=>!a.length))return;
 if(options.reduce((n,a)=>n+a.length,0)>10000)return;
 const first=options.reduce((best,item,i)=>item.length<options[best].length?i:best,0);
 let budget=500000;
 let best;
 for(const start of options[first]){
  const at=i=>blue[(i+start.i)%n],target=j=>r[(first+j)%m];
  let layer=[{i:0,cost:0}];
  for(let j=1;j<=m&&layer.length;j++){
   const next=[],a=target(j-1),b=target(j);
   const ends=j===m?[{i:n,d:start.d}]:options[(first+j)%m].map(t=>({i:(t.i-start.i+n)%n,d:t.d}));
   for(const {i,d} of ends){
    let step;
    for(const prev of layer){
     if(--budget<0)return;
     if(prev.i>=i)continue;
     let cost=prev.cost+d*d,points=[],last=a;
     for(let k=prev.i+1;k<i;k++){
      const p=at(k),q=projectPoint(p,a,b),gap=length(p,q);
      if(gap>tol||length(q,a)<=length(last,a)+.002||length(q,b)<.002){cost=Infinity;break}
      points.push(q);last=q;cost+=gap*gap
     }
     // Closely spaced vertices may project to the same corner. Retain
     // their order using original distance along this side instead.
     if(!Number.isFinite(cost)&&i-prev.i>1){
      const span=[0];
      for(let k=prev.i+1;k<=i;k++)span.push(span.at(-1)+length(at(k-1),at(k)));
      cost=prev.cost+d*d;points=[];
      for(let k=prev.i+1;k<i;k++){
       const t=span[k-prev.i]/span.at(-1),q={x:a.x+t*(b.x-a.x),y:a.y+t*(b.y-a.y)};
       const gap=length(at(k),q);
       if(gap>tol){cost=Infinity;break}
       points.push(q);cost+=gap*gap
      }
     }
     if(Number.isFinite(cost)&&(!step||cost<step.cost))step={i,cost,prev,points:[a,...points]}
    }
    if(step)next.push(step)
   }
   layer=next
  }
  if(!layer.length||best&&best.cost<=layer[0].cost)continue;
  const moves=new Map();
  for(let step=layer[0];step.prev;step=step.prev)step.points.forEach((p,k)=>moves.set(nodeId(at(step.prev.i+k)),p));
  best={cost:layer[0].cost,moves}
 }
 return best?.moves
}
// Match a displaced parcel only when its perimeter still follows the same
// shape. Check both directions so a narrow remnant cannot match a whole lot.
function displacedFit(red,blue,size,box){
 const unit=Math.sqrt(size),limit=Math.min(unit*.225,Math.min(box.width,box.height)*.23);
 if(blue.length*red.length>2000000)return;
 const center=ps=>{
  let x=0,y=0,s=0;
  for(const [a,b] of sides(ps)){
   const d=a.x*b.y-b.x*a.y;
   x+=(a.x+b.x)*d;y+=(a.y+b.y)*d;s+=d
  }
  return {x:x/(3*s),y:y/(3*s)}
 };
 const a=center(red),b=center(blue);
 if(length(a,b)>unit*.18)return;
 const shifted=blue.map(p=>({x:p.x+a.x-b.x,y:p.y+a.y-b.y}));
 for(const [from,to] of [[red,shifted],[shifted,red]]){
  for(const [p,q] of sides(from)){
   if([p,mid(p,q)].some(v=>closest(v,to).d>unit*.095))return
  }
 }
 let moves=fitRing(red,blue,limit);
 if(moves)return {moves,inserts:[]};
 // Add missing intermediate target corners on straight blue spans. Their
 // source positions must be interior to a unique corresponding blue edge.
 const splits=new Map(),es=sides(blue);
 for(const [j,p] of red.entries()){
  const chord=projectPoint(p,red[(j+red.length-1)%red.length],red[(j+1)%red.length]);
  // Never introduce a new major corner in place of an existing junction.
  if(length(p,chord)>unit*.045||length(p,chord)<1e-5||shifted.some(q=>length(p,q)<unit*.04))continue;
  let best;
  for(let i=0;i<blue.length;i++){
   const u=shifted[i],v=shifted[(i+1)%blue.length],q=projectPoint(p,u,v),d=length(q,p);
   if(d>unit*.06||Math.min(length(q,u),length(q,v))<unit*.025||best&&best.d<=d)continue;
   best={i,d,t:length(q,u)/length(u,v)}
  }
  if(!best)continue;
  const {i,t}=best,[u,v]=es[i],q={x:u.x+t*(v.x-u.x),y:u.y+t*(v.y-u.y)};
  if(!splits.has(i))splits.set(i,[]);
  splits.get(i).push(q)
 }
 if(!splits.size)return;
 const expanded=[],inserts=[];
 for(const [i,[u,v]] of es.entries()){
  expanded.push(u);
  const ps=splits.get(i);
  if(!ps)continue;
  ps.sort((p,q)=>length(u,p)-length(u,q));
  expanded.push(...ps);inserts.push({u,v,ps})
 }
 moves=fitRing(red,expanded,limit);
 if(moves)return {moves,inserts,expanded}
}
// When the two surveys sampled the same sides differently, use mutual
// corner pairs as anchors. Walk each span in boundary order, preserving
// every existing junction and inserting only missing target bends.
function followOutline(red,blue,unit){
 const winding=ps=>sides(ps).reduce((s,[p,q])=>s+p.x*q.y-p.y*q.x,0);
 const r=corners(red),n=blue.length,m=r.length;
 if(m<3||n*m>250000||n+m>2500)return;
 if(winding(r)*winding(blue)<0)r.reverse();
 const nearest=(p,ps)=>ps.reduce((best,q,i)=>length(p,q)<length(p,ps[best])?i:best,0);
 const anchors=[];
 blue.forEach((p,i)=>{
  const j=nearest(p,r);
  if(length(p,r[j])<unit*.225&&nearest(r[j],blue)===i)anchors.push({i,j})
 });
 if(anchors.length<3)return;
 const moves=new Map(),expanded=[],inserts=[];
 let turns=0;
 function walk(ps,start,end){
  const path=[ps[start]],d=[0];
  for(let k=(start+1)%ps.length;;k=(k+1)%ps.length){
   d.push(d.at(-1)+length(path.at(-1),ps[k]));path.push(ps[k]);
   if(k===end)break
  }
  return {path,d,total:d.at(-1)}
 }
 const blend=(a,b,t)=>({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t});
 for(let k=0;k<anchors.length;k++){
  const a=anchors[k],b=anchors[(k+1)%anchors.length];
  if(b.j<a.j&&++turns>1)return;
  const from=walk(blue,a.i,b.i),to=walk(r,a.j,b.j);
  if(Math.min(from.total,to.total)<1e-5)return;
  let j=0;
  for(let i=0;i<from.path.length-1;i++){
   const u=from.path[i],v=from.path[i+1],ps=[];
   const lo=from.d[i]/from.total*to.total,hi=from.d[i+1]/from.total*to.total;
   if(hi-lo<1e-5)return;
   const dest=blend(to.path[j],to.path[j+1],(lo-to.d[j])/(to.d[j+1]-to.d[j]));
   if(length(dest,u)>unit*.23)return;
   moves.set(nodeId(u),dest);expanded.push(u);
   while(j+1<to.path.length-1&&to.d[j+1]<hi-1e-7){
    const q=blend(u,v,(to.d[++j]-lo)/(hi-lo));
    if(length(q,to.path[j])>unit*.23||Math.min(length(q,u),length(q,v))<.002)return;
    moves.set(nodeId(q),to.path[j]);ps.push(q);expanded.push(q)
   }
   if(j+1<to.path.length-1&&Math.abs(to.d[j+1]-hi)<=1e-7)j++;
   if(ps.length)inserts.push({u,v,ps})
  }
 }
 if(turns!==1||moves.size!==expanded.length)return;
 return {moves,expanded,inserts}
}
function overlapRatio(r,b){
 if(r.length*b.length>250000)return 0;
 const combined=union([r,b]);
 return combined.length?(area(r)+area(b))/area(combined)-1:0
}
const spanKey=(a,b)=>[nodeId(a),nodeId(b)].sort().join('/');
function onPerimeter(a,b,ring){
 return [a,mid(a,b),b].every(p=>closest(p,ring).d<1e-5)
}
function expandPath(o,between){
 return o.points.flatMap((a,i)=>[a,...(o.closed||i+1<o.points.length?between(a,o.points[(i+1)%o.points.length]):[])])
}
function splitter(splits){
 return (a,b)=>splits.size?[...(splits.get(spanKey(a,b))||[])].sort((p,q)=>length(a,p)-length(a,q)):[]
}
// Test the final geometry, including inserted bends. A straight chord
// through an inserted vertex is not part of the resulting boundary.
function failsCheck(o,moves,between){
 if(!o.points.some(p=>moves.has(nodeId(p))))return false;
 const ps=expandPath(o,between);
 if(o.bends?.length||!localCheck(ps,o.closed,moves)(moves))return true;
 return o.closed&&ps.length!==o.points.length&&!validLoop(ps.map(p=>moves.get(nodeId(p))||p))
}
const connections=new WeakMap();
function linksFor(blue){
 if(connections.has(blue))return connections.get(blue);
 const nodes=new Map();
 function connect(a,b,o){
  const key=nodeId(a);
  if(!nodes.has(key))nodes.set(key,{links:new Map(),objects:new Set()});
  const node=nodes.get(key);
  node.links.set(nodeId(b),b);node.objects.add(o)
 }
 for(const {a,b,o} of blue.segments){connect(a,b,o);connect(b,a,o)}
 connections.set(blue,nodes);return nodes
}
// A short subdivision of an adjoining side can be overtaken by its
// moving endpoint. Taper displacement at the next fixed point. Never
// carry it past a junction, a curve or an unrelated plot corner.
function easeConnections(blue,objects,moves,between,unit){
 const blocked=objects.filter(o=>failsCheck(o,moves,between));
 if(!blocked.length)return [];
 const nodes=linksFor(blue),extra=new Map(),check=new Set(objects);
 for(const o of blocked)for(const edge of edges(o)){
  const [a,b]=moves.has(nodeId(edge[0]))?edge:[edge[1],edge[0]];
  const target=moves.get(nodeId(a)),key=nodeId(b);
  if(!target||moves.has(key))continue;
  const shift=length(a,target),ab=length(a,b),node=nodes.get(key);
  if(shift<1e-6||ab>Math.min(unit*.1,shift*2.5)||node?.links.size!==2)continue;
  const c=[...node.links.values()].find(p=>nodeId(p)!==nodeId(a));
  if(!c||moves.has(nodeId(c)))continue;
  const bc=length(b,c);
  if(!bc||!ab||((b.x-a.x)*(c.x-b.x)+(b.y-a.y)*(c.y-b.y))<.75*ab*bc)continue;
  if(length(target,c)<.3*length(a,c)||(target.x-c.x)*(a.x-c.x)+(target.y-c.y)*(a.y-c.y)<=0)continue;
  const weight=bc/(ab+bc),to={x:b.x+(target.x-a.x)*weight,y:b.y+(target.y-a.y)*weight};
  if(extra.has(key)&&length(extra.get(key).to,to)>1e-5)return null;
  for(const item of node.objects)check.add(item);
  extra.set(key,{from:b,to,a,c})
 }
 if(!extra.size)return null;
 for(const [key,{to}] of extra)moves.set(key,to);
 if([...check].some(o=>failsCheck(o,moves,between)))return null;
 return [...extra.values()]
}
export function inspect(id,red,blue){
 const row={id},skip=status=>({...row,status});
 if(!red.labels.length)return skip('No readable red labels · check Layers');
 const hits=red.labels.filter(l=>l.value===id);
 if(!hits.length)return skip('No red label');
 if(hits.length!==1)return skip('Duplicate red labels');
 const p=row.label=hits[0],matches=at(red,p);
 if(matches.length!==1)return skip('Unclear red boundary');
 const {points:r,box,size}=matches[0];row.red=r;
 if(red.held?.some(h=>h.kind==="RS"&&h.id===id||h.kind==="SS"&&inside(r,h.label)))return skip("Retain unchanged");
 if(red.labels.some(q=>q!==p&&contains(box,q)&&inside(r,q)))return skip('Multiple red labels');
 if(!blue)return skip('Show the blue layer');
 const near=blue.segments.filter(e=>overlaps(e.box,box));
 row.context=near.map(e=>[e.a,e.b]);
 const tol=Math.min(Math.sqrt(size)*.065,Math.min(box.width,box.height)*.12);
 row.blueLabels=blue.labels.filter(q=>contains(box,q)&&(inside(r,q)||closest(q,r).d<1e-5));
 if(row.blueLabels.some(q=>closest(q,r).d<1e-5))return skip('Blue label on boundary · review');
 if(!blue.labels.length)return skip('No readable blue labels · check Layers');
 if(!row.blueLabels.length)return skip('No blue plot label');
 if(row.blueLabels.length>1)return skip('Possible subdivision · multiple blue labels');
 const cells=at(blue,row.blueLabels[0]);
 if(!cells.length&&at(blue,p).length===1)return skip('Blue label and outline do not match');
 if(cells.length===1)row.blue=cells[0].points;
 const ratio=row.blue?area(row.blue)/size:0;
 const larger=ratio>1.18&&ratio<=1.32;
 const compatible=ratio>=.82&&ratio<=1.18||larger&&overlapRatio(r,row.blue)>=.74;
 for(const {a,b} of near){
  const q=mid(a,b);
  if(!inside(r,q))continue;
  if(compatible&&onPerimeter(a,b,row.blue))continue;
  if(closest(q,r).d>tol||row.blue&&inside(row.blue,q)&&closest(q,row.blue).d>1e-5)return skip('Possible subdivision · interior line')
 }
 if(!row.blue)return skip('Unclear blue boundary');
 const b=row.blue;
 const label=row.blueLabels[0];
 if(!inside(b,label)||closest(label,b).d<1e-5)return skip('Blue label and outline do not match');
 // Even a very narrow new lot can lie entirely within the search tolerance.
 if(blue.cells.some(c=>c!==cells[0]&&overlaps(c.box,box)&&c.points.every(q=>inside(r,q)||closest(q,r).d<1e-5)))return skip('Possible subdivision · extra plot');
 if(blue.locked)return skip('Blue layer locked');
 if(!compatible)return skip('Area mismatch');
 if(blue.labels.some(q=>q!==label&&contains(cells[0].box,q)&&inside(b,q)))return skip('Multiple labels in blue outline');
 row.areaChange=(size/area(b)-1)*100;
 const direct=fitRing(r,b,tol);
 const fit=direct?{moves:direct}:displacedFit(r,b,size,box);
 const fallback=!fit&&(larger||overlapRatio(r,b)>=.80);
 const {moves,inserts=[],expanded=b}=fit||(fallback&&followOutline(r,b,Math.sqrt(size)))||{};
 if(!moves)return skip('No safe corner match');
 const dest=expanded.map(v=>moves.get(nodeId(v)));
 if(!validLoop(dest)||Math.abs(area(dest)-size)>size*1e-6||sides(dest).some(([a,b])=>closest(mid(a,b),r).d>1e-5))return skip('Unclear edge match');
 const local=blue.segments.filter(e=>overlaps(e.box,cells[0].box));
 const vertices=new Set(local.flatMap(e=>[nodeId(e.a),nodeId(e.b)]));
 if(local.some(e=>e.o.bends?.length&&b.some(p=>length(p,projectPoint(p,e.a,e.b))<1e-5)))return skip('Curved boundary · review manually');
 if(b.some(p=>length(p,moves.get(nodeId(p)))>1e-7&&local.some(e=>length(p,projectPoint(p,e.a,e.b))<1e-5&&nodeId(p)!==nodeId(e.a)&&nodeId(p)!==nodeId(e.b)&&length(p,e.a)>1e-5&&length(p,e.b)>1e-5)))return skip('Unsplit junction');
 if(b.some(v=>!vertices.has(nodeId(v))))return skip('Unsplit intersection');
 if(inserts.some(({u,v})=>!local.some(e=>spanKey(e.a,e.b)===spanKey(u,v))))return skip('Unsplit junction');
 const shift=Math.max(...expanded.map((v,i)=>length(v,dest[i])));
 if(shift<1e-5)return skip('Already aligned');
 const between=splitter(new Map(inserts.map(({u,v,ps})=>[spanKey(u,v),ps])));
 const adjusted=easeConnections(blue,[...new Set(local.map(e=>e.o))],moves,between,Math.sqrt(size));
 if(!adjusted)return skip('Would fold a connected line');
 return {...row,shift,moves,inserts,adjusted,status:'Ready',delta:size-area(b)}
}
// Trace forward on the actual red ring between the agreed destinations.
// Never interpolate the target itself — only the split locations on blue.
function retrace(row){
 const winding=p=>sides(p).reduce((s,[a,b])=>s+a.x*b.y-b.x*a.y,0);
 const red=corners(row.red),n=red.length;
 if(winding(red)*winding(row.blue)<0)red.reverse();
 const locate=p=>{
  let s=-1,dist=1e-5;
  for(let i=0;i<n;i++){
   const a=red[i],b=red[(i+1)%n],q=projectPoint(p,a,b),d=length(p,q);
   if(d>=dist)continue;
   dist=d;s=length(q,a)<1e-6?i:length(q,b)<1e-6?(i+1)%n:i+length(q,a)/length(a,b)
  }
  return s
 };
 const stations=row.blue.map(v=>locate(row.moves.get(nodeId(v))));
 if(stations.some(s=>s<0))return false;
 let turns=0;
 for(const [i,[u,v]] of sides(row.blue).entries()){
  const start=stations[i],end=stations[(i+1)%stations.length];
  if(start===end||end<start&&++turns>1)return false;
  const via=[];
  for(let j=Math.floor(start)+1;j<(end<start?end+n:end);j++)via.push(red[j%n]);
  if(!via.length)continue;
  const chain=[row.moves.get(nodeId(u)),...via,row.moves.get(nodeId(v))],dist=[0];
  for(let j=1;j<chain.length;j++)dist.push(dist.at(-1)+length(chain[j-1],chain[j]));
  const ps=[];
  for(const [j,target] of via.entries()){
   const t=dist[j+1]/dist.at(-1),p={x:u.x+(v.x-u.x)*t,y:u.y+(v.y-u.y)*t};
   const id=nodeId(p);
   if(row.moves.has(id)||length(p,target)>Math.sqrt(area(row.red))*.23+1e-5)return false;
   ps.push(p);row.moves.set(id,target)
  }
  row.inserts.push({u,v,ps})
 }
 return turns===1
}
// A split point on a source segment is temporary. Adjacent rings can
// place it differently and still describe exactly the same final side.
function reconcile(rows,slide=false){
 if(rows.length<2)return rows;
 const nodes=new Map(),spans=new Map();
 const collect=(map,key,v)=>{if(!map.has(key))map.set(key,[]);map.get(key).push(v)};
 const plans=rows.map(r=>({...r,original:r,moves:new Map(r.moves),inserts:[],reconciled:false}));
 for(const r of plans){
  if(!r.blue||!r.red||!r.moves.size)throw Error('Conflicting or incomplete plot data.');
  const cuts=new Map((r.original.inserts||[]).map(s=>[spanKey(s.u,s.v),s]));
  for(const [u,v] of sides(r.blue)){
   const key=spanKey(u,v);
   collect(nodes,nodeId(u),{r,p:r.moves.get(nodeId(u)),u});
   collect(spans,key,{r,u,v,cut:cuts.get(key)})
  }
  for(const s of cuts.values())for(const p of s.ps)r.moves.delete(nodeId(p));
 }
 const conflict=(items,kind)=>{throw Error('Conflicting shared '+kind+' · plots '+items.map(t=>t.r.id).join(', '))};
 for(const [id,items] of nodes){
  if(items.length<2||items.every(t=>length(t.p,items[0].p)<1e-5))continue;
  // Only use a position on every participating red outline, within
  // each original movement allowance. Never average across a boundary.
  const anchor=items[0],ring=anchor.r.red;
  // A junction can slide along a common edge. Keep distinct source
  // vertices separate, including the neighbours of a short side.
  const projected=slide?sides(ring).map(([a,b])=>projectPoint(anchor.u,a,b)):[];
  const possible=[...items.map(t=>t.p),...ring,...projected].filter(p=>items.every(t=>
    (!slide||!t.r.blue.some(v=>nodeId(v)!==id&&length(t.r.moves.get(nodeId(v)),p)<1e-5))&&
    closest(p,t.r.red).d<1e-5&&length(t.u,p)<=Math.min(Math.sqrt(area(t.r.red))*.23,t.r.shift*1.25)+1e-5));
  if(!possible.length||items.some(t=>t.r.manual))conflict(items,'corner');
  const score=p=>items.reduce((sum,t)=>sum+length(t.p,p)**2,0)+.01*length(items[0].u,p)**2;
  possible.sort((a,b)=>score(a)-score(b)||a.x-b.x||a.y-b.y);
  for(const {r} of items){r.moves.set(id,possible[0]);r.reconciled=true}
 }
 for(const items of spans.values())if(items.length>1&&items.some(t=>t.cut)){
  const signature=t=>t.cut?.ps.map(nodeId).sort().join("/")||"";
  if(items.every(t=>signature(t)===signature(items[0])))continue;
  if(items.some(t=>t.r.manual))conflict(items,'side');
  for(const item of items)item.r.reconciled=true
 }
 for(const r of plans){
  if(!r.reconciled){
   r.moves=r.original.moves;r.inserts=r.original.inserts||[];
  }else if(!retrace(r)){
   if(!slide)return reconcile(rows,true);
   throw Error('Cannot trace shared edge · plot '+r.id)
  }
 }
 for(const r of plans)if(r.reconciled){
  const between=splitter(new Map(r.inserts.map(s=>[spanKey(s.u,s.v),s.ps])));
  const from=expandPath({points:r.blue,closed:true},between);
  const dest=from.map(p=>r.moves.get(nodeId(p)));
  if(!validLoop(dest)||Math.abs(area(dest)-area(r.red))>area(r.red)*1e-6||
     sides(dest).some(([a,b])=>!onPerimeter(a,b,r.red)))
   throw Error('Shared edge would change red outline · plot '+r.id);
  r.shift=Math.max(...from.map((p,i)=>length(p,dest[i])))
 }
 return plans
}

// Rows sharing a source corner must be validated together. Keep unrelated
// components available when another component hits a real conflict.
function components(rows){
 const parents=rows.map((_,i)=>i),owners=new Map(),groups=new Map();
 const root=i=>parents[i]===i?i:(parents[i]=root(parents[i]));
 rows.forEach((r,i)=>{
  for(const id of r.moves.keys()){
   if(owners.has(id))parents[root(i)]=root(owners.get(id));
   else owners.set(id,i)
  }
 });
 rows.forEach((r,i)=>{
  const k=root(i);
  if(!groups.has(k))groups.set(k,[]);
  groups.get(k).push(r)
 });
 return [...groups.values()]
}
// Keep the restored perimeter fixed. At a T junction the connection can
// slide on a straight side, but never past a corner or another junction.
function adjoining(group,blue){
 if(group.some(r=>!r.moves))return group;
 const graph=linksFor(blue),fixed=new Set(group.flatMap(r=>[...r.moves.keys()]));
 const owners=new Map();
 for(const r of group)for(const p of r.blue||[]){
  const k=nodeId(p);owners.set(k,(owners.get(k)||0)+1)
 }
 return group.map(base=>{
  if(!base.blue||!base.red||base.manual||base.parts)return base;
  const r={...base,original:base.original||base,moves:new Map(base.moves),
   inserts:(base.inserts||[]).map(c=>({...c,ps:c.ps.slice()})),connections:[]};
  const points=r.blue,unit=Math.sqrt(area(r.red)),cutMap=new Map(r.inserts.map(c=>[spanKey(c.u,c.v),c.ps]));
  const source=expandPath({points,closed:true},splitter(cutMap));
  const dest=p=>r.moves.get(nodeId(p))||p;
  const outer=source.map(dest);
  const ringKeys=new Set(points.map(nodeId));
  for(const [i,u] of source.entries()){
   const id=nodeId(u),j=graph.get(id),q=dest(u);
   if(!j||j.links.size!==3||owners.get(id)!==1||length(u,q)<1e-6)continue;
   const out=[...j.links.values()].filter(v=>!ringKeys.has(nodeId(v)));
   if(out.length!==1||fixed.has(nodeId(out[0])))continue;
   const v=out[0],a=outer[(i+outer.length-1)%outer.length],b=outer[(i+1)%outer.length];
   if(inside(points,v))continue;
   if(length(q,projectPoint(q,a,b))<1e-6){
    const hit=intersection(v,u,a,b,true);
    if(hit&&hit.t>.02&&length(hit,a)>.003&&length(hit,b)>.003&&
       length(hit,u)<=Math.min(.23*unit,2*length(q,u)+.002)&&
       length(hit,q)<.65*Math.min(length(a,q),length(b,q))&&length(hit,q)>1e-6){
     const to={x:hit.x,y:hit.y};
     r.moves.set(id,to);outer[i]=to;r.connections.push({from:u,to,far:v});continue
    }
   }
   // The new edge may pass a short bend on the outgoing SS line.
   // Carry only that bend, tapering to zero at the next fixed node.
   const next=graph.get(nodeId(v));
   if(next?.links.size!==2||!inside(outer,v)||length(u,v)>length(q,u)*2.5)continue;
   const w=[...next.links.values()].find(p=>nodeId(p)!==id);
   if(!w||fixed.has(nodeId(w))||inside(outer,w)||length(q,w)<.003)continue;
   const t=length(u,v)/(length(u,v)+length(v,w));
   const to={x:q.x+t*(w.x-q.x),y:q.y+t*(w.y-q.y)};
   if(inside(outer,to)||length(v,to)>.23*unit)continue;
   r.moves.set(nodeId(v),to);r.connections.push({from:v,to,far:w})
  }
  // A nearby open SS stroke may stop just short of the old parcel.
  // Only trim an end swept into the restored area, never a through road.
  const seen=new Set();
  for(const [i,[a,b]] of sides(outer).entries()){
   const u=source[i],v=source[(i+1)%source.length];
   if(length(a,u)+length(b,v)<1e-6)continue;
   for(const edge of localLines(blue.segments,mid(a,b),length(a,b)/2+.001)){
    if(edge.o.closed||edge.o.bends?.length)continue;
    const hit=intersection(a,b,edge.a,edge.b);
    if(!hit||hit.t<0||hit.t>1)continue;
    for(const [p,far] of [[edge.a,edge.b],[edge.b,edge.a]]){
     const k=nodeId(p);
     if(fixed.has(k)||fixed.has(nodeId(far))||seen.has(k)||graph.get(k)?.links.size!==1)continue;
     if(length(hit,p)<1e-6||length(far,hit)<.003||inside(points,p)||!inside(outer,p)||inside(outer,far))continue;
     if(closest(p,points).d>unit*.015||length(hit,p)>unit*.23)continue;
     const oldHit=intersection(far,p,u,v,true);
     if(!oldHit||oldHit.t<1-1e-6||length(oldHit,p)>unit*.015)continue;
     let to={x:hit.x,y:hit.y};
     if(length(a,hit)<1e-5)to=a;
     else if(length(b,hit)<1e-5)to=b;
     else{
      const src={x:u.x+hit.t*(v.x-u.x),y:u.y+hit.t*(v.y-u.y)};
      if(r.moves.has(nodeId(src))||graph.has(nodeId(src)))continue;
      const side=points.findIndex((s,j)=>onPerimeterSegment(u,v,s,points[(j+1)%points.length]));
      if(side<0)continue;
      const start=points[side],end=points[(side+1)%points.length];
      if((owners.get(nodeId(start))||0)>1&&(owners.get(nodeId(end))||0)>1)continue;
      let cut=r.inserts.find(c=>spanKey(c.u,c.v)===spanKey(start,end));
      if(!cut){cut={u:start,v:end,ps:[]};r.inserts.push(cut)}
      cut.ps.push(src);r.moves.set(nodeId(src),to)
     }
     seen.add(k);r.moves.set(k,to);r.connections.push({from:p,to,far})
    }
   }
  }
  if(!r.connections.length)return base;
  const projected=projectBatch([r])(points);
  if(!validLoop(projected)||Math.abs(area(projected)-area(r.red))>area(r.red)*1e-6||
    sides(projected).some(([a,b])=>!onPerimeter(a,b,r.red)))return base;
  r.shift=Math.max(r.shift,...r.connections.map(c=>length(c.from,c.to)));
  return r
 })
}
function onPerimeterSegment(u,v,a,b){
 return length(u,projectPoint(u,a,b))<1e-5&&length(v,projectPoint(v,a,b))<1e-5
}

export function planBatch(rows,selected,blue,changes,vp,allowed=()=>true,share=false){
 const issues=new Map(),requested=new Set(selected);

 const reject=(group,err)=>{for(const r of group)issues.set(r,err.message)};
 const groups=[];
 for(const group of components(selected)){
  try{groups.push(adjoining(reconcile(group),blue))}catch(err){reject(group,err)}
 }
 // Index proposed changes once, including new bends with stationary ends.
 const nodes=new Map(),cuts=new Map(),contacts=new Map();
 for(const g of groups){
  contacts.set(g,new Set());
  for(const r of g){
   for(const [key,p] of r.moves)nodes.set(key,{g,p});
   for(const {u,v} of r.inserts||[])cuts.set(spanKey(u,v),g)
  }
 }
 for(const row of rows){
  if(requested.has(row)||!row.red)continue;
  const pad=Math.sqrt(area(row.red))*.065;
  function visit(a,b,own){
   const cut=cuts.get(spanKey(a,b));
   if(cut&&(own||inside(row.red,mid(a,b))||closest(mid(a,b),row.red).d<=pad))contacts.get(cut).add(row);
   for(const p of [a,b]){
    const hit=nodes.get(nodeId(p));
    if(hit&&length(hit.p,p)>1e-7&&(own||inside(row.red,p)||closest(p,row.red).d<=pad))contacts.get(hit.g).add(row)
   }
  }
  if(row.blue)for(const [a,b] of sides(row.blue))visit(a,b,true);
  for(const [a,b] of row.context||[])visit(a,b,false)
 }
 const ready=[],affected=new Set(),blocked=new Set();
 const candidates=groups.filter(g=>{
  const adjacent=[...contacts.get(g)],manual=adjacent.filter(r=>r.protect||r.moves&&share!=='guided');
  if(!manual.length&&(!adjacent.length||share))return true;
  if(!manual.length)for(const r of adjacent)blocked.add(r.id);
  reject(g.map(r=>r.original||r),Error((manual.length?'Shares edge or corner with protected plot ':'Shares edge or corner with skipped plot ')+(manual.length?manual:adjacent).map(r=>r.id).join(', ')));
  return false
 });
 let next=null;
 function check(batch){
  if(!batch.length)return;
  const proposed=[...ready,...batch.flat()];
  try{
   const draft=applyPlan(proposed,blue,changes,vp,[]);
   if(!allowed(draft))throw Error('Locked layer or boundary');
   next=draft;ready.push(...batch.flat());
   for(const g of batch)for(const r of contacts.get(g))affected.add(r.id)
  }catch(err){
   if(batch.length===1){reject(batch[0].map(r=>r.original||r),err);return}
   const half=Math.ceil(batch.length/2);
   check(batch.slice(0,half));check(batch.slice(half))
  }
 }
 check(candidates);
 return {next,ready,issues,neighbours:[...affected],blocked:[...blocked]}
}
export function buildBatch(rows,blue,changes,vp,excluded=[]){
 return applyPlan(adjoining(reconcile(rows),blue),blue,changes,vp,excluded)
}
function applyPlan(rows,blue,changes,vp,excluded){
 const moves=new Map(),splits=new Map();let next={...changes};
 for(const row of rows){
  if(!row.moves||blue.locked)throw Error('Check the selected plots and layer lock.');
  for(const {u,v,ps} of row.inserts||[]){
   const key=spanKey(u,v);
   if(splits.has(key)&&splits.get(key).map(nodeId).sort().join('/')!==ps.map(nodeId).sort().join('/'))throw Error('Conflicting shared side. Review plot '+row.id+'.');
   splits.set(key,ps)
  }
  for(const [id,p] of row.moves){
   if(moves.has(id)&&length(moves.get(id),p)>1e-5)throw Error('Conflicting shared corner. Review plot '+row.id+'.');
   moves.set(id,p)
  }
 }
 for(const r of rows)if(r.parts&&!verifyPartition(r,moves,splitter(splits)))throw Error('Check subdivision '+r.id);
 const adjust=p=>moves.get(nodeId(p))||p;
 for(const row of excluded){
  if(!row.red)continue;
  const pad=Math.sqrt(area(row.red))*.065;
  const affected=p=>length(adjust(p),p)>1e-7;
  const touches=p=>affected(p)&&(inside(row.red,p)||closest(p,row.red).d<=pad);
  if(row.blue?.some(affected)||row.context?.some(ps=>ps.some(touches)))
   throw Error('A selected plot shares a moving corner with excluded plot '+row.id+'. Leave its neighbour out or review the shared edge manually.')
 }
 const between=splitter(splits);
 let count=0;
 const relevant=new Set(),links=linksFor(blue);
 for(const key of moves.keys())for(const o of links.get(key)?.objects||[])relevant.add(o);
 for(const o of relevant){
  if((o.noded&&o.points.some(p=>length(p,adjust(p))>1e-7))||
     (splits.size&&edges(o).some(([a,b])=>between(a,b).length))){
   const expanded=expandPath(o,between);
   const points=expanded.map(adjust);
   if(o.bends?.length||!localCheck(expanded,o.closed,moves)(moves)||o.closed&&!validLoop(points))throw Error('The new corner would fold a connected line.');
   if(points.some(p=>p.x<0||p.y<0||p.x>vp.width||p.y>vp.height))throw Error('Target outside the sheet.');
   next=replacePaths(next,[o],[{points,closed:o.closed}]);
   next.copies.at(-1).linked=true;count++;continue
  }
  const points=o.points.map(adjust);
  if(!points.some((p,i)=>length(p,o.points[i])>1e-7))continue;
  if(o.bends?.length||!localCheck(o.points,o.closed,moves)(moves))throw Error('A connected blue line would fold or bend. Review fewer plots.');
  points.forEach((p,i)=>{
   if(length(p,o.points[i])<=1e-7)return;
   if(p.x<0||p.y<0||p.x>vp.width||p.y>vp.height)throw Error('Target outside the sheet.');
   commitVertex(next,o,i,p);count++
  })
 }
 if(!count)throw Error('No movable blue corners.');
 const incident=blue.segments.filter(e=>relevant.has(e.o));
 const original=splits.size?incident.flatMap(e=>{
  const ps=[e.a,...between(e.a,e.b),e.b];
  return ps.slice(1).map((b,i)=>({a:ps[i],b}))
 }):incident;
 const segments=original.map(e=>{
  const a=adjust(e.a),b=adjust(e.b);
  return {...e,a,b,old:e,box:bounds([a,b]),changed:length(a,e.a)+length(b,e.b)>1e-7}
 });
 segments.sort((a,b)=>a.box.x-b.box.x);
 function checkPair(e,f,old){
  if(!overlaps(e.box,f.box))return;
  const hit=intersection(e.a,e.b,f.a,f.b);
  if(!hit||intersection(e.old.a,e.old.b,old.a,old.b))return;
  if([e.a,e.b].every(p=>length(p,hit)>1e-5)||[f.a,f.b].every(p=>length(p,hit)>1e-5))throw Error('A separate SS line would cross the restored boundary. Adjust the junction in Free edit.')
 }
 let active=[];
 for(const e of segments){
  if(e.changed)for(const f of localLines(blue.segments,mid(e.a,e.b),length(e.a,e.b)/2+.001)){
   if(!relevant.has(f.o))checkPair(e,f,f)
  }
  active=active.filter(f=>f.box.x+f.box.width>=e.box.x);
  for(const f of active)if(e.changed||f.changed)checkPair(e,f,f.old);
  active.push(e)
 }
 for(const c of blue.cells)if(failsCheck({points:c.points,closed:true},moves,between))throw Error('An adjacent plot would collapse.');
 return next
}

// A verified partition is a separate workflow. The one-label rule for
// ordinary Align to red remains unchanged.
export function partition(row,blue){
 const children=[],labels=row.blueLabels,ring=row.red;
 if(!ring||!labels||labels.length<2||labels.length>50||blue.locked||labels.some(l=>closest(l,ring).d<1e-5))return;
 for(const l of labels){
  const hits=at(blue,l);
  if(hits.length!==1||children.includes(hits[0])||blue.labels.some(q=>q!==l&&contains(hits[0].box,q)&&inside(hits[0].points,q)))return;
  children.push(hits[0])
 }
 const parts=children.map(c=>c.points),outer=union(parts),size=area(ring);
 if(!outer.length||Math.abs(area(outer)-parts.reduce((s,p)=>s+area(p),0))>size*1e-6||overlapRatio(ring,outer)<.86)return;
 const limit=.12*Math.sqrt(size),direct=fitRing(ring,outer,limit);
 const {moves,inserts=[],expanded=outer}=direct?{moves:direct}:followOutline(ring,outer,Math.sqrt(size))||{};
 if(!moves)return;
 const ids=new Set(outer.map(nodeId)),junctions=new Map();
 for(const ps of parts)for(const [a,b] of sides(ps)){
  if(onPerimeter(a,b,outer))continue;
  for(const [u,v] of [[a,b],[b,a]])if(ids.has(nodeId(u))){
   const id=nodeId(u);
   if(junctions.has(id)&&nodeId(junctions.get(id).v)!==nodeId(v))return;
   junctions.set(id,{u,v})
  }
 }
 if(!junctions.size)return;
 // Trim or extend from the fixed interior toward the original endpoint.
 for(const [id,{u,v}] of junctions){
  const q=sides(ring).map(([a,b])=>intersection(v,u,a,b,true)).filter(p=>p&&p.t>0&&length(u,p)<=limit).sort((a,b)=>length(a,u)-length(b,u))[0];
  if(!q)return;
  moves.set(id,{x:q.x,y:q.y})
 }
 const dest=expanded.map(p=>moves.get(nodeId(p)));
 if(!validLoop(dest)||sides(dest).some(([a,b])=>!onPerimeter(a,b,ring))||Math.abs(area(dest)-size)>size*1e-6)return;
 const box=bounds(outer),local=blue.segments.filter(e=>overlaps(e.box,box));
 if(inserts.some(s=>!local.some(e=>spanKey(e.a,e.b)===spanKey(s.u,s.v))))return;
 if(outer.some(p=>!local.some(e=>[e.a,e.b].some(q=>nodeId(q)===nodeId(p)))||
   local.some(e=>length(p,projectPoint(p,e.a,e.b))<1e-5&&nodeId(p)!==nodeId(e.a)&&nodeId(p)!==nodeId(e.b)&&length(p,e.a)>1e-5&&length(p,e.b)>1e-5)))return;
 for(const {a,b} of local){
  const q=mid(a,b);
  if(inside(outer,q)&&!parts.some(ps=>onPerimeter(a,b,ps)))return
 }
 const shift=Math.max(...expanded.map((p,i)=>length(p,dest[i])));
 if(shift>limit)return;
 const proposal={...row,blue:outer,parts,shift,inserts,moves,delta:size-area(outer),areaChange:100*(size/area(outer)-1),status:'Subdivision'};
 if(!verifyPartition(proposal,moves))return;
 return proposal
}
export function verifyPartition(row,moves,between=splitter(new Map(row.inserts.map(s=>[spanKey(s.u,s.v),s.ps])))){
 const parts=row.parts.map(ps=>expandPath({points:ps,closed:true},between).map(p=>moves.get(nodeId(p))||p)),size=area(row.red);
 if(parts.some((ps,i)=>!validLoop(ps)||!inside(ps,row.blueLabels[i])||closest(row.blueLabels[i],ps).d<1e-5))return false;
 const ring=union(parts);
 return ring.length>0&&Math.abs(area(ring)-size)<size*1e-6&&Math.abs(parts.reduce((s,ps)=>s+area(ps),0)-size)<size*1e-6&&sides(ring).every(([a,b])=>onPerimeter(a,b,row.red))
}
export function projectBatch(ready){
 const moves=new Map(),cuts=new Map();
 for(const r of ready){
  for(const [key,p] of r.moves)moves.set(key,p);
  for(const s of r.inserts||[])cuts.set(spanKey(s.u,s.v),s.ps)
 }
 const split=splitter(cuts);
 return (points,closed=true)=>expandPath({points,closed},split).map(p=>moves.get(nodeId(p))||p)
}
