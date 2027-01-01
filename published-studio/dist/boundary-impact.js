import {area,edges,length,nodeId,projectPoint,validLoop} from './pdf-objects.js';
import {inside} from './pdf-offset.js';
import {outlines} from './mauja.js';
import {bounds} from './print-boundary.js';
import {factor} from './rakba-import.js';
import {audit} from './gis.js';

const cache=new WeakMap();
const intersects=(a,b)=>a.x<=b.x+b.width&&b.x<=a.x+a.width&&a.y<=b.y+b.height&&b.y<=a.y+a.height;
const loop=points=>({points,closed:true});
const on=(p,a,b)=>length(p,projectPoint(p,a,b))<1e-5;
const signed=ps=>ps.reduce((sum,p,i)=>{
 const q=ps[(i+1)%ps.length];
 return sum+p.x*q.y-q.x*p.y
},0);
// Reuse the original faces for a rendered layer. Never re-polygonize on pointermove.
function layerGraph(visible,source,types){
 const role=types.get(source),key=JSON.stringify([source.group,role]);
 let groups=cache.get(visible);
 if(!groups)cache.set(visible,groups=new Map());
 if(groups.has(key))return groups.get(key);
 const lines=visible.filter(o=>o.type==='line'&&!o.filled&&!o.removed&&o.group===source.group&&
  !(role==='blue'&&types.get(o)==='red'||role==='red'&&types.get(o)==='blue')&&(!o.source||o.linked));
 const faces=outlines(lines,Infinity,Infinity,true),nodes=new Map();
 for(const face of faces){
  face.box=bounds(face.points);
  for(const p of face.points){
   const id=nodeId(p);
   if(!nodes.has(id))nodes.set(id,new Set());
   nodes.get(id).add(face)
  }
 }
 const graph={lines,faces,nodes,boxes:lines.map(o=>bounds(o.points))};
 groups.set(key,graph);return graph
}
function plotName(face,labels,n){
 const matches=[];
 for(const o of labels){
  const [a,,b]=o.points;
  if(!b||!o.text?.trim())continue;
  const p={x:(a.x+b.x)/2,y:(a.y+b.y)/2};
  if(intersects(face.box,{...p,width:0,height:0})&&inside(face.points,p))matches.push(o.text.trim())
 }
 return matches.length===1?matches[0]:'Area '+n
}
// Use the editable PDF outline for Rakba when a tiny remote intersection
// clips its polygonized face. The actual faces still drive topology checks.
function originalOutline(face,lines){
 let match;
 for(const o of lines){
  if(!o.closed||Math.abs(area(o.points)-face.size)>face.size*.001)continue;
  if(!intersects(face.box,bounds(o.points)))continue;
  const check=audit([o.points],face.points,true,true);
  if(check.invalid||check.gap+check.beyond>face.size*.001)continue;
  if(match)return null;
  match=o
 }
 return match
}
export function impactPlan(visible,source,types,moves,mid,labels=[],lines=[]){
 if(source.source&&!source.linked)return;
 const graph=layerGraph(visible,source,types),touched=new Set();
 for(const id of moves.keys())for(const f of graph.nodes.get(id)||[])touched.add(f);
 if(mid)for(const f of graph.faces)if(intersects(f.box,{...mid,width:0,height:0})&&edges(loop(f.points)).some(([a,b])=>on(mid,a,b)))touched.add(f);
 const initial=[...touched].map((face,i)=>{
  const points=face.points.slice();
  if(mid&&!points.some(p=>nodeId(p)===nodeId(mid))){
   const k=edges(loop(points)).findIndex(([a,b])=>on(mid,a,b));
   if(k>=0)points.splice(k+1,0,mid)
  }
  const outline=originalOutline(face,lines.map(l=>l.carrier||l));
  return {name:plotName(face,labels,i+1),points,before:face.size,outline}
 });
 return {graph,initial,read(next){
  const rows=[];
  for(const f of initial){
   const path=f.points.map(p=>next.get(nodeId(p))||p);
   if(path.every((p,i)=>length(p,f.points[i])<1e-8))continue;
   const after=area(path);
   rows.push({...f,path,after,delta:after-f.before})
  }
  return rows
 }}
}

export function measuredRows(rows,replacements){
 return rows.map(row=>{
  const path=replacements.get(row.outline);
  if(!path)return row;
  const points=row.outline.points,before=area(points),after=area(path);
  return {...row,points,path,before,after,delta:after-before}
 })
}

// Reconstruct the edited linework on release. A moved vertex alone does not
// prove the neighbour is still closed when the source contains T junctions.
export function verifyImpact(graph,rows,replacements){
 if(!rows.length)return true;
 if(rows.some(r=>!validLoop(r.path)||signed(r.path)*signed(r.points)<=0))return false;
 const region=bounds(rows.flatMap(r=>[...r.points,...r.path]));
 // A branch can overshoot the new junction while both parcels still
 // polygonize correctly. Check its actual endpoint as well as coverage.
 const destinations=new Map();
 for(const row of rows)row.points.forEach((p,i)=>{
  if(length(p,row.path[i])>1e-8)destinations.set(nodeId(p),row.path[i])
 });
 const local=[];
 graph.lines.forEach((line,i)=>{
  if(replacements.has(line))local.push({...line,points:replacements.get(line)});
  else if(intersects(region,graph.boxes[i]))local.push(line)
 });
 for(let i=0;i<graph.lines.length;i++){
  if(!intersects(region,graph.boxes[i]))continue;
  const line=graph.lines[i];
  for(const point of line.points){
   const dest=destinations.get(nodeId(point));
   if(!dest)continue;
   const ps=replacements.get(line);
   if(!ps||!ps.some(q=>length(q,dest)<1e-5))return false
  }
 }
  const faces=outlines(local,Infinity,Infinity,true);
  return rows.every(r=>{
   // Polygonization and area integration can differ by a fraction of a pixel
   // squared around decimal PDF coordinates. Ignore only sub-pixel noise;
   // loop validity, orientation and junction connectivity remain strict.
   const tol=Math.max(.05,r.after*1e-6);
   return faces.some(f=>{
   if(Math.abs(f.size-r.after)>tol)return false;
   const coverage=audit([r.path],f.points,true,true);
   return !coverage.invalid&&coverage.excess+coverage.gap+coverage.beyond<=tol
  })
 })
}
const decimalFormat=new Intl.NumberFormat('en-IN',{maximumFractionDigits:5});
const pixelFormat=new Intl.NumberFormat('en-IN',{maximumFractionDigits:2});
export function impactText(rows,scale){
 const k=factor(scale)||1,unit=scale>0?'dec':'px²';
 const fmt=scale>0?decimalFormat:pixelFormat;
 const row=(name,a,b)=>{
  const delta=(b-a)*k,abs=fmt.format(Math.abs(delta));
  return [name,fmt.format(a*k),fmt.format(b*k),abs==='0'?'0':(delta>0?'+':'−')+abs]
 };
 return {unit,items:rows.map(r=>row(r.name,r.before,r.after)),total:row('Total',rows.reduce((s,r)=>s+r.before,0),rows.reduce((s,r)=>s+r.after,0))}
}

// A PDF can draw through a junction without encoding a vertex there. If a
// drag would swing the entire long stroke, keep the existing junction fixed
// and bend only the incident segment. Never invent a join across a gap.
export function anchorJunctions(lines,moves,faces){
 const nodes=new Map();
 for(const face of faces)for(const p of face.points){
  const id=nodeId(p);
  if(!moves.has(id))nodes.set(id,p)
 }
 let changed=false;
 const result=lines.map(line=>{
  if(line.filled||line.bends?.length)return line;
  const points=[];
  for(const [a,b] of edges(line)){
   points.push(a);
   if(!moves.has(nodeId(a))&&!moves.has(nodeId(b)))continue;
   const cuts=[];
   for(const p of nodes.values()){
    if(length(a,p)>1e-5&&length(b,p)>1e-5&&on(p,a,b))cuts.push(p)
   }
   cuts.sort((p,q)=>length(a,p)-length(a,q));
   points.push(...cuts)
  }
  if(!line.closed)points.push(line.points.at(-1));
  if(points.length===line.points.length)return line;
  changed=true;
  return {...line,points,carrier:line.carrier||line}
 });
 return changed?result:null
}
