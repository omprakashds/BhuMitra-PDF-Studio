// Build a bounding-box tree once per rendered layer set. Pointer movement
// only searches the small region under the cursor, even on dense sheets.
const trees=new WeakMap();
export function localLines(lines,p,r){
 if(lines.length<100)return lines;
 function build(items){
  let x=Infinity,y=Infinity,right=-Infinity,bottom=-Infinity;
  for(const {a,b} of items){
   x=Math.min(x,a.x,b.x);right=Math.max(right,a.x,b.x);
   y=Math.min(y,a.y,b.y);bottom=Math.max(bottom,a.y,b.y)
  }
  const node={x,y,right,bottom};
  if(items.length<=16)node.items=items;
  else{
   const axis=right-x>bottom-y?'x':'y';
   items.sort((u,v)=>(u.a[axis]+u.b[axis])-(v.a[axis]+v.b[axis]));
   const mid=items.length>>1;
   node.left=build(items.slice(0,mid));node.rightNode=build(items.slice(mid))
  }
  return node
 }
 if(!trees.has(lines))trees.set(lines,build(lines.slice()));
 const found=[];
 function visit(t){
  if(t.right<p.x-r||t.x>p.x+r||t.bottom<p.y-r||t.y>p.y+r)return;
  if(t.items)found.push(...t.items);
  else{visit(t.left);visit(t.rightNode)}
 }
 visit(trees.get(lines));return found
}
import {edges,length,nodeId,projectPoint,commitVertex} from './pdf-objects.js';
import {replacePaths} from './linework.js';

const cache=new WeakMap();
function network(objects){
 if(!cache.has(objects)){
  const spans=[];
  for(const o of objects)if(o.type==='line'&&!o.removed)
   edges(o).forEach(([a,b],i)=>spans.push({o,a,b,i}));
  cache.set(objects,spans)
 }
 return cache.get(objects)
}
const eps=.0005;
function fraction(p,a,b){
 const n=length(a,b);
 if(n<2*eps)return;
 const q=projectPoint(p,a,b);
 if(length(p,q)>eps||length(a,q)<=eps||length(b,q)<=eps)return;
 return length(a,q)/n
}
// Subdivision corners may lie inside a longer stroke in the same PDF layer.
// Work in page coordinates, independent of zoom and PDF object transforms.
export function sharedSide(objects,selection,pts,types,blueOnly=false){
 const spans=network(objects),type=types.get(selection);
 const linked=o=>o===selection||o.group===selection.group&&(!selection.source||selection.linked)&&
  (!o.source||o.linked)&&(!blueOnly||types.get(o)==='blue')&&
  !(type==='blue'&&types.get(o)==='red'||type==='red'&&types.get(o)==='blue');
 const root=new Set(pts.map(nodeId)),affected=new Set([selection]),insert=new Map(),weights=new Map();
 const incident=new Set();
 function collect(p,main){
  const id=nodeId(p);
  for(const edge of localLines(spans,p,.002)){
   const {a,b,o,i}=edge;
   if(!linked(o))continue;
   if(nodeId(a)===id||nodeId(b)===id){
    affected.add(o);
    if(main&&!o.bends?.some(([s,e])=>i>=s&&i<e))incident.add(edge);
    continue
   }
   const t=fraction(p,a,b);
   if(t===undefined||o===selection)continue;
   if(!main){
    const w=weights.get(id);
    if((nodeId(w.a)===nodeId(a)&&nodeId(w.b)===nodeId(b))||
       (nodeId(w.a)===nodeId(b)&&nodeId(w.b)===nodeId(a)))continue
   }
   if(!insert.has(o))insert.set(o,new Map());
   insert.get(o).set(id,{p,t,i});
   affected.add(o)
  }
 }
 for(const p of pts)collect(p,true);
 // Prefer the selected side over longer coincident neighbours.
 for(const {a:start,b:end,o,i} of incident){
  // Stop at the other selected endpoint when it splits a longer neighbour.
  let a=start,b=end;
  for(const cut of insert.get(o)?.values()||[]){
   if(cut.i!==i)continue;
   if(root.has(nodeId(start)))b=cut.p;
   else a=cut.p
  }
  const size=length(a,b),mid={x:(a.x+b.x)/2,y:(a.y+b.y)/2};
  const priority=(o===selection?0:1);
  for(const e of localLines(spans,mid,size/2+eps)){
   if(e.o===o||!linked(e.o))continue;
   for(const p of [e.a,e.b]){
    const id=nodeId(p);
    if(root.has(id))continue;
    const t=fraction(p,a,b),prev=weights.get(id);
    if(t===undefined||prev&&(prev.priority<priority||prev.priority===priority&&prev.size<=size))continue;
    weights.set(id,{a,b,t,p,priority,size})
   }
  }
 }
 for(const {p} of weights.values())collect(p,false);
 const lines=[...affected].map(o=>{
  if(!insert.has(o))return o;
  const points=o.points.slice();
  for(const {i,p} of [...insert.get(o).values()].sort((x,y)=>y.i-x.i||y.t-x.t))points.splice(i+1,0,p);
  return {...o,points,carrier:o}
 });
 const expand=goal=>{
  const result=new Map(goal);
  for(const [id,{a,b,t,p}] of weights){
   const u=goal.get(nodeId(a))||a,v=goal.get(nodeId(b))||b;
   result.set(id,{x:p.x+(u.x-a.x)*(1-t)+(v.x-b.x)*t,y:p.y+(u.y-a.y)*(1-t)+(v.y-b.y)*t})
  }
  return result
 };
 return {lines,expand,keys:new Set([...root,...weights.keys()])}
}
export function applySide(changes,lines,moves){
 let next={...changes};
 for(const line of lines){
  const points=line.points.map(p=>moves.get(nodeId(p))||p);
  if(!points.some((p,i)=>length(p,line.points[i])>1e-8))continue;
  if(line.carrier){
   const o=line.carrier;
   if(o.filled||o.bends?.length)throw Error('This junction touches a curve or fill. Edit that path separately.');
   const old=changes.copies?.find(c=>c.key===o.key);
   next=replacePaths(next,[o],[{points,closed:o.closed}]);
   const copy=next.copies.at(-1);
   next.copies[next.copies.length-1]={...old,...copy,linked:true}
  }else points.forEach((p,i)=>{if(p!==line.points[i])commitVertex(next,line,i,p)})
 }
 return next
}
