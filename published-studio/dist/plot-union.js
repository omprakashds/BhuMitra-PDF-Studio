import {area,length,validLoop} from './pdf-objects.js';
import {inside} from './pdf-offset.js';
// Split each boundary at crossings and at endpoints of collinear overlaps.
// Keep exposed segments. Shared edges run in opposite directions after
// winding normalization, so they cancel even with different vertex counts.
const sub=(a,b)=>({x:a.x-b.x,y:a.y-b.y});
const dot=(a,b)=>a.x*b.x+a.y*b.y,cross=(a,b)=>a.x*b.y-a.y*b.x;
const key=p=>Math.round(p.x*1e7)+','+Math.round(p.y*1e7);
const eps=1e-8;
export function union(polygons){
 const lines=[],boxes=[];
 for(let i=0;i<polygons.length;i++){
  const pts=polygons[i];
  if(!validLoop(pts))return [];
  const signed=pts.reduce((s,a,j)=>s+cross(a,pts[(j+1)%pts.length]),0);
  const ring=signed>0?pts:[...pts].reverse();
  const bounds={x:Infinity,y:Infinity,r:-Infinity,b:-Infinity};boxes.push(bounds);
  ring.forEach((a,j)=>{
   const b=ring[(j+1)%ring.length],v=sub(b,a);
   bounds.x=Math.min(bounds.x,a.x);bounds.y=Math.min(bounds.y,a.y);bounds.r=Math.max(bounds.r,a.x);bounds.b=Math.max(bounds.b,a.y);
   lines.push({a,b,v,i,x:Math.min(a.x,b.x),end:Math.max(a.x,b.x),low:Math.min(a.y,b.y),high:Math.max(a.y,b.y),cuts:[0,1],same:new Set()})
  })
 }
 function cut(l,t){if(t>0&&t<1)l.cuts.push(t)}
 let active=[];
 for(const l of lines.sort((a,b)=>a.x-b.x)){
  active=active.filter(u=>u.end+eps>=l.x);
  for(const u of active){
   if(u.i===l.i||u.high+eps<l.low||l.high+eps<u.low)continue;
   const d=cross(l.v,u.v),w=sub(u.a,l.a);
   if(Math.abs(d)>1e-12){
    const t=cross(w,u.v)/d,s=cross(w,l.v)/d;
    if(t>=-eps&&s>=-eps&&t<=1+eps&&s<=1+eps){cut(l,t);cut(u,s)}
   }else if(Math.abs(cross(w,l.v))<=eps){
    for(const [a,b] of [[l,u],[u,l]]){
     cut(a,dot(sub(b.a,a.a),a.v)/dot(a.v,a.v));cut(a,dot(sub(b.b,a.a),a.v)/dot(a.v,a.v));
     a.same.add(b)
    }
   }
  }
  active.push(l)
 }
 const outer=new Map();
 for(const l of lines){
  const at=t=>t===0?l.a:t===1?l.b:{x:l.a.x+l.v.x*t,y:l.a.y+l.v.y*t};
  l.cuts.sort((a,b)=>a-b);
  for(let j=1;j<l.cuts.length;j++){
   const a=at(l.cuts[j-1]),b=at(l.cuts[j]),mid=at((l.cuts[j-1]+l.cuts[j])/2);
   if(length(a,b)<eps||key(a)===key(b))continue;
   const covered=polygons.some((ps,i)=>{
    const box=boxes[i];
    if(l.i===i||mid.x<box.x-eps||mid.x>box.r+eps||mid.y<box.y-eps||mid.y>box.b+eps)return false;
    for(const u of l.same)if(u.i===i&&dot(sub(mid,u.a),sub(mid,u.b))<=eps)
     return dot(l.v,u.v)<0||i<l.i;
    return inside(ps,mid)
   });
   if(covered)continue;
   if(outer.has(key(a)))return [];
   outer.set(key(a),{a,b})
  }
 }
 if(!outer.size)return [];
 const first=outer.keys().next().value,ring=[];let k=first;
 do{
  const e=outer.get(k);if(!e)return [];
  ring.push({x:e.a.x,y:e.a.y});outer.delete(k);k=key(e.b)
 }while(k!==first);
 if(outer.size||!validLoop(ring))return [];
 const sum=polygons.reduce((s,p)=>s+area(p),0);
 return area(ring)>sum*(1+1e-8)?[]:ring
}
