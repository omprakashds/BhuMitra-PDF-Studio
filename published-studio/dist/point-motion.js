import {sharedSide} from './shared-side.js';
import {length,nodeId} from './pdf-objects.js';
import {impactPlan,anchorJunctions} from './boundary-impact.js';
import {canShift} from './gis.js';

const turn=(a,b,c)=>(b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x);
const winding=ps=>ps.reduce((s,a,i)=>s+turn(ps[0],a,ps[(i+1)%ps.length]),0);
function meets(a,b,c,d){
 if(Math.max(a.x,b.x)<Math.min(c.x,d.x)||Math.max(c.x,d.x)<Math.min(a.x,b.x)||
    Math.max(a.y,b.y)<Math.min(c.y,d.y)||Math.max(c.y,d.y)<Math.min(a.y,b.y))return false;
 return turn(a,b,c)*turn(a,b,d)<=0&&turn(c,d,a)*turn(c,d,b)<=0
}

// Validate only new defects on incident edges. Existing remote overlaps,
// repeated PDF coordinates and zero-length strokes must not veto repairs.
export function localCheck(points,closed,keys){
 const ps=points.filter((v,i)=>!i||nodeId(v)!==nodeId(points[i-1]));
 if(closed&&ps.length>1&&nodeId(ps[0])===nodeId(ps.at(-1)))ps.pop();
 const n=ps.length,count=closed?n:n-1,incident=[],ids=ps.map(nodeId);
 const signed=closed&&n>=3?winding(ps):0;
 for(let i=0;i<count;i++)if(keys.has(ids[i])||keys.has(ids[(i+1)%n]))incident.push(i);
 return moves=>{
  const next=ps.map((p,i)=>moves.get(ids[i])||p);
  if(Math.abs(signed)>2e-7&&Math.sign(signed)*winding(next)<=2e-7)return false;
  for(const i of incident){
   const k=(i+1)%n,a=next[i],b=next[k];
   if(length(a,b)<Math.min(.002,length(ps[i],ps[k])*.5)||nodeId(a)===nodeId(b))return false;
   for(let j=0;j<count;j++){
    const l=(j+1)%n;
    if(i===j||k===j||l===i)continue;
    if(meets(a,b,next[j],next[l])&&!meets(ps[i],ps[k],ps[j],ps[l]))return false
   }
  }
  return true
 }
}
export function motion({selection,visible,types,pts,ring,bm,vp,checkFaces=false,split=null}){
 const origin=new Map(pts.map(p=>[nodeId(p),p]));
 const {lines,expand,keys}=sharedSide(visible,selection,pts,types);
 const checks=lines.map(o=>localCheck(o.points,o.closed,keys));
 if(!selection.closed&&ring)checks.push(localCheck(ring,true,keys));
 // A parcel may be formed by several open strokes. Limit the drag against
 // those closed faces as well, before accepting a red snap or pointer preview.
 // The layer graph is cached and these checks only visit incident segments.
 const faces=split?impactPlan(split.visible,split.selection,split.types,keys,split.mid)?.initial:
  checkFaces?impactPlan(visible,selection,types,keys)?.initial:null;
 for(const f of faces||[])checks.push(localCheck(f.points,true,keys));
 let last=origin;
 const changed=m=>[...origin].some(([id,p])=>length(p,m.get(id))>1e-5);
 function allowed(goal){
  const m=expand(goal);
  if(lines.some(o=>o.carrier&&(o.filled||o.bends?.length)))return false;
  for(const p of m.values())if(!Number.isFinite(p.x+p.y)||p.x<0||p.y<0||p.x>vp.width||p.y>vp.height)return false;
  if(!checks.every(fn=>fn(m)))return false;
  return lines.every(o=>canShift(bm,o.points,o.points.map(p=>m.get(nodeId(p))||p),o.closed))
 }
 function fit(goal,exact=false){
  if(allowed(goal)){last=goal;return {moves:changed(last)?expand(last):null,limited:false}}
  if(exact)return {moves:null,limited:true};
  // Keep the last usable position, advancing up to the boundary on a
  // fast pointer move. Never mutate the document during the preview.
  let lo=0,hi=1,best=last;
  for(let i=0;i<14;i++){
   const t=(lo+hi)/2;
   const trial=new Map([...last].map(([id,p])=>{
    const q=goal.get(id);
    return [id,{x:p.x+(q.x-p.x)*t,y:p.y+(q.y-p.y)*t}]
   }));
   if(allowed(trial)){best=trial;lo=t}else hi=t
  }
  last=best;
  return {moves:changed(last)?expand(last):null,limited:true}
 }
 return {lines,fit,keys,faces}
}

// Treat the straight midpoint as a temporary vertex during the drag.
// The actual PDF changes only once, on release.
export function splitMotion(selection,midShape,visible,types,bm,vp){
 const virtual={...selection,...midShape};
 const items=visible.map(o=>o===selection?virtual:o);
 const plan=motion({selection:virtual,visible:items,types:{get:o=>types.get(o===virtual?selection:o)},bm,vp,pts:[midShape.corner],split:{visible,selection,types,mid:midShape.corner}});
 // Resolve crossings against the unsplit source graph once per gesture.
 // The inserted midpoint is virtual until the operator releases it.
 const others=plan.lines.filter(o=>o!==virtual);
 const anchored=anchorJunctions([virtual,...others],plan.keys,plan.faces||[]);
 const adjacent=anchored?anchored.slice(1):others;
 return shape=>{
  const step=plan.fit(new Map([[nodeId(midShape.corner),shape.corner]]));
  if(!step.moves)throw Error('Keep the new corner inside the boundary and clear of adjacent edges.');
  const move=p=>step.moves.get(nodeId(p))||p;
  const points=(anchored?.[0]||virtual).points.map(move);
  return {points,limited:step.limited,others:adjacent,moves:step.moves,preview:adjacent.map(o=>[o,{closed:o.closed,points:o.points.map(move)}])}
 }
}
