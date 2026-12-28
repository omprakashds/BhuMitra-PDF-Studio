import {shareSizes} from './rakba-balance.js';
import {union} from './plot-union.js';
import {area,validLoop,length,projectPoint} from './pdf-objects.js';
import {containsPath} from './gis.js';
import {inside} from './pdf-offset.js';
import {intersection} from './linework.js';
import {bounds} from './print-boundary.js';
const eps=1e-7;
export const key=p=>Math.round(p.x*1e7)+':'+Math.round(p.y*1e7);
export const edges=p=>p.map((v,i)=>[v,p[(i+1)%p.length]]);
export const edgeId=(a,b)=>[key(a),key(b)].sort().join('/');
const winding=p=>edges(p).reduce((s,[a,b])=>s+a.x*b.y-b.x*a.y,0);
const normal=p=>winding(p)>0?p:p.slice().reverse();
const on=(p,a,b)=>length(p,projectPoint(p,a,b))<eps;
export function assess(actual,target){
 const delta=actual-target,pct=100*Math.abs(delta)/target;
 const status=delta>.99+1e-9?'Over cap':Math.abs(delta)<Math.min(.000005,target*.000001)?'Exact':pct>5+1e-8?'Review':delta>0?'Within · over':'Within · short';
 return {actual,target,delta,pct,over:Math.max(0,delta),status}
}
// Relative least squares with a common Lagrange multiplier. Saturated
// children stop receiving area once the absolute overshoot cap binds.
export function allocate(targets,available){
 const sum=targets.reduce((a,b)=>a+b,0);
 if(!targets.length||targets.some(t=>!(t>0))||!(available>0)||available>sum+.99*targets.length+1e-9)return null;
 if(targets.length===1)return [available];
 const value=(t,k)=>Math.max(0,Math.min(t+.99,t+k*t*t));
 let lo=-1/Math.min(...targets),hi=.99*lo*lo;
 for(let i=0;i<100;i++){
  const k=(hi+lo)/2;
  if(targets.reduce((n,t)=>n+value(t,k),0)<available)lo=k;else hi=k
 }
 const sizes=targets.map(t=>value(t,(hi+lo)/2));
 return sizes.some(s=>s<=1e-8)?null:sizes
}
function clip(poly,axis,h,dir){
 const out=[];
 const add=p=>{if(!out.length||length(out.at(-1),p)>eps)out.push(p)};
 for(const [a,b] of edges(poly)){
  const x=(axis(a)-h)*dir,y=(axis(b)-h)*dir;
  if(x<=0)add(a);
  if((x<=0)!==(y<=0)){
   const t=x/(x-y);add({x:a.x+t*(b.x-a.x),y:a.y+t*(b.y-a.y)})
  }
 }
 if(out.length>1&&length(out.at(-1),out[0])<eps)out.pop();
 return out
}
function divide(poly,axis,goal){
 let lo=Infinity,hi=-Infinity;
 for(const p of poly){lo=Math.min(lo,axis(p));hi=Math.max(hi,axis(p))}
 for(let i=0;i<60;i++){
  const h=(lo+hi)/2;
  if(area(clip(poly,axis,h,1))<goal)lo=h;else hi=h
 }
 const pair=[clip(poly,axis,hi,1),clip(poly,axis,hi,-1)];
 return pair.every(p=>validLoop(p))?pair:null
}
export function nodeParts(parent,parts){
 const vertices=[...new Map([parent,...parts].flat().map(p=>[key(p),p])).values()];
 function node(poly){
  return edges(normal(poly)).flatMap(([a,b])=>[a,...vertices.filter(p=>key(p)!==key(a)&&key(p)!==key(b)&&on(p,a,b)).sort((p,q)=>length(a,p)-length(a,q))])
 }
 return [node(parent),...parts.map(node)]
}
export function check(g,parts,f){
 const fail=reason=>({reason,parts,ok:false});
 if(!f||!g.ring||!parts||parts.length!==g.rows.length||!parts.every(p=>p&&validLoop(p)))return fail('Invalid or disconnected outline');
 const [ring,...cells]=nodeParts(g.ring,parts);
 const stats=cells.map((p,i)=>assess(area(p)*f,g.rows[i].target));
 const reject=reason=>({...fail(reason),stats});
 if(g.excelBalance){
  for(const m of stats)if(m.status!=='Exact')m.status=m.delta>0?'Above target':'Below target';
 }else if(stats.some(m=>m.status==='Over cap'))return reject('Over 0.99 decimal');
 if(Math.abs(cells.reduce((s,p)=>s+area(p),0)-area(ring))>Math.max(eps,area(ring)*1e-8))return reject('Gap or overlap');
 const border=new Set(edges(ring).map(([a,b])=>edgeId(a,b))),uses=new Map(),segments=[];
 for(const [i,p] of cells.entries()){
  if(!validLoop(p)||!containsPath(ring,p,true))return reject('Outside RS or crossed sides');
  if(g.rows[i].label&&!inside(p,g.rows[i].label))return reject('SS label outside child');
  const box=bounds(p),perimeter=edges(p).reduce((sum,[a,b])=>sum+length(a,b),0);
  if(Math.min(box.width,box.height)<=eps||area(p)/perimeter**2<.0001)return reject('Sliver');
  for(const [a,b] of edges(p)){
   const id=edgeId(a,b),prev=uses.get(id);
   if(prev){
    if(prev.count>1||key(a)!==key(prev.b))return reject('Overlapping edges');
    prev.count++
   }else{
    const item={a,b,count:1};uses.set(id,item);segments.push(item)
   }
  }
 }
 for(const [id,e] of uses)if(e.count!==(border.has(id)?1:2))return reject('Unmatched shared edge');
 for(const id of border)if(!uses.has(id))return reject('RS boundary changed');
 for(let i=0;i<segments.length;i++){
  const {a,b}=segments[i];
  for(let j=i+1;j<segments.length;j++){
   const {a:c,b:d}=segments[j];
   if(Math.min(a.x,b.x)>Math.max(c.x,d.x)||Math.min(c.x,d.x)>Math.max(a.x,b.x)||Math.min(a.y,b.y)>Math.max(c.y,d.y)||Math.min(c.y,d.y)>Math.max(a.y,b.y))continue;
   const hit=intersection(a,b,c,d);
   if(hit&&Math.min(length(a,hit),length(b,hit))>eps)return reject('Crossed divisions')
  }
 }
 return {ok:true,parts:cells,stats,internal:segments.filter(e=>e.count===2)}
}
export function labelPoint(ps){
 const b=bounds(ps),p={x:b.x+b.width/2,y:b.y+b.height/2};
 if(inside(ps,p))return p;
 let best=0,result;
 for(let i=1;i<=15;i++){
  const y=b.y+i*b.height/16;
  const xs=edges(ps).filter(([a,b])=>(a.y>y)!==(b.y>y)).map(([a,b])=>a.x+(b.x-a.x)*(y-a.y)/(b.y-a.y)).sort((a,b)=>a-b);
  for(let j=1;j<xs.length;j+=2)if(xs[j]-xs[j-1]>best){
   best=xs[j]-xs[j-1];result={x:(xs[j]+xs[j-1])/2,y}
  }
 }
 return result||ps[0]
}
// Symmetric, length-weighted distance from each SS outline to its own
// reference. Sampling both ways penalises missing bends and added detours.
function distances(a,b){
 let sum=0,total=0,peak=0;
 const target=edges(b);
 for(const [u,v] of edges(a)){
  const w=length(u,v)/5;
  for(let j=0;j<5;j++){
   const t=(j+.5)/5,p={x:u.x+(v.x-u.x)*t,y:u.y+(v.y-u.y)*t};
   let d=Infinity;
   for(const [c,e] of target)d=Math.min(d,length(p,projectPoint(p,c,e)));
   sum+=w*d;total+=w;peak=Math.max(peak,d)
  }
 }
 return {sum,total,peak}
}
export function deviation(g,item){
 if(!item)return null;
 let sum=0,total=0,peak=0;
 for(const [i,r] of g.rows.entries())if(r.old){
  const p=item.parts[i];
  for(const d of [distances(p,r.old),distances(r.old,p)]){
   sum+=d.sum;total+=d.total;peak=Math.max(peak,d.peak)
  }
 }
 return total?{mean:sum/total,peak}:null
}
// Follow different survey directions within each branch of a subdivision.
// A cut has to separate the reference positions and allocate the full sum
// of the balanced shares on each side. Bound the search for large sheets.
function branching(g,sizes,f,dirs,add){
 const anchors=g.rows.map(r=>r.label||r.anchor);
 if(!anchors.every(Boolean)||anchors.length<3||anchors.length>12)return;
 const axes=dirs.slice(0,8).map(t=>p=>Math.cos(t)*p.x+Math.sin(t)*p.y);
 let budget=96;
 function solve(poly,ids,limit){
  if(ids.length===1)return [{[ids[0]]:poly}];
  const options=[];
  for(const axis of axes){
   const order=ids.slice().sort((i,j)=>axis(anchors[i])-axis(anchors[j]));
   let goal=0;
   for(let k=1;k<order.length;k++){
    goal+=sizes[order[k-1]]/f;
    const gap=axis(anchors[order[k]])-axis(anchors[order[k-1]]);
    if(gap>eps)options.push({axis,goal,left:order.slice(0,k),right:order.slice(k),score:gap*Math.sqrt(k*(order.length-k))})
   }
  }
  const found=[];
  for(const {axis,goal,left,right} of options.sort((a,b)=>b.score-a.score)){
   if(--budget<0)break;
   const cut=divide(poly,axis,goal);
   if(!cut||left.some(i=>!inside(cut[0],anchors[i]))||right.some(i=>!inside(cut[1],anchors[i])))continue;
   const first=solve(cut[0],left,Math.min(limit,3));
   if(!first.length)continue;
   const second=solve(cut[1],right,Math.min(limit,3));
   for(const a of first)for(const b of second){
    found.push({...a,...b});
    if(found.length===limit)return found
   }
  }
  return found
 }
 const ids=anchors.map((_,i)=>i);
 for(const parts of solve(g.ring,ids,15))add(ids.map(i=>parts[i]),'Batwara · blue directions')
}
export function generate(g,f,options={}){
 const {sizes:custom,angle:degrees,blue=false}=options;
 const fixed=Number.isFinite(degrees);
 if(g.errors.length||!g.ring||!f)return [];
 const neighbours=g.rows.filter(r=>r.neighbor);
 const remaining=area(g.ring)*f-g.rows.reduce((s,r)=>s+(r.neighbor?0:r.target),0);
 const adjusted=neighbours.length&&allocate(neighbours.map(r=>r.target),remaining);
 const sizes=custom?custom:g.excelBalance?shareSizes(g.rows,area(g.ring)*f):adjusted?g.rows.map(r=>r.neighbor?adjusted.shift():r.target):allocate(g.rows.map(r=>r.target),area(g.ring)*f);
 if(!sizes){g.failure='Impossible area allocation';return []}
 const list=[],seen=new Set(),n=g.rows.length,box=bounds(g.ring);
 function add(parts,method){
  const item=check(g,parts,f);
  if(!item.ok){g.failure=item.reason;return}
  const sig=item.parts.map(p=>p.map(key).sort().join('|')).join('/');
  if(seen.has(sig))return;
  seen.add(sig);
  let change=0;
  for(const [i,p] of item.parts.entries()){
   const old=g.rows[i].old;
   if(!old)continue;
   const sides=edges(old);
   for(const v of p){
    let nearest=Infinity;
    for(const [a,b] of sides)nearest=Math.min(nearest,length(v,projectPoint(v,a,b)));
    change+=nearest**2/p.length
   }
  }
  item.cost=item.stats.reduce((s,m,i)=>s+(g.rows[i].neighbor?0:(m.delta/m.target)**2),0);
  item.shape=change+item.internal.reduce((s,e)=>s+length(e.a,e.b),0)*1e-6;
  if(g.excelBalance){
   item.balanceError=Math.max(...item.stats.map((m,i)=>!custom&&g.rows[i].neighbor?0:Math.abs(m.actual-sizes[i])));
   item.metric=deviation(g,item)
  }
  list.push({...item,method})
 }
 if(!custom&&!fixed&&(!g.excelBalance||g.available>=g.rows[0].parent-1e-9)&&g.rows.every(r=>r.old))add(g.rows.map(r=>r.old),'Existing blue');
 // Prefer moving only one common side before trying a whole-parent split.
 if(!custom&&!fixed&&(!g.excelBalance||g.available>=g.rows[0].parent-1e-9)&&n>2&&neighbours.length===n-1&&g.rows.every(r=>r.old)){
  const i=g.rows.findIndex(r=>!r.neighbor),owner=g.rows[i];
  for(const [j,r] of g.rows.entries())if(r.neighbor){
   const ring=union([owner.old,r.old]);
   if(!ring.length)continue;
   const pair=generate({ring,rows:[owner,r],errors:[]},f);
   if(!pair.length)continue;
   const parts=g.rows.map(x=>x.old);
   [parts[i],parts[j]]=pair[0].parts;
   add(parts,'Shared side · SS '+r.ss)
  }
 }
 if(n===1)add([g.ring],'RS outline');
 else{
  const dirs=[0,Math.PI/2];
  const shared=new Map();
  for(const r of g.rows)if(r.old)for(const [a,b] of edges(r.old)){
   const k=edgeId(a,b);if(shared.has(k))shared.get(k).count++;else shared.set(k,{a,b,count:1})
  }
  const sides=[...shared.values(),...edges(g.ring).map(([a,b])=>({a,b,count:0}))].sort((a,b)=>b.count-a.count||length(b.a,b.b)-length(a.a,a.b));
  for(const {a,b} of sides){
   const angle=Math.atan2(b.y-a.y,b.x-a.x)+Math.PI/2;
   if(dirs.every(t=>Math.abs(Math.sin(t-angle))>.01))dirs.push(angle);
   if(dirs.length>=8)break
  }
  if(!fixed&&g.excelBalance&&g.rows.some(r=>r.old))branching(g,sizes,f,dirs,add);
  if(!fixed&&n<=6&&g.rows.some(r=>r.unlabelled)){
   for(let i=0;i<18;i++){
    const angle=i*Math.PI/18;
    if(dirs.every(t=>Math.abs(Math.sin(t-angle))>.01))dirs.push(angle)
   }
  }
  if(fixed)dirs.splice(0,dirs.length,(degrees+90)*Math.PI/180);
  if(blue){
   // Extend the actual common blue side to both RS edges. Keep only
   // candidates which still contain the correct SS labels and pass check().
   if(n===2)for(const {a,b,count} of sides.filter(s=>s.count===2).slice(0,12)){
    const axis=p=>(b.x-a.x)*(p.y-a.y)-(b.y-a.y)*(p.x-a.x);
    const pair=[clip(g.ring,axis,0,1),clip(g.ring,axis,0,-1)];
    if(pair.every(p=>p.length>=3)){
     add(pair,'Blue divider');add(pair.slice().reverse(),'Blue divider');
     // Slide a divider that overshoots just far enough to respect the cap.
     const total=area(g.ring)*f,first=area(pair[0])*f;
     for(const i of [0,1]){
      const goal=Math.max(total-g.rows[1-i].target-.99,Math.min(first,g.rows[i].target+.99));
      if(!g.excelBalance&&goal>0&&goal<total&&Math.abs(first-goal)>1e-8){
       const limited=divide(g.ring,axis,goal/f);
       if(limited)add(i?limited.reverse():limited,'Parallel to blue')
      }
     }
    }
   }
   for(let i=0;i<18;i++){
    const t=i*Math.PI/18;
    if(dirs.every(d=>Math.abs(Math.sin(d-t))>.01))dirs.push(t)
   }
  }
  for(const [k,angle] of dirs.entries()){
   const axis=p=>Math.cos(angle)*(p.x-box.x)+Math.sin(angle)*(p.y-box.y);
   const anchor=i=>g.rows[i].label||g.rows[i].anchor;
   const indices=g.rows.map((r,i)=>i),known=indices.filter(anchor).sort((a,b)=>axis(anchor(a))-axis(anchor(b)));
   const missing=indices.filter(i=>!anchor(i));
   const orders=[indices.map(i=>anchor(i)?known.shift():i)];
   const ordered=orders[0].filter(anchor);
   if(ordered.length&&missing.length)for(let i=0;i<=ordered.length;i++)orders.push([...ordered.slice(0,i),...missing,...ordered.slice(i)]);
   for(const order of orders){
    const result=[];let rest=g.ring;
    for(const i of order.slice(0,-1)){
     const cut=divide(rest,axis,sizes[i]/f);
     if(!cut){rest=null;break}
     result[i]=cut[0];rest=cut[1]
    }
    if(rest){result[order.at(-1)]=rest;add(result,fixed?degrees+'°':k===0?'Vertical':k===1?'Horizontal':'Survey direction')}
   }
  }
  // Recursively split clusters on alternating axes for staggered layouts.
  for(const start of fixed?[]:[0,1]){
   const result=[];
   function branch(poly,ids,level){
    if(ids.length===1){result[ids[0]]=poly;return true}
    const axis=level%2?p=>p.y:p=>p.x;
    if(ids.every(i=>g.rows[i].label))ids.sort((a,b)=>axis(g.rows[a].label)-axis(g.rows[b].label));
    const at=Math.ceil(ids.length/2),left=ids.slice(0,at),right=ids.slice(at);
    const cut=divide(poly,axis,left.reduce((s,i)=>s+sizes[i],0)/f);
    return !!cut&&branch(cut[0],left,level+1)&&branch(cut[1],right,level+1)
   }
   if(branch(g.ring,g.rows.map((_,i)=>i),start))add(result,'Grouped divisions')
  }
 }
 if(blue)return list;
 if(g.excelBalance){
  const balanced=list.filter(it=>it.balanceError<1e-6);
  // An unnumbered cell's interior point is a location hint, never a PDF label.
  const located=balanced.filter(it=>g.rows.every((r,i)=>!r.anchor||inside(it.parts[i],r.anchor)));
  if(balanced.length)return (located.length?located:balanced).sort((a,b)=>
   Number(b.method.startsWith('Shared side'))-Number(a.method.startsWith('Shared side'))||
   (a.metric?.mean||0)-(b.metric?.mean||0)||a.shape-b.shape).slice(0,6)
 }
 return list.sort((a,b)=>Math.abs(a.cost-b.cost)>1e-14?a.cost-b.cost:Number(b.method.startsWith('Shared side'))-Number(a.method.startsWith('Shared side'))||a.shape-b.shape).slice(0,6)
}

// Split coincident borders at all vertices before comparing their direction.
// Adjacent parents run along the same edge in opposite directions.
export function overlaps(a,b){
 const [p,q]=nodeParts(a,[b]),left=edges(p),right=edges(q);
 for(const [u,v] of left)for(const [c,d] of right){
  if(key(u)===key(c)&&key(v)===key(d))return true;
  const hit=intersection(u,v,c,d);
  if(hit&&[u,v,c,d].every(x=>length(x,hit)>eps))return true
 }
 const enters=(es,ring,other)=>es.some(([u,v])=>{
  const m={x:(u.x+v.x)/2,y:(u.y+v.y)/2};
  return inside(ring,m)&&!other.some(([a,b])=>on(m,a,b))
 });
 return enters(left,q,right)||enters(right,p,left)
}

// Reuse the same area solver for a single straight PDF divider.
export {divide as parallelDivision};
