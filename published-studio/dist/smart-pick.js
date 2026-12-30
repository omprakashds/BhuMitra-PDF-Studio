import {area,edges,length,projectPoint,pick} from './pdf-objects.js';
import {inside} from './pdf-offset.js';

// Use only the current task's filtered objects. Screen-pixel thresholds
// distinguish deliberate edge taps from the larger touch fallback radius.
export function smartPicks(objects,p,radius,core,maxArea,resolveFace){
 const exact=[],near=[],plots=[];
 for(const line of objects){
  if(line.type==='text'&&pick([line],p,0)){exact.push({line});continue}
  if(line.added)continue;
  let distance=Infinity;
  for(const [a,b] of edges(line))distance=Math.min(distance,length(p,projectPoint(p,a,b)));
  if(distance<radius)near.push({line,distance});
  if(line.type==='line'&&line.closed&&inside(line.points,p)){
   const size=area(line.points);
   if(size>0&&size<maxArea)plots.push({line,size})
  }
 }
 near.sort((a,b)=>a.distance-b.distance);
 const direct=near.filter(o=>o.distance<=core);
 if(!exact.length&&!direct.length){
  const face=resolveFace?.();
  if(face)plots.unshift({...face,size:area(face.points)})
 }
 plots.sort((a,b)=>a.size-b.size);
 const results=[],seen=new Set();
 for(const item of [...exact,...direct,...plots,...near]){
  if(seen.has(item.line))continue;
  seen.add(item.line);results.push(item)
 }
 return results
}
