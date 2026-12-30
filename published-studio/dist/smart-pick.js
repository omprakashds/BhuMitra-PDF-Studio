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

// Resolve an interior tap to the smallest closed face on the active layer.
// Keep the actual PDF paths behind each handle. Intersections made only
// during polygon tracing must never be passed off as editable PDF vertices.
export function parcelPicker(lines,faces,maxArea){
 const index=faces.filter(f=>f.size<maxArea).sort((a,b)=>a.size-b.size).map(f=>{
  let left=Infinity,right=-Infinity,top=Infinity,bottom=-Infinity;
  for(const {x,y} of f.points){
   left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y)
  }
  return {...f,left,right,top,bottom}
 });
 return p=>{
  const face=index.find(f=>p.x>=f.left&&p.x<=f.right&&p.y>=f.top&&p.y<=f.bottom&&inside(f.points,p));
  if(!face)return;
  if(!face.sources){
   const sides=edges({points:face.points,closed:true}),sources=[];
   for(const line of lines){
    for(const [u,v] of edges(line)){
     if(Math.max(u.x,v.x)<face.left-1e-5||Math.min(u.x,v.x)>face.right+1e-5||
        Math.max(u.y,v.y)<face.top-1e-5||Math.min(u.y,v.y)>face.bottom+1e-5)continue;
     for(const [a,b] of sides){
      if(length(a,projectPoint(a,u,v))<1e-5&&length(b,projectPoint(b,u,v))<1e-5){
       sources.push({line,u,v,a,b})
      }
     }
    }
   }
   face.sources=sources
  }
  let best=Infinity,line;
  for(const s of face.sources){
   const d=length(p,projectPoint(p,s.a,s.b));
   if(d<best){best=d;line=s.line}
  }
  if(!line||line.closed&&Math.abs(area(line.points)-face.size)<1e-7)return;
  return {line,points:face.points,sources:face.sources}
 }
}
