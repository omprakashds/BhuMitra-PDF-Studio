import {referenceName} from './layers.js';
import {intersection} from './linework.js';
import {sharedSide,applySide,localLines} from './shared-side.js';
export {localLines};
import {edges,length,nodeId,projectPoint,area} from './pdf-objects.js';
import {localCheck} from './point-motion.js';

export function colour(o,names,styles){
 const style=styles[o.group];
 if(style?.opacity===0)return '';
 const name=names.get(o.group)||'';
 if(referenceName(name))return 'red';
 if(style?.survey==='SS')return 'blue';
 if(['CS','RS'].includes(style?.survey))return 'red';
 if(style?.survey==='Other')return '';
 const ink=(!o.draw?.independent&&style?.ink)||o.ink;
 if(typeof ink==='string'&&/^#[0-9a-f]{6}$/i.test(ink)){
  const [r,g,b]=[1,3,5].map(i=>parseInt(ink.slice(i,i+2),16));
  if(r>Math.max(g,b)+20)return 'red';
  if(b>Math.max(g,r)+20)return 'blue'
 }
 if(/\bred\b|लाल/i.test(name))return 'red';
 if(/\bblue\b|नील/i.test(name))return 'blue';
 return ''
}
export function segments(objects,names,styles){
 const red=[],blue=[],types=new Map(),adjacent=new Map();
 for(const o of objects){
  if(o.type!=='line'||o.removed)continue;
  const type=colour(o,names,styles);
  if(!type)continue;
  types.set(o,type);
  if(type==='blue')for(const p of o.points){
   const k=nodeId(p);if(!adjacent.has(k))adjacent.set(k,new Set());
   adjacent.get(k).add(o)
  }
  edges(o).forEach(([a,b],i)=>{
   if(length(a,b)<.0001||o.bends?.some(([s,e])=>i>=s&&i<e))return;
   (type==='blue'?blue:red).push({o,i,a,b})
  })
 }
 return {red,blue,types,adjacent}
}
export function nearestLine(lines,p,radius,group){
 let hit,score=Infinity;
 for(const line of localLines(lines,p,radius)){
  const d=length(p,projectPoint(p,line.a,line.b));
  if(d>radius)continue;
  const rank=d+(group&&line.o.group!==group?radius*.1:0);
  if(rank<score){hit=line;score=rank}
 }
 return hit
}
// Use finite segment projections, preserving station along the red line.
// Close endpoints snap together, but a short stub cannot shrink a long side.
export function match(pair,target,radius,manual=false){
 const [a,b]=pair,{a:c,b:d}=target,n=length(a,b),m=length(c,d);
 if(Math.min(n,m)<.0001)return;
 const cos=((b.x-a.x)*(d.x-c.x)+(b.y-a.y)*(d.y-c.y))/(n*m);
 if(Math.abs(cos)<(manual?.7071:.9659))return;
 const [u,v]=cos>=0?[c,d]:[d,c];
 const shift=(p,end)=>length(p,end)<=Math.min(radius,n*.12)?end:projectPoint(p,u,v);
 const x=shift(a,u),y=shift(b,v);
 const ratio=length(x,y)/n;
 if(ratio<(manual?.55:.82)||ratio>(manual?1.45:1.2))return;
 const da=length(a,x),db=length(b,y),max=Math.max(da,db);
 if(!manual&&max>radius)return;
 return {target,points:[x,y],max,score:(da+db)/2+Math.abs(n-length(x,y))*.4}
}
// A split red side can appear to end at a junction. Compare the full
// continuous run as well as the individual segment before deciding.
function fitSide(pair,line,lines,r,manual){
 const short=match(pair,line,r,manual);
 if(short&&short.max<1e-7)return short;
 const run=continuous(line,lines);
 if(run.a===line.a&&run.b===line.b)return short;
 const full=match(pair,run,r,manual);
 return full&&(!short||full.score<short.score-1e-7)?full:short
}
export function nearby(pair,lines,radius,previous){
 const [first,second]=candidates(pair,lines,radius);
 if(previous){
  const keep=match(pair,previous.target,radius*1.35);
  if(keep&&(!first||keep.score<=first.score+radius*.2))return keep
 }
 if(first&&second&&second.score-first.score<radius*.08)return {ambiguous:true};
 return first
}
export function aligned(changes,objects,types,source,dest,vp,adjacent){
 const {a,b,o}=source;
 if(types.get(o)!=='blue')throw Error('Choose a blue source edge.');
 if(dest.some(p=>p.x<0||p.y<0||p.x>vp.width||p.y>vp.height))throw Error('Keep both endpoints on the PDF.');
 const plan=sharedSide(objects,o,[a,b],types,true);
 const moves=plan.expand(new Map([[nodeId(a),dest[0]],[nodeId(b),dest[1]]]));
 const shapes=[];
 for(const item of plan.lines){
  const pts=item.points.map(p=>moves.get(nodeId(p))||p);
  if(pts.every((p,i)=>length(p,item.points[i])<1e-7))continue;
  if(item.bends?.some(([s,e])=>pts[s]!==item.points[s]||pts[e%pts.length]!==item.points[e%pts.length]))throw Error('Straighten the adjacent curve before moving its endpoint.');
  if(!localCheck(item.points,item.closed,moves)(moves))throw Error('This match would fold a boundary. Choose a different red edge.');

  shapes.push({points:pts,closed:item.closed,delta:item.closed?area(pts)-area(item.points):0})
 }
 if(!shapes.length)throw Error('This edge is already aligned.');
 return {next:applySide(changes,plan.lines,moves),shapes,moves,lines:plan.lines}
}

// A red side may be split at parcel nodes. Extend a reference only along
// coincident straight continuations. Never cross a gap or follow a fork.
const links=new WeakMap();
function continuous(line,lines){
 if(!links.has(lines)){
  const map=new Map();
  for(const l of lines)for(const p of [l.a,l.b]){
   const k=nodeId(p);if(!map.has(k))map.set(k,[]);
   map.get(k).push(l)
  }
  links.set(lines,map)
 }
 const graph=links.get(lines);
 function extend(a,b){
  const dx=b.x-a.x,dy=b.y-a.y,n=length(a,b);
  let tip=b;
  for(let i=0;i<256;i++){
   let best=tip;
   for(const next of graph.get(nodeId(tip))||[]){
    if(next.o?.group!==line.o?.group)continue;
    const p=nodeId(next.a)===nodeId(tip)?next.b:next.a;
    if((p.x-best.x)*dx+(p.y-best.y)*dy<=1e-9)continue;
    if(Math.abs((p.x-a.x)*dy-(p.y-a.y)*dx)>1e-5*n)continue;
    best=p
   }
   if(best===tip)break;
   tip=best
  }
  return tip
 }
 return {...line,a:extend(line.b,line.a),b:extend(line.a,line.b)}
}
export function candidates(pair,lines,r,tap=null){
 const found=[],seen=new Set();
 for(const line of localLines(lines,tap?.p||pair[0],tap?.r||r)){
  const dist=tap?length(tap.p,projectPoint(tap.p,line.a,line.b)):length(pair[0],projectPoint(pair[0],line.a,line.b));
  if(dist>(tap?.r||r))continue;
  const hit=fitSide(pair,line,lines,r,!!tap);
  if(!hit)continue;
  const key=hit.points.map(nodeId).join('/');
  if(seen.has(key))continue;
  seen.add(key);found.push({...hit,dist})
 }
 return found.sort((a,b)=>(tap?a.dist-b.dist:0)||a.score-b.score).slice(0,12)
}

// Keep a snap through small pointer movements, but allow a deliberate move
// towards another boundary to win. Work in map units at the caller's zoom.
export function redPoint(p,lines,r,previous){
 const options=new Map();
 function add(target,point,corner){
  const dist=length(p,point),held=previous&&(corner?previous.corner&&nodeId(previous.point)===nodeId(point):previous.target===target&&!previous.corner);
  if(dist>r*(held?1.32:1))return;
  const key=nodeId(point),score=dist-r*((held?.24:0)+(corner?.28:0));
  if(!options.has(key)||score<options.get(key).score)options.set(key,{point,target,corner,score,held})
 }
 const close=[];
 for(const l of localLines(lines,p,r*1.35)){
  const q=projectPoint(p,l.a,l.b);
  if(length(p,q)>r*1.35)continue;
  const end=length(q,l.a)<length(q,l.b)?l.a:l.b;
  add(l,end,true);
  // Red crossings are often exported as unbroken strokes without a vertex.
  if(close.length<32){
   for(const other of close){
    if(other.o?.group!==l.o?.group)continue;
    const hit=intersection(l.a,l.b,other.a,other.b);
    if(hit&&length(hit,p)<r*.55)add(l,{x:hit.x,y:hit.y},true)
   }
   close.push(l)
  }
  if(length(q,end)>r*.25||length(p,end)>r)add(l,q,false)
 }
 const [best,next]=[...options.values()].sort((a,b)=>a.score-b.score);
 if(!best)return;
 if(next&&!best.held&&next.score-best.score<r*.09&&length(best.point,next.point)>r*.18)return {ambiguous:true};
 return best
}
export function viableMatches(hits,validate){
 const options=[];let reason='';
 for(const hit of hits){
  try{const preview=validate(hit);options.push({...hit,preview})}
  catch(err){reason||=err.message}
 }
 return {options,reason}
}

// Manual selection keeps distinct alternatives, even where Auto-align
// intentionally avoids picking between two equally close Red edges.
export function pointTargets(p,lines,r){
 const unique=new Map(),near=[];
 function add(target,point,kind){
  const distance=length(p,point),key=nodeId(point);
  if(distance>r||distance<1e-5)return;
  const rank=kind==='Line'?1:0;
  const old=unique.get(key);
  if(!old||rank<old.rank)unique.set(key,{target,point,kind,distance,rank,corner:!rank})
 }
 for(const line of localLines(lines,p,r)){
  const q=projectPoint(p,line.a,line.b);
  if(length(p,q)>r)continue;
  add(line,line.a,'Corner');add(line,line.b,'Corner');add(line,q,'Line');
  near.push(line)
 }
 // Bound intersection work on dense sheets and consider nearest lines first.
 const local=near.sort((a,b)=>length(p,projectPoint(p,a.a,a.b))-length(p,projectPoint(p,b.a,b.b))).slice(0,40);
 local.forEach((l,i)=>{
  for(const other of local.slice(0,i)){
   if(other.o?.group!==l.o?.group)continue;
   const hit=intersection(l.a,l.b,other.a,other.b);
   if(hit)add(l,{x:hit.x,y:hit.y},'Junction')
  }
 });
 return [...unique.values()].sort((a,b)=>a.distance-b.distance||a.rank-b.rank)
}

// Directions are screen-relative even when the sheet is rotated.
export function nudgePoint(p,dx,dy,step,rotation){
 const c=Math.cos(rotation),s=Math.sin(rotation);
 return {x:p.x+step*(dx*c+dy*s),y:p.y+step*(dy*c-dx*s)}
}
