import {area,edges,length,projectPoint,renderer,validLoop} from './pdf-objects.js';
import {intersection} from './linework.js';
import {bounds} from './print-boundary.js';

// Keep coordinates in sheet space. Only coalesce numerical roundoff, never
// bridge a road, fill a gap or take a convex hull around disconnected land.
const eps=1e-5;
const frame=(ps,w,h)=>{
 const b=bounds(ps);
 return b.width>w*.79&&b.height>h*.79&&area(ps)>.999*b.width*b.height
};
export function outlines(objects,w,h,parcels=false){
 const segments=[],seen=new Set(),nodes=new Map();
 let nextId=0;
 function node(p){
  const x=Math.floor(p.x/eps),y=Math.floor(p.y/eps);
  for(let i=x-1;i<=x+1;i++)for(let j=y-1;j<=y+1;j++){
   for(const v of nodes.get(i+':'+j)||[])if(length(v,p)<eps)return v
  }
  const v={x:p.x,y:p.y,id:nextId++,links:new Map()},key=x+':'+y;
  if(!nodes.has(key))nodes.set(key,[]);nodes.get(key).push(v);return v
 }
 for(const o of objects){
  if(o.type!=='line'||o.removed||o.closed&&frame(o.points,w,h))continue;
  for(const [p,q] of edges(o)){
   if([p,q].some(t=>!Number.isFinite(t.x+t.y)||t.x<0||t.y<0||t.x>w+.01||t.y>h+.01))continue;
   const a=node(p),b=node(q),key=[a.id,b.id].sort().join('/');
   if(a===b||seen.has(key))continue;
   seen.add(key);
   segments.push({a,b,pts:new Set([a,b]),x:Math.min(a.x,b.x),end:Math.max(a.x,b.x),lo:Math.min(a.y,b.y),hi:Math.max(a.y,b.y)});
   if(segments.length>180000)throw Error('Too many lines. Show only the cadastral layer and try again.')
  }
 }
 // Split at crossings and T-junctions, including partially shared edges.
 segments.sort((a,b)=>a.x-b.x);
 let active=[],steps=0;
 for(const s of segments){
  active=active.filter(t=>t.end+eps>=s.x);
  if((steps+=active.length)>18000000)throw Error('Isolate one map layer before detecting this complex outline.');
  for(const t of active){
   if(t.lo>s.hi+eps||t.hi<s.lo-eps)continue;
   const hit=intersection(s.a,s.b,t.a,t.b);
   if(hit){
    const v=node(hit);s.pts.add(v);t.pts.add(v)
   }else{
    for(const [l,r] of [[s,t],[t,s]])for(const p of [r.a,r.b])
     if(length(projectPoint(p,l.a,l.b),p)<eps)l.pts.add(p)
   }
  }
  active.push(s)
 }
 for(const s of segments){
  let last;
  for(const v of [...s.pts].sort((a,b)=>length(a,s.a)-length(b,s.a))){
   if(last&&last!==v){
    last.links.set(v,{a:last,b:v});v.links.set(last,{a:v,b:last})
   }
   last=v
  }
 }
 // Walk the exterior face with a consistent turn at every junction.
 for(const bucket of nodes.values())for(const v of bucket){
  v.order=[...v.links.values()].sort((a,b)=>Math.atan2(a.b.y-v.y,a.b.x-v.x)-Math.atan2(b.b.y-v.y,b.b.x-v.x));
  v.order.forEach((edge,i)=>edge.i=i)
 }
 const result=[];
 for(const bucket of nodes.values())for(const v of bucket)for(const start of v.order){
  if(start.used)continue;
  let e=start;
  const stack=[],index=new Map();
  // Separate loops touching only at a corner and discard dangling spurs.
  function visit(a){
   if(index.has(a)){
    const part=stack.splice(index.get(a));
    for(const p of part)index.delete(p);
    if(part.length>=3){
     const signed=part.reduce((s,p,i)=>{const q=part[(i+1)%part.length];return s+p.x*q.y-p.y*q.x},0);
     if((parcels?signed>1e-7:signed<0&&-signed/2>w*h*.0001)&&!frame(part,w,h)&&validLoop(part)){
      result.push({points:part.map(({x,y})=>({x,y})),size:Math.abs(signed)/2})
     }
    }
   }
   index.set(a,stack.length);stack.push(a)
  }
  while(!e.used){
   e.used=true;visit(e.a);
   const {a,b}=e;
   e=b.order[(b.links.get(a).i+b.order.length-1)%b.order.length]
  }
  visit(start.a)
 }
 return result.sort((a,b)=>b.size-a.size)
}

export async function sheetLines(page,config,{includeText=false,signal}={}){
 const bm=page.bm,viewport=page.getViewport({scale:bm.scale}),canvas=document.createElement('canvas');
 // Rendering hooks collect source paths in the viewport transform. No
 // bitmap data is sampled or substituted in the printed document.
 canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);
 const ctx=canvas.getContext('2d'),objects=[];
 ctx.bmEdits=renderer(bm.changes,objects);
 try{
  const task=page.render({canvas,canvasContext:ctx,viewport,intent:'print',bmEditor:true,...config?{optionalContentConfigPromise:Promise.resolve(config)}:{}});
  const cancel=()=>task.cancel();
  signal?.addEventListener('abort',cancel,{once:true});
  try{await task.promise}finally{signal?.removeEventListener('abort',cancel)}
  return objects.filter(o=>(includeText||o.type==='line')&&!o.removed)
 }finally{canvas.width=canvas.height=1}
}

export function byLayer(lines,w,h){
 const groups=new Map();
 for(const line of lines){
  const key=line.group||'base';
  if(!groups.has(key))groups.set(key,[]);
  groups.get(key).push(line)
 }
 return [...groups].flatMap(([group,paths])=>outlines(paths,w,h).map(o=>({...o,group}))).sort((a,b)=>b.size-a.size)
}
