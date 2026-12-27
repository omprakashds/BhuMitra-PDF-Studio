import {edges,length,projectPoint} from './pdf-objects.js';
import {intersection} from './linework.js';
import {inside} from './pdf-offset.js';
import {canShift} from './gis.js';
import {localLines} from './shared-side.js';
import {bounds} from './print-boundary.js';

const eps=1e-6;
const networks=new WeakMap();
function network(objects,refs,group){
 let cache=networks.get(objects);
 if(cache?.refs===refs&&cache.group===group)return cache.lines;
 const lines=[];
 for(const o of objects){
  if(o.type!=='line'||o.removed||o.filled||o.group!==group||refs.types.get(o)!=='blue')continue;
  edges(o).forEach(([a,b],i)=>lines.push({a,b,i,o}))
 }
 networks.set(objects,{refs,group,lines});
 return lines
}
const touches=(p,e)=>length(p,projectPoint(p,e.a,e.b))<eps;
const cross=(u,v)=>u.x*v.y-v.x*u.y;
const diff=(a,b)=>({x:a.x-b.x,y:a.y-b.y});
function conflicts(a,b,c,d){
 const hit=intersection(a,b,c,d);
 if(hit)return true;
 return touches(a,{a:c,b:d})||touches(b,{a:c,b:d})||touches(c,{a,b})||touches(d,{a,b})
}
// Only move loose ends, never a connected corner. Measure tolerance on
// the PDF page, independent of monitor dpi, ground scale and zoom.
export function inspectJoins({objects,refs,bm,page},group,ring){
 const lines=network(objects,refs,group),box=bounds(ring);
 const tol=Math.min(.25*72/25.4*(bm.scale||1)*(page?.userUnit||1),Math.min(box.width,box.height)*.01);
 const sides=edges({points:ring,closed:true}).map(([a,b])=>({a,b}));
 const center={x:box.x+box.width/2,y:box.y+box.height/2};
 const pending=[];
 for(const e of localLines(lines,center,Math.max(box.width,box.height)/2+tol)){
  const {o,i,a,b}=e;
  if(o.closed||o.rakba||o.draw?.independent||o.bends?.length||o.source&&!o.linked)continue;
  for(const [index,p,q] of [[i,a,b],[i+1,b,a]]){
   if(index!==0&&index!==o.points.length-1)continue;
   if(p.x<box.x-tol||p.x>box.x+box.width+tol||p.y<box.y-tol||p.y>box.y+box.height+tol)continue;
   if(inside(ring,p)||sides.some(s=>length(p,projectPoint(p,s.a,s.b))<1e-7))continue;
   const nearby=localLines(lines,p,tol);
   if(nearby.some(l=>l!==e&&touches(p,l)))continue;
   const size=length(p,q);
   if(size<eps)continue;
   const vector=diff(p,q),limit=Math.min(tol,size*.12);
   const end={x:p.x+vector.x*limit/size,y:p.y+vector.y*limit/size};
   const start={x:2*p.x-end.x,y:2*p.y-end.y};
   const hits=[];
   for(const s of sides){
    const hit=intersection(start,end,s.a,s.b);
    if(!hit)continue;
    const target=projectPoint(hit,s.a,s.b),d=length(p,target);
    if(d<1e-7||d>limit+eps)continue;
    const sine=Math.abs(cross(vector,diff(s.b,s.a)))/(size*length(s.a,s.b));
    hits.push({target,sine,trim:hit.t<.5})
   }
   if(!hits.length)continue;
   const {target,trim,sine}=hits[0];
   const pts=o.points.slice();pts[index]=target;
   const test={x:2*target.x-p.x,y:2*target.y-p.y};
   // A near-parallel stroke or a corner with two possible sides is ambiguous.
   const blocked=hits.length!==1||sine<.5||!inside(ring,test)||
    nearby.some(l=>l!==e&&conflicts(p,target,l.a,l.b))||!canShift(bm,o.points,pts,false);
   pending.push({o,index,p,target,trim,blocked})
  }
 }
 for(let i=0;i<pending.length;i++)for(let j=0;j<i;j++){
  const a=pending[i],b=pending[j];
  if(conflicts(a.p,a.target,b.p,b.target))a.blocked=b.blocked=true
 }
 return pending
}
