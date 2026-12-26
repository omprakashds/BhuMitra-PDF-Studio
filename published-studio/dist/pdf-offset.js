import {validLoop,area,length,projectPoint} from './pdf-objects.js';

export function sheetDistance(value,unit,scale){
 const text=String(value).trim().replace(/[०-९]/g,c=>String(c.charCodeAt(0)-2406)).replace(',','.');
 const d=Number(text)*unit/scale;
 if(!(scale>0&&Number.isFinite(scale)))throw Error('Set the map scale in Setup before offsetting.');
 if(!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(text)||!(d>0&&Number.isFinite(d)))throw Error('Enter a positive offset distance.');
 return d
}
function normal(a,b){
 const len=length(a,b);
 if(!(len>1e-7))throw Error('Choose a longer edge.');
 return {x:(a.y-b.y)/len,y:(b.x-a.x)/len}
}
const shift=(p,n,d)=>({x:p.x+n.x*d,y:p.y+n.y*d});
export function parallel([a,b],d,sign){
 const n=normal(a,b);
 return [shift(a,n,d*sign),shift(b,n,d*sign)]
}
export function sideOf([a,b],p){
 const n=normal(a,b);
 return Math.sign((p.x-a.x)*n.x+(p.y-a.y)*n.y)
}
export function inside(pts,p){
 let yes=false;
 for(let i=0,j=pts.length-1;i<pts.length;j=i++){
  const a=pts[i],b=pts[j];
  if((a.y>p.y)!==(b.y>p.y)&&p.x<(b.x-a.x)*(p.y-a.y)/(b.y-a.y)+a.x)yes=!yes
 }
 return yes
}
// Intersect adjacent translated supporting lines at each corner. A change in
// edge direction indicates that the original topology cannot be preserved.
export function polygonOffset(points,d,out){
 const msg='This offset would collapse or cross a boundary. Try a smaller distance.';
 if(!validLoop(points))throw Error('Choose a simple closed boundary.');
 const n=points.length,next=i=>(i+1)%n;
 let winding=0;
 const normals=points.map((a,i)=>{
  const b=points[next(i)];winding+=a.x*b.y-a.y*b.x;return normal(a,b)
 });
 const signed=Math.sign(winding)*(out?-d:d);
 const copy=points.map((p,i)=>{
  const a=normals[(i+n-1)%n],b=normals[i],den=1+a.x*b.x+a.y*b.y;
  if(den<1e-8)throw Error(msg);
  return shift(p,{x:a.x+b.x,y:a.y+b.y},signed/den)
 });
 for(let i=0;i<n;i++){
  const a=points[i],b=points[next(i)],c=copy[i],e=copy[next(i)];
  if(!Number.isFinite(c.x+c.y)||(b.x-a.x)*(e.x-c.x)+(b.y-a.y)*(e.y-c.y)<=1e-10)throw Error(msg)
 }
 if(!validLoop(copy)||(out?area(copy)<=area(points):area(copy)>=area(points)))throw Error(msg);
 return copy
}
export function closestEdge(obj,p){
 let min=Infinity,index=0;
 const pts=obj.points;
 for(let i=0;i<pts.length-(obj.closed?0:1);i++){
  const dist=length(p,projectPoint(p,pts[i],pts[(i+1)%pts.length]));
  if(dist<min){min=dist;index=i}
 }
 return index
}
export function createOffset(changes,source,points,closed,key){
 const m=source.m.inverse();
 const local=points.map(({x,y})=>({x:m.a*x+m.c*y+m.e,y:m.b*x+m.d*y+m.f}));
 if(local.some(p=>!Number.isFinite(p.x+p.y)))throw Error('Cannot offset this PDF transform.');
 const copy={...(source.draw?{draw:source.draw}:{}),inherit:!source.filled,source:source.source||source.key,key,points:local,closed};
 return {...changes,copies:[...(changes.copies||[]),copy]}
}
