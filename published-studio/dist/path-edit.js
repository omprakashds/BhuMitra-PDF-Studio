import {area,length,edges,nodeId,validLoop,projectPoint} from './pdf-objects.js';
import {inside,closestEdge} from './pdf-offset.js';
import {intersection} from './linework.js';

const same=(a,b)=>nodeId(a)===nodeId(b);
const error=msg=>{throw Error(msg)};
export function checkPath(ps,closed){
 if(ps.some(p=>!Number.isFinite(p.x+p.y)))error('Invalid coordinate.');
 if(closed){
  if(!validLoop(ps))error('This would collapse or cross a plot. Reduce the bend or distance.');
 }else{
  if(ps.length<2)error('A line needs two endpoints.');
  for(let i=1;i<ps.length;i++){
   const a=ps[i-1],b=ps[i];
   if(length(a,b)<1e-7)error('This change collapses a segment.');
   for(let j=1;j<i-1;j++){
    const c=ps[j-1],d=ps[j];
    if(Math.max(c.x,d.x)<Math.min(a.x,b.x)||Math.min(c.x,d.x)>Math.max(a.x,b.x)||Math.max(c.y,d.y)<Math.min(a.y,b.y)||Math.min(c.y,d.y)>Math.max(a.y,b.y))continue;
    if(intersection(a,b,c,d)||length(c,projectPoint(c,a,b))<1e-7||length(a,projectPoint(a,c,d))<1e-7)error('The line would cross itself. Try a smaller distance.')
   }
  }
 }
 return ps
}
// Grow both ends only through degree-two nodes on the same layer.
export function connected(o,lines){
 if(o.closed)return {points:o.points,closed:true,bends:o.bends};
 const graph=new Map();
 const add=(a,b)=>{
  const key=nodeId(a);
  if(!graph.has(key))graph.set(key,new Map());
  graph.get(key).set(nodeId(b),b)
 };
 for(const obj of lines)if(obj.type==='line'&&obj.group===o.group&&!obj.removed)
  for(const [a,b] of edges(obj))if(!same(a,b)){add(a,b);add(b,a)}
 const ps=o.points.slice(),seen=new Set(ps.map(nodeId));
 let closed=false;
 for(let side=0;side<2;side++){
  while(!closed){
   const prev=ps.at(-2),cur=ps.at(-1),adj=graph.get(nodeId(cur));
   if(adj?.size!==2)break;
   const next=[...adj.values()].find(p=>!same(p,prev));
   if(!next)break;
   if(same(next,ps[0])){closed=ps.length>=3;break}
   if(seen.has(nodeId(next)))break;
   seen.add(nodeId(next));ps.push(next)
  }
  ps.reverse()
 }
 const shift=ps.indexOf(o.points[0]);
 return {points:ps,closed,bends:o.bends?.map(([a,b])=>[a+shift,b+shift])}
}
// Intersect the translated support lines. A miter can consume several
// short chords near a curved corner. Trim them and re-intersect the
// remaining supports instead of reversing a segment or leaving a gap.
export function offsetPath(path,d,sign,bends=[]){
 const {points:ps,closed}=path;
 const msg='The offset would cross or collapse. Reduce the distance.';
 if(!(Number.isFinite(d)&&d>0))error('Enter a positive offset distance.');
 let signed=sign*d;
 if(closed){
  if(!validLoop(ps))error('Select a simple closed outline.');
  signed*=Math.sign(ps.reduce((s,a,i)=>{const b=ps[(i+1)%ps.length];return s+a.x*b.y-b.x*a.y},0))
 }
 const lines=edges(path).map(([a,b],index)=>{
  const n=length(a,b);
  if(n<1e-7)error('Remove duplicate points before offsetting.');
  const u={x:(b.x-a.x)/n,y:(b.y-a.y)/n};
  const shift=p=>({x:p.x-u.y*signed,y:p.y+u.x*signed});
  return {index,u,a:shift(a),b:shift(b)}
 });
 const cross=(a,b)=>a.x*b.y-a.y*b.x;
 function join(l,r){
  const diff={x:r.a.x-l.b.x,y:r.a.y-l.b.y},det=cross(l.u,r.u);
  if(Math.abs(det)<1e-10){
   if(l.u.x*r.u.x+l.u.y*r.u.y<0||Math.abs(cross(diff,r.u))>1e-6)error(msg);
   return r.a
  }
  const t=cross(diff,r.u)/det;
  return {x:l.b.x+l.u.x*t,y:l.b.y+l.u.y*t}
 }
 let budget=2e6;
 while(lines.length>=(closed?3:1)){
  if((budget-=lines.length)<0)error(msg);
  const out=lines.map((r,i)=>!i&&!closed?r.a:join(lines.at(i-1),r));
  if(!closed)out.push(lines.at(-1).b);
  const bad=lines.findIndex(({u},i)=>{
   const a=out[i],b=out[(i+1)%out.length];
   return (b.x-a.x)*u.x+(b.y-a.y)*u.y<=1e-8
  });
  if(bad===-1){
   if(closed){
    if(sign>0?area(out)>=area(ps):area(out)<=area(ps))error(msg);
    if(sign>0&&out.some(p=>!inside(ps,p)))error(msg)
   }
   for(const [s,e] of path.bends||[]){
    const start=lines.findIndex(l=>l.index>=s),end=lines.findIndex(l=>l.index>=e);
    if(start>=0&&(end<0?lines.length:end)-start>1)bends.push([start,end<0?lines.length:end])
   }
   return checkPath(out,closed)
  }
  if(!closed&&(bad===0||bad===lines.length-1))error(msg);
  lines.splice(bad,1)
 }
 error(msg)
}
export const nearestSide=(path,p)=>edges(path)[closestEdge(path,p)];
export function span(o,i){
 const [start,end]=(o.bends||[]).find(([s,e])=>s<=i&&i<e)||[i,i+1];
 const ps=o.points,a=ps[start],b=ps[end%ps.length];
 const mid=end>start+1?ps[Math.floor((start+end)/2)]:{x:(a.x+b.x)/2,y:(a.y+b.y)/2};
 return {start,end,a,b,mid}
}
// Each logical edge has one handle. Keep the hit area clear of the
// endpoint handles on short edges, and skip a curve's sampling points.
export function grips(o,zoom){
 const items=[];
 for(let i=0;i<o.points.length-(o.closed?0:1);){
  const part=span(o,i),pixels=length(part.a,part.b)*zoom;
  if(pixels>=20)items.push({...part,radius:pixels*.39/zoom});
  i=part.end
 }
 return items
}
// A touch can cover several vertices. Prefer the closest visible handle.
export function cornerAt(o,p,radius){
 let index=-1,best=radius;
 o.points.forEach((v,i)=>{
  const d=length(v,p);
  if(d>best||o.bends?.some(([a,b])=>a<i&&i<b))return;
  if(index<0||d<best){index=i;best=d}
 });
 return index
}
export function gripAt(o,p,radius,zoom){
 let best,dist=Infinity;
 for(const g of grips(o,zoom)){
  const d=length(p,g.mid);
  if(d<=Math.min(radius,g.radius)&&d<dist){best=g;dist=d}
 }
 return best
}
export function splitAt(o,index,p){
 const {start,end,a,b}=span(o,index);
 if(same(p,a)||same(p,b))error('Move the new corner away from the endpoints.');
 const corner={x:p.x,y:p.y};
 const points=[...o.points.slice(0,start+1),corner,...o.points.slice(end)];
 const shift=points.length-o.points.length;
 const bends=(o.bends||[]).filter(([s])=>s!==start).map(([s,e])=>s<start?[s,e]:[s+shift,e+shift]);
 return {points:checkPath(points,o.closed),closed:!!o.closed,bends,corner}
}
// Interpolate the dragged midpoint with a quadratic. Subdivide with a
// bounded chord error so every existing line, area and snap tool can use it.
export function bend(o,i,through){
 const {start,end,a,b}=span(o,i),ps=o.points;
 const delta=[],len=length(a,b);
 if(len<1e-6)error('Choose a longer edge.');
 if(through){
  const dx=through.x-(a.x+b.x)/2,dy=through.y-(a.y+b.y)/2;
  const sag=(dx*(a.y-b.y)+dy*(b.x-a.x))/len;
  if(Math.abs(sag)>.00001){
   const n=Math.max(16,2*Math.ceil(Math.sqrt(Math.abs(sag)/.003)/2));
   if(n>2048)error('Reduce the curve deflection.');
   for(let j=1;j<n;j++){
    const t=j/n,h=4*t*(1-t)*sag/len;
    delta.push({x:a.x+(b.x-a.x)*t+(a.y-b.y)*h,y:a.y+(b.y-a.y)*t+(b.x-a.x)*h})
   }
  }
 }
 const points=[...ps.slice(0,start+1),...delta,...ps.slice(end)];
 const shift=points.length-ps.length;
 const bends=(o.bends||[]).filter(([s])=>s!==start).map(([s,e])=>s<start?[s,e]:[s+shift,e+shift]);
 if(delta.length)bends.push([start,start+1+delta.length]);
 return {points:checkPath(points,o.closed),closed:!!o.closed,bends}
}
export function dropPoint(o,i,lines){
 const ps=o.points,v=ps[i];
 if(!v)error('Select the point to remove first.');
 const involved=lines.filter(q=>q!==o&&q.type==='line'&&q.group===o.group&&q.points.some(p=>same(p,v)));
 if(involved.length)error('This is a shared junction. Join two open lines first or edit the adjoining plots together.');
 if(o.closed&&ps.length<=3)error('A closed plot needs at least three corners.');
 if(!o.closed&&ps.length<=2)error('A line needs two endpoints.');
 if((o.bends||[]).some(([s,e])=>i>s&&i<e))error('Use Straighten to remove this curve.');
 const logical=ps.filter((_,k)=>!o.bends?.some(([a,b])=>a<k&&k<b));
 if(logical.length<=(o.closed?3:2))error('Too few corners would remain.');
 const adjacent=(o.bends||[]).filter(([s,e])=>s===i||e%ps.length===i);
 const points=ps.filter((_,k)=>k!==i&&!adjacent.some(([s,e])=>s<k&&k<e));
 const bends=(o.bends||[]).filter(pair=>!adjacent.includes(pair)).map(([s,e])=>[points.indexOf(ps[s]),e===ps.length?points.length:points.indexOf(ps[e])]);
 return {points:checkPath(points,o.closed),closed:!!o.closed,bends}
}

export function deletion(o,i,lines){
 const v=o.points[i];
 if(!v)error('Tap a point first.');
 if(!o.closed&&(i===0||i===o.points.length-1)){
  const attached=lines.filter(q=>q!==o&&q.type==='line'&&q.group===o.group&&q.points.some(p=>same(p,v)));
  if(attached.length===1){
   const q=attached[0];
   if(!q.closed&&!q.filled&&(!q.bends?.length&&!o.bends?.length)&&(same(q.points[0],v)||same(q.points.at(-1),v))){
    const left=i===0?o.points.slice().reverse():o.points,right=same(q.points[0],v)?q.points:q.points.slice().reverse();
    const points=left.slice(0,-1).concat(right.slice(1)),closed=same(points[0],points.at(-1));
    if(closed)points.pop();
    return {removed:[o,q],path:{points:checkPath(points,closed),closed}}
   }
  }
 }
 return {removed:[o],path:dropPoint(o,i,lines)}
}

// Match the whole span (including existing samples) in either direction.
// Adjacent closed parcels often store their common edge twice.
export function bendGroup(source,index,shape,lines){
 const s=span(source,index),result=[[source,shape]];
 const through=span(shape,s.start).mid;
 for(const o of lines){
  if(o===source||o.type!=='line'||o.group!==source.group)continue;
  for(let i=0;i<o.points.length-(o.closed?0:1);i++){
   if(!same(o.points[i],s.a)&&!same(o.points[i],s.b))continue;
   const t=span(o,i),reverse=same(t.a,s.b);
   if(t.start!==i||t.end-t.start!==s.end-s.start||!same(t.b,reverse?s.a:s.b))continue;
   let match=true;
   for(let j=1;j<t.end-t.start;j++)if(!same(source.points[s.start+j],o.points[reverse?t.end-j:t.start+j])){match=false;break}
   if(!match)continue;
   result.push([o,shape.corner?splitAt(o,i,shape.corner):bend(o,i,through)]);break
  }
 }
 return result
}

// Rejoin matching sides of adjoining parcels together. A three-way
// junction must stay intact, even if one pair of sides is redundant.
export function sharedRemoval(o,i,lines){
 const v=o.points[i];
 if(!v||!o.linked||!o.closed&&(i===0||i===o.points.length-1))return;
 const next=(ps,k)=>ps[(k+1)%ps.length];
 const a=o.points.at(i-1),b=next(o.points,i);
 const group=[[o,i]];
 for(const q of lines){
  if(q===o||q.group!==o.group||q.type!=='line')continue;
  const ps=q.points,j=ps.findIndex(p=>same(p,v));
  if(j<0)continue;
  if(!q.linked||!q.closed&&(j===0||j===ps.length-1))return;
  const c=ps.at(j-1),d=next(ps,j);
  if(!(same(a,c)&&same(b,d)||same(a,d)&&same(b,c)))return;
  group.push([q,j])
 }
 if(group.length>1)return group.map(([q,j])=>[q,dropPoint(q,j,[])])
}
