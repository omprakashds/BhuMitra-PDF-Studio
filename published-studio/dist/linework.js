import {bounds} from './print-boundary.js';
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
 return trimPreview(o,p,lines,guide).paths
}

// Work only on the selected survey. Keep the operation in sheet coordinates,
// including the small endpoint tolerance, so zoom cannot change the solution.
export function trimPreview(o,p,lines,guide=null,gap=0){
 if(o.filled||o.bends?.length)fail('Select a straight, stroke-only path.');
 const es=edges(o),k=closestEdge(o,p),hit=projectPoint(p,...es[k]);
 const box=bounds(o.points),pad=gap+eps;
 const others=lines.filter(x=>{
  if(x===o||x.group!==o.group||x.type!=='line'||x.removed||x.filled)return false;
  const b=bounds(x.points);
  return b.x<=box.x+box.width+pad&&box.x<=b.x+b.width+pad&&b.y<=box.y+box.height+pad&&box.y<=b.y+b.height+pad
 });
 const cutters=guide?others.filter(x=>x===guide):others;
 const nodes=[],cuts=[],tips=[];
 let end=0,click=0;
 for(const [i,[s,t]] of es.entries()){
  nodes.push({s:end,p:s});
  if(i===k)click=end+length(s,hit);
  for(const line of cutters){
   const sides=edges(line);
   for(const [j,[a,b]] of sides.entries()){
    const h=intersection(s,t,a,b);
    if(h){cuts.push({s:end+length(s,h),p:h});continue}
    // A near miss qualifies only along the existing direction of a loose end.
    if(!gap||line.closed||line.bends?.length||j>0&&j<sides.length-1)continue;
    for(const [from,tip,index] of [[a,b,j+1],[b,a,j]]){
     if(index!==0&&index!==line.points.length-1)continue;
     const q=intersection(from,tip,s,t,true);
     if(q&&q.t>1&&length(tip,q)<=Math.min(gap,length(from,tip)*.05)&&length(tip,q)>eps)
      tips.push({s:end+length(s,q),p:projectPoint(q,s,t),line,tip,index})
    }
   }
  }
  end+=length(s,t)
 }
 nodes.push({s:end,p:es.at(-1)[1]});
 for(const item of tips){
  const {tip,p:q,line}=item;
  if(tips.some(x=>x!==item&&(x.tip===tip||length(x.p,q)<gap)))continue;
  if(cuts.some(c=>length(c.p,q)<gap))continue;
  if(others.some(x=>x!==line&&edges(x).some(([a,b])=>length(tip,projectPoint(tip,a,b))<eps||intersection(tip,q,a,b))))continue;
  cuts.push(item)
 }
 const ordered=cuts.sort((x,y)=>x.s-y.s).filter((x,i,l)=>!i||x.s-l[i-1].s>eps);
 const sorted=ordered.filter(x=>o.closed?x.s<end-eps:x.s>eps&&x.s<end-eps);
 const bounded=!o.closed&&ordered.length>=2&&ordered[0].s<=eps&&ordered.at(-1).s>=end-eps;
 if(o.closed?sorted.length<2:!sorted.length&&!bounded)fail(o.closed?'A closed path needs two crossings.':'No crossing found on this layer.');
 if(ordered.some(x=>Math.abs(click-x.s)<eps))fail('Pick the portion beside the crossing.');
 const prev=sorted.filter(x=>x.s<click).at(-1),next=sorted.find(x=>x.s>click);
 const section=(u,v,list)=>open([u.p,...list.filter(n=>n.s>u.s+eps&&n.s<v.s-eps).map(n=>n.p),v.p]);
 const loop=[...nodes,...nodes.slice(1).map(n=>({...n,s:n.s+end}))];
 const arc=(u,v)=>section(u,{...v,s:v.s+(v.s<u.s?end:0)},loop);
 const left=prev||(o.closed?sorted.at(-1):ordered.find(x=>x.s<=eps));
 const right=next||(o.closed?sorted[0]:ordered.find(x=>x.s>=end-eps));
 const paths=o.closed?[arc(right,left)]:[prev&&section(nodes[0],prev,nodes),next&&section(next,nodes.at(-1),nodes)].filter(Boolean);
 const cut=o.closed?arc(left,right):section(left||nodes[0],right||nodes.at(-1),nodes);
 const joints=[left,right].filter(Boolean),edits=[];
 // Node every incident straight stroke at the same point. Never replace a
 // neighbouring path with the target's ink, transform or Excel provenance.
 for(const line of others){
  if(line.bends?.length)continue;
  let changed=false;
  const ps=line.points.map((v,i)=>{
   const joint=joints.find(x=>x.line===line&&x.index===i);
   if(!joint)return v;
   changed=true;return joint.p
  });
  const points=[];
  for(const [a,b] of edges(line,ps)){
   points.push(a);
   const insert=joints.map(x=>x.p).filter(q=>length(q,a)>eps&&length(q,b)>eps&&length(q,projectPoint(q,a,b))<eps);
   if(insert.length){changed=true;points.push(...insert.sort((x,y)=>length(a,x)-length(a,y)))}
  }
  if(!line.closed)points.push(ps.at(-1));
  if(changed)edits.push({line,path:{points,closed:line.closed}})
 }
 return {paths,cut,edits,hit,joints:joints.map(x=>x.p),healed:joints.filter(x=>x.tip).length}
}
export function applyTrim(changes,line,preview,uid){
 let next=replacePaths(changes,[line],preview.paths,uid);
 for(const {line,path} of preview.edits)next=replacePaths(next,[line],[path],uid);
 return next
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
 const src=removed[0],old=src.source&&changes.copies?.find(c=>c.key===src.key);
 for(const path of paths){
  out=createOffset(out,src,path.points,path.closed,'copy/'+uid());
  const copy=out.copies.at(-1);
  copy.inherit=old?.inherit??true;
  copy.linked=!src.source||!!old?.linked;
  if(old?.rakba)copy.rakba=old.rakba
 }
 return out
}
