import {edges,length,projectPoint,validLoop} from './pdf-objects.js';
import {createOffset,closestEdge} from './pdf-offset.js';
const eps=1e-7,sub=(a,b)=>({x:a.x-b.x,y:a.y-b.y}),cross=(a,b)=>a.x*b.y-a.y*b.x;
export function intersection(a,b,c,d,ray=false){
 const v=sub(b,a),w=sub(d,c),det=cross(v,w);
 if(Math.abs(det)<1e-12)return;
 const q=sub(c,a),t=cross(q,w)/det,u=cross(q,v)/det;
 if(u < -eps||u>1+eps||t < -eps||(!ray&&t>1+eps))return;
 return {x:a.x+t*v.x,y:a.y+t*v.y,t}
}
const open=points=>({points,closed:false});
const fail=msg=>{throw Error(msg)};
function stitch(ps){
 const clean=ps.filter((p,i)=>!i||length(p,ps[i-1])>eps);
 if(clean.length<2)fail('Choose two different points.');
 const closed=length(clean[0],clean.at(-1))<eps;
 if(closed){clean.pop();if(!validLoop(clean))fail('The joined boundary would cross itself.')}
 return {points:clean,closed}
}
export function plan(tool,o,p,lines,guide,tolerance){
 const ps=o.points,es=edges(o),k=closestEdge(o,p),[a,b]=es[k],hit=projectPoint(p,a,b);
 const cutters=guide?[guide]:lines.filter(x=>x!==o&&x.group===o.group&&x.type==='line');
 if(tool==='Delete')return [];
 if(tool==='Explode')return es.map(open);
 if(tool==='Join'){
  if(!guide||guide===o||o.closed||guide.closed)fail('Select two different open paths.');
  const choices=[];
  for(const left of [guide.points,guide.points.slice().reverse()])for(const right of [ps,ps.slice().reverse()])choices.push({left,right,d:length(left.at(-1),right[0])});
  const {left,right,d}=choices.sort((a,b)=>a.d-b.d)[0];
  if(d>tolerance)fail('Endpoints are too far apart. Extend the line first.');
  return [stitch([...left,...right.slice(1)])]
 }
 if(tool==='Extend'){
  if(o.closed)fail('Extend requires an open path.');
  const reverse=length(p,ps[0])<length(p,ps.at(-1)),points=reverse?ps.slice().reverse():ps.slice();
  const start=points.at(-2),end=points.at(-1);
  let best;
  for(const line of cutters)for(const [c,d] of edges(line)){
   const h=intersection(start,end,c,d,true);
   if(h&&h.t>1+eps&&(!best||h.t<best.t))best=h
  }
  if(!best)fail('No boundary ahead of this endpoint.');
  points[points.length-1]=best;
  return [open(reverse?points.reverse():points)]
 }
 if(tool==='Break'){
  if(o.closed)fail('Explode a closed path before breaking an edge.');
  if(length(hit,ps[0])<eps||length(hit,ps.at(-1))<eps)fail('Pick a point inside the line.');
  return [stitch([...ps.slice(0,k+1),hit]),stitch([hit,...ps.slice(k+1)])]
 }
 if(tool!=='Trim')fail('Choose a line tool.');
 // Use path distance so a cut can span multiple segments of a polyline.
 let end=0,click=0;const nodes=[],cuts=[];
 es.forEach(([s,t],i)=>{
  nodes.push({s:end,p:s});
  if(i===k)click=end+length(s,hit);
  for(const line of cutters)for(const [c,d] of edges(line)){
   const h=intersection(s,t,c,d);
   if(h)cuts.push({s:end+length(s,h),p:h})
  }
  end+=length(s,t)
 });
 nodes.push({s:end,p:es.at(-1)[1]});
 const sorted=cuts.sort((x,y)=>x.s-y.s).filter((x,i,l)=>(!i||x.s-l[i-1].s>eps)&&(o.closed?x.s<end-eps:x.s>eps&&x.s<end-eps));
 if(sorted.length<(o.closed?2:1))fail(o.closed?'A closed path needs two crossings.':'No interior crossing found.');
 if(sorted.some(x=>Math.abs(click-x.s)<eps))fail('Pick the portion beside the crossing.');
 const prev=sorted.filter(x=>x.s<click).at(-1),next=sorted.find(x=>x.s>click);
 const section=(u,v,list)=>open([u.p,...list.filter(n=>n.s>u.s+eps&&n.s<v.s-eps).map(n=>n.p),v.p]);
 if(!o.closed)return [prev&&section(nodes[0],prev,nodes),next&&section(next,nodes.at(-1),nodes)].filter(Boolean);
 const from=next||sorted[0],to=prev||sorted.at(-1);
 return [section(from,{...to,s:to.s+(to.s<from.s?end:0)},[...nodes,...nodes.slice(1).map(n=>({...n,s:n.s+end}))])]
}
export function replacePaths(changes,removed,paths,uid=()=>crypto.randomUUID()){
 let out={...changes};
 for(const o of removed){
  if(o.source){
   out.copies=(out.copies||[]).filter(c=>c.key!==o.key);
   delete out[o.key]
  }else{
   const delta=out[o.key]||{};
   out[o.key]={...delta,removed:{...delta.removed,[o.index]:true}}
  }
 }
 for(const path of paths){out=createOffset(out,removed[0],path.points,path.closed,'copy/'+uid());out.copies.at(-1).inherit=true}
 return out
}
