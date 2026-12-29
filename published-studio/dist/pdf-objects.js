import {loadEdits} from './edit-recovery.js';
import {pdfWidth} from './line-style.js';
import {applyPaint,protectReferences} from './layers.js';
import {overlay} from './map-labels.js';
// Store changes in PDF object space. Repaint them at the current zoom without
// copying a bitmap or changing the user's original document.
const pt=(m,x,y)=>({x:m.a*x+m.c*y+m.e,y:m.b*x+m.d*y+m.f});
export const length=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
export function area(points){
 let s=0;
 for(let i=0,j=points.length-1;i<points.length;j=i++)s+=points[j].x*points[i].y-points[i].x*points[j].y;
 return Math.abs(s)/2
}
export function parsePath(src,close){
 const paths=[];
 let part;
 for(let i=0;i<src.length;){
  const code=src[i++];
  if(code===0){part={closed:false,points:[]};paths.push(part)}
  if(code===0||code===1){
   if(!part||i+1>=src.length)return null;
   part.points.push({x:src[i],y:src[i+1],at:i});i+=2
  }else if(code===4&&part)part.closed=true;
  else return null
 }
 if(close&&part)part.closed=true;
 for(const p of paths){
  if(p.points.length>2&&length(p.points[0],p.points.at(-1))<1e-6){
   p.closed=true;p.points[0].pair=p.points.pop().at
  }
 }
 return paths
}
const layer=graphics=>{
 const k=graphics.markedContentStack?.findLast(v=>v.bmLayer)?.bmLayer;
 return k?.id||k?.ids?.join(',')||'base'
};
function pathKey(id,src,group){
 let h=0;
 for(const a of src)h=Math.imul(h^Math.round(a*1000),16777619);
 return 'p/'+group+'/'+id+'/'+h
}
export function renderer(changes,objects,changedOnly=false){
 const bySource=new Map();
 for(const copy of changes.copies||[]){
  if(!bySource.has(copy.source))bySource.set(copy.source,[]);
  bySource.get(copy.source).push(copy)
 }
 return {
  capture:objects,
  path(id,g,src,close,filled=false){
   if(!src?.length)return;
   const group=layer(g),key=pathKey(id,src,group),delta=changes[key];
   // Draw independent strokes in the same PDF transform and optional
   // content group, never joining them to a filled source path.
   for(const copy of bySource.get(key)||[]){
    const ctx=g.ctx,m=ctx.getTransform(),path=new Path2D(),points=[],original=[];
    copy.points.forEach((p,at)=>{
     const q=changes[copy.key]?.[at]||p;
     if(at)path.lineTo(q.x,q.y);else path.moveTo(q.x,q.y);
     if(objects){points.push({...pt(m,q.x,q.y),at});original.push(pt(m,p.x,p.y))}
    });
    if(copy.closed)path.closePath();
    ctx.save();if(!copy.inherit){ctx.strokeStyle='#007962';ctx.setLineDash([])}
    ctx.lineWidth=g.current.lineWidth>0?g.current.lineWidth:0.6;
    ctx.stroke(path);ctx.restore();
    if(objects)objects.push({key:copy.key,mm:pdfWidth(g,m),ink:g.current?.strokeColor||g.ctx.strokeStyle,source:key,linked:copy.linked,bends:copy.bends,inherit:copy.inherit,index:0,group,type:'line',closed:copy.closed,points,original,m})
   }
   if((!objects||changedOnly)&&!delta)return;
   const paths=parsePath(src,close);
   if(!paths)return;
   const data=delta?Float32Array.from(src):src;
   const m=g.ctx.getTransform();
   const bounds=[Infinity,Infinity,-Infinity,-Infinity];
   for(const [index,path] of paths.entries()){
    if(!path.points.length)continue;
    const points=[],original=[];
    for(const p of path.points){
     const q=delta?.[p.at]||p;
     if(q!==p)for(const i of [p.at,p.pair])if(i!=null){data[i]=q.x;data[i+1]=q.y}
     bounds[0]=Math.min(bounds[0],q.x);bounds[1]=Math.min(bounds[1],q.y);
     bounds[2]=Math.max(bounds[2],q.x);bounds[3]=Math.max(bounds[3],q.y);
     if(objects){
      points.push({...pt(m,q.x,q.y),at:p.at});
      original.push(pt(m,p.x,p.y))
     }
    }
    if(objects&&points.length>=2)objects.push({key,index,group,mm:pdfWidth(g,m),ink:g.current?.strokeColor||g.ctx.strokeStyle,filled,removed:!!delta?.removed?.[index],type:'line',closed:path.closed,points,original,m})
   }
   if(delta?.removed){
    const remaining=[];
    paths.forEach((part,i)=>{
     if(delta.removed[i])return;
     part.points.forEach(({at},n)=>remaining.push(n?1:0,data[at],data[at+1]));
     if(part.closed)remaining.push(4)
    });
    return {data:Float32Array.from(remaining.length?remaining:[0,src[1],src[2]]),bounds}
   }
   if(delta)return {data,bounds}
  },
  text(id,g,glyphs,size){
   if(!(size>0))return;
   const group=layer(g),original=glyphs.map(t=>t?.unicode||'').join('');
   if(!original.trim())return;
   const key='t/'+group+'/'+id+'/'+original,edit=changes[key],ctx=g.ctx;
   if((!objects||changedOnly)&&!edit)return;
   const m=ctx.getTransform(),text=edit?.text??original,x=edit?.x||0,y=edit?.y||0;
   if(edit){
    ctx.save();ctx.font=size+'px sans-serif';ctx.textBaseline='alphabetic';
    ctx.fillStyle=g.current.fillColor||'#111';ctx.fillText(text,x,y);ctx.restore()
   }
   if(objects){
    const h=Math.hypot(m.c,m.d)*size;
    const originalWidth=Math.max(.2,glyphs.reduce((sum,v)=>sum+(typeof v==='number'?-v:v.width||0),0)/1000)*size;
    const width=edit?text.length*.57*size:originalWidth;
    const originalCorners=edit?[[0,0],[originalWidth,0],[originalWidth,-size],[0,-size]].map(([a,b])=>pt(m,a,b)):undefined;
    const corners=[[0,0],[width,0],[width,-size],[0,-size]].map(([a,b])=>pt(m,x+a,y+b));
    objects.push({key,group,textRun:g.bmTextRun,color:g.current.fillColor,type:'text',text,original,originalCorners,points:corners,m,h,origin:pt(m,0,0),size})
   }
   return !!edit
  }
 }
}
export function commitVertex(changes,obj,index,p){
 const key=obj.key,v=obj.points[index],q=pt(obj.m.inverse(),p.x,p.y);
 if(!Number.isFinite(q.x+q.y))throw Error('This object cannot be transformed.');
 changes[key]={...changes[key],[v.at]:q}
}
export function commitText(changes,obj,p,text){
 const q=pt(obj.m.inverse(),p.x,p.y);
 if(!Number.isFinite(q.x+q.y))throw Error('This text cannot be transformed.');
 changes[obj.key]={...q,text}
}
export function projectPoint(p,a,b){
 const dx=b.x-a.x,dy=b.y-a.y,t=Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.y-a.y)*dy)/(dx*dx+dy*dy||1)));
 return {x:a.x+dx*t,y:a.y+dy*t}
}
export function edges(obj,points=obj.points){
 return points.slice(0,obj.closed||obj.type==='text'?points.length:-1).map((p,i)=>[p,points[(i+1)%points.length]])
}
export function pick(objects,p,limit){
 let hit;
 for(const o of objects){
  if(o.added){
   const [a,b,,d]=o.points;
   const check=v=>{const x=v.x-a.x,y=v.y-a.y,t=x*(p.x-a.x)+y*(p.y-a.y);return t>=0&&t<=x*x+y*y};
   if(check(b)&&check(d))return o;
   continue
  }
  if(o.type==='text'){
   const m=o.m.inverse(),q=pt(m,p.x,p.y),a=pt(m,o.points[0].x,o.points[0].y),b=pt(m,o.points[2].x,o.points[2].y);
   if(q.x>=a.x&&q.x<=b.x&&q.y>=b.y&&q.y<=a.y)return o
  }
  for(const [a,b] of edges(o)){
   const d=length(p,projectPoint(p,a,b));
   if(d<limit){limit=d;hit=o}
  }
 }
 return hit
}
// Join exact endpoints on the selected layer. Walk the two faces along the
// selected edge and prefer the smallest simple bounded ring.
export const nodeId=p=>Math.round(p.x*1000)+':'+Math.round(p.y*1000);
export function ringFor(o,lines){
 if(o.closed)return o.points;
 const graph=new Map();
 function add(a,b){
  const k=nodeId(a);
  if(!graph.has(k))graph.set(k,new Map());
  graph.get(k).set(nodeId(b),b)
 }
 for(const line of lines)if(line.type==='line'&&line.group===o.group)
  for(const [a,b] of edges(line))if(length(a,b)>.001){add(a,b);add(b,a)}
 const rings=[];
 for(const side of [-1,1]){
  let [prev,cur]=o.points;
  const path=[prev],seen=new Set([nodeId(prev)]);
  while(path.length<5000){
   if(seen.has(nodeId(cur))){
    if(nodeId(cur)===nodeId(path[0])&&path.length>=3&&area(path)>0)rings.push(path);
    break
   }
   seen.add(nodeId(cur));path.push(cur);
   const angle=Math.atan2(prev.y-cur.y,prev.x-cur.x);
   let next,turn=Infinity;
   for(const p of graph.get(nodeId(cur))?.values()||[]){
    if(nodeId(p)===nodeId(prev))continue;
    const diff=(side*(Math.atan2(p.y-cur.y,p.x-cur.x)-angle)+Math.PI*2)%(Math.PI*2);
    if(diff<turn){next=p;turn=diff}
   }
   if(!next)break;
   prev=cur;cur=next
  }
 }
 return rings.sort((a,b)=>area(a)-area(b))[0]||null
}
export function updateVectors(segments,objects){
 const changed=objects.filter(o=>o.type==='line');
 if(!segments||!changed.length)return segments;
 const key=(a,b)=>[a,b].map(nodeId).sort().join('/');
 const edits=new Map(),added=[],removed=new Map();
 for(const o of changed){
  if(o.source){
   for(const [a,b] of edges(o))added.push(a.x,a.y,b.x,b.y,.5);
   continue
  }
  const old=edges(o,o.original);
  if(o.removed){for(const [a,b] of old){const k=key(a,b);removed.set(k,(removed.get(k)||0)+1)}continue}
  edges(o).forEach(([p,q],i)=>{
    const [a,b]=old[i];
    if(length(p,a)+length(q,b)>1e-6)edits.set(key(a,b),[p,q])
  })
 }
 const out=new Float32Array(segments.length+added.length);
 let n=0;
 for(let i=0;i<segments.length;i+=5){
  const k=key({x:segments[i],y:segments[i+1]},{x:segments[i+2],y:segments[i+3]});
  if(removed.get(k)){removed.set(k,removed.get(k)-1);continue}
  const pair=edits.get(k);
  if(pair)out.set([pair[0].x,pair[0].y,pair[1].x,pair[1].y,segments[i+4]],n);
  else out.set(segments.subarray(i,i+5),n);
  n+=5
 }
 out.set(added,n);
 return out.subarray(0,n+added.length)
}
export function updateLabels(labels,objects){
 const out=labels.slice();
 for(const o of objects)if(o.type==='text'){
  const [a,,b]=o.points;
  const width=length(a,o.points[1]);
  let best=Infinity,k=-1;
  out.forEach((p,i)=>{
   if(o.added||p.text.trim()!==o.original.trim())return;
   const dist=length(p,o.origin);
   if(dist<best&&dist<Math.max(p.w||0,o.h*o.original.length,5)){k=i;best=dist}
  });
  if(k!==-1)out.splice(k,1);
  if(o.text.trim())out.push({text:o.text.trim(),x:(a.x+b.x)/2,y:(a.y+b.y)/2,w:width,h:o.h})
 }
 return out
}
export async function attachEdits(doc,page,scale){
 if(page.bm)return;
 const key='bhumitra:pdf:1:'+(/^[a-f0-9-]{36}$/.test(doc.recoveryId)?'copy-'+doc.recoveryId:doc.fingerprints[0])+':'+page.pageNumber;
 const changes=await loadEdits(key);
 const bm=page.bm={key,changes,applied:[],scale,doc,userUnit:page.userUnit||1};
 try{bm.styles=JSON.parse(localStorage.getItem(key+':styles')||'{}')}catch{}
 bm.styles??={};bm.pens={};
 if(doc.getOptionalContentConfig){
  try{protectReferences(bm,await doc.getOptionalContentConfig())}
  catch{/* The editor retries with the visible layer list before enabling edits. */}
 }
 try{bm.pens=JSON.parse(localStorage.getItem(key+':pens')||'{}')||{}}catch{}
 const render=page.render.bind(page);
 page.render=opts=>{
  const ctx=opts.canvasContext||opts.canvas.getContext('2d');
  ctx.bmUnit=bm.userUnit;ctx.bmScale=opts.viewport.scale;
  ctx.bmPaint=Object.keys(bm.styles).length?(g,method,draw)=>applyPaint(g,bm.styles[layer(g)],method,draw):null;
  let list=null;
  if(!opts.bmEditor){
   const capture=opts.viewport.scale===bm.scale&&!opts.transform&&!opts.viewport.offsetX&&!opts.viewport.offsetY;
   if(capture)list=bm.applied=[];
   ctx.bmEdits=Object.keys(bm.changes).length?renderer(bm.changes,capture?bm.applied:null,true):null
  }
  return overlay(render(opts),opts,bm,ctx,opts.bmEditor?ctx.bmEdits?.capture:list)
 }
}

// Sweep along x so distant edges never need a pairwise intersection test.
export function validLoop(points){
 if(points.length<3||!(area(points)>1e-7))return false;
 const turn=(a,b,c)=>(b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x);
 const list=points.map((a,i)=>{
  const b=points[(i+1)%points.length];
  return {a,b,i,x:Math.min(a.x,b.x),max:Math.max(a.x,b.x),lo:Math.min(a.y,b.y),hi:Math.max(a.y,b.y)}
 }).sort((a,b)=>a.x-b.x);
 let active=[];
 for(const edge of list){
  const {a,b,i}=edge;
  if(length(a,b)<1e-6)return false;
  active=active.filter(o=>o.max>=edge.x);
  for(const o of active){
   const gap=Math.abs(o.i-i);
   if(gap===1||gap===points.length-1||edge.hi<o.lo||o.hi<edge.lo)continue;
   if(turn(a,b,o.a)*turn(a,b,o.b)<=0&&turn(o.a,o.b,a)*turn(o.a,o.b,b)<=0)return false
  }
  active.push(edge)
 }
 return true
}
