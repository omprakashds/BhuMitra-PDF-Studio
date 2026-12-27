import {localLines} from './shared-side.js';
import {intersection} from './linework.js';
import {edges,length,projectPoint} from './pdf-objects.js';
import {sheetDistance} from './pdf-offset.js';
// Sorted by x so moving the pointer on a large cadastral sheet only
// tests candidates in the strip under the cursor.
export function targets(lines){
 const list=[];list.segments=[];list.index=[];
 for(const o of lines){
  if(o.type!=='line'||!o.points.length)continue;
  for(const p of o.points)list.push({x:p.x,y:p.y,kind:'Endpoint'});
  for(const [a,b] of edges(o)){list.index.push({a,b});list.segments.push([a,b]);list.push({x:(a.x+b.x)/2,y:(a.y+b.y)/2,kind:'Midpoint'})}
 }
 return list.sort((a,b)=>a.x-b.x)
}
export function nearest(lists,p,r,kind,anchor){
 if(kind==='Smart'){
  // Prefer a nearby node to an arbitrary projection. Do not move a
  // cursor off a precise corner simply because a midpoint is nearby.
  const end=nearest(lists,p,r,'Endpoint',anchor);
  if(end&&length(end,p)<r*.35)return end;
  const choices=[end,nearest(lists,p,r,'Intersection',anchor),nearest(lists,p,r,'Midpoint',anchor)];
  return choices.filter(Boolean).sort((a,b)=>length(a,p)-length(b,p))[0]||nearest(lists,p,r,'Nearest',anchor)
 }
 if(['Intersection','Nearest','Perpendicular','Extension'].includes(kind)){
  const near=[];let result=null;
  const accept=q=>{if(!q)return;const d=length(q,p);if(d<=r){r=d;result={x:q.x,y:q.y,kind}}};
  for(const list of lists)for(const edge of (list.index&&kind!=='Extension'?localLines(list.index,p,r):list.segments||[])){
   const {a,b}=Array.isArray(edge)?{a:edge[0],b:edge[1]}:edge;
   const x=b.x-a.x,y=b.y-a.y,n=x*x+y*y;
   if(!n)continue;
   if(kind!=='Extension'&&(p.x<Math.min(a.x,b.x)-r||p.x>Math.max(a.x,b.x)+r||p.y<Math.min(a.y,b.y)-r||p.y>Math.max(a.y,b.y)+r))continue;
   if(kind==='Intersection'){
    if(length(projectPoint(p,a,b),p)>r)continue;
    for(const [c,d] of near)accept(intersection(a,b,c,d));
    near.push([a,b])
   }else if(kind==='Nearest')accept(projectPoint(p,a,b));
   else{
    const from=kind==='Perpendicular'?anchor:p;
    if(!from)continue;
    const t=((from.x-a.x)*x+(from.y-a.y)*y)/n;
    if(kind==='Perpendicular'?t>=0&&t<=1:t<0||t>1)accept({x:a.x+t*x,y:a.y+t*y})
   }
  }
  return result
 }
 let best=null;
 for(const list of lists){
  let lo=0,hi=list.length;
  while(lo<hi){const mid=(lo+hi)>>1;if(list[mid].x<p.x-r)lo=mid+1;else hi=mid}
  for(let i=lo;i<list.length&&list[i].x<=p.x+r;i++){
   const v=list[i];if(kind!=='Both'&&kind!==v.kind)continue;
   const d=length(p,v);if(d<=r){best=v;r=d}
  }
 }
 return best
}
export function constrain(raw,base,{anchor,ortho,value,unit,scale,snap,lists,radius}){
 const match=snap!=='Off'?nearest(lists,raw,radius,snap,anchor):null;
 let {x,y}=match||base,kind=match?.kind||'';
 if(anchor){
  let dx=x-anchor.x,dy=y-anchor.y;
  if(!ortho&&snap.startsWith('Polar ')&&!match){
   const step=parseFloat(snap.slice(6))*Math.PI/180,angle=Math.round(Math.atan2(dy,dx)/step)*step,r=Math.hypot(dx,dy);
   dx=r*Math.cos(angle);dy=r*Math.sin(angle);kind=snap
  }
  if(ortho){if(Math.abs(dx)>=Math.abs(dy))dy=0;else dx=0}
  if(value.trim()){
   const n=Math.hypot(dx,dy);
   if(n<1e-8)throw Error('Choose a direction away from the previous point.');
   const factor=sheetDistance(value,unit,scale)/n;
   dx*=factor;dy*=factor
  }
  x=anchor.x+dx;y=anchor.y+dy;
  if(match&&length(match,{x,y})>1e-6)kind='';
  if(Math.hypot(dx,dy)<1e-8)throw Error('Choose a different point.')
 }
 return {x,y,kind}
}
let active=null;
export function setCad(handler){active=handler}
export function cadPoint(raw,base,mode,touch){
 return active?active(raw,base,mode,touch):base
}
