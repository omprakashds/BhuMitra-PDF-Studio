import {edges,length,projectPoint,validLoop} from './pdf-objects.js';
import {trimPreview} from './linework.js';
import {outlines} from './mauja.js';
import {audit} from './gis.js';
import {bounds} from './print-boundary.js';
import {factor} from './rakba-import.js';

// Advisory only. Compare within each parent, even on a divider crossing several plots.
export function smallParts(parts,scale){
 const totals=new Map(),flags=[];
 for(const f of parts)totals.set(f.parent,(totals.get(f.parent)||0)+f.pixels);
 parts.forEach((f,i)=>{
  if(!f.parent||!(f.pixels>0))return;
  const ratio=f.pixels/totals.get(f.parent);
  if(ratio<=.0005||(scale>0&&f.pixels*factor(scale)<=.01&&ratio<=.05))flags.push(i)
 });
 return flags
}
const mid=(a,b)=>({x:(a.x+b.x)/2,y:(a.y+b.y)/2});
const on=(obj,p)=>edges(obj).some(([a,b])=>length(projectPoint(p,a,b),p)<1e-5);
const loop=points=>({points,closed:true});

// Rebuild the affected face and prove it covers exactly the two input parts.
// No switching to other layers, extending loose tips or changing adjacent paths.
export function previewJoin(parts,index,line,lines){
 const part=parts[index];
 if(!part?.parent||!lines.includes(line)||line.closed||line.filled||line.bends?.length)return;
 const local=lines.filter(o=>o.group===line.group&&o.type==='line'&&!o.filled&&!o.removed);
 const options=[];
 for(const [a,b] of edges(loop(part.points))){
  const p=mid(a,b);
  if(!on(line,p))continue;
  const j=parts.findIndex(f=>f!==part&&f.parent===part.parent&&on(loop(f.points),p));
  if(j<0||options.some(o=>o.j===j))continue;
  const neighbour=parts[j];
  let trim;
  try{trim=trimPreview(line,p,local)}catch{continue}
  if(trim.joints.length!==2||!edges(trim.cut).every(([s,t])=>[s,t,mid(s,t)].every(q=>on(loop(part.points),q)&&on(loop(neighbour.points),q))))continue;
  const after=local.filter(o=>o!==line).concat(trim.paths.map(path=>({...path,type:'line'})));
  const sum=part.pixels+neighbour.pixels,tol=Math.max(1e-5,sum*1e-9);
  for(const face of outlines(after,Infinity,Infinity,true)){
   if(Math.abs(face.size-sum)>tol||!validLoop(face.points))continue;
   const c=audit([part.points,neighbour.points],face.points,true,true);
   if(!c.invalid&&c.excess+c.gap+c.beyond<=tol){
    options.push({j,trim,points:face.points,sum});break
   }
  }
 }
 return options.length===1?options[0]:null
}

export function reviewSmall(parts,flags,scale,measure,preview,apply){
 const d=document.createElement('dialog');
 d.className='bm-small-review';d.setAttribute('aria-label','Review small portions');
 d.innerHTML='<strong>Review small portions</strong><p></p><select aria-label="Small portion"></select><div></div><output role="status"></output><footer><button autofocus>Keep unchanged</button><button class="apply">Confirm repair</button></footer>';
 const select=d.querySelector('select'),box=d.querySelector('div'),out=d.querySelector('output');
 const [keep,confirm]=d.querySelectorAll('button');
 const size=n=>measure(n,scale);
 d.querySelector('p').textContent=flags.length+' flagged · '+size(flags.reduce((n,i)=>n+parts[i].pixels,0))+' combined. Small portions can be genuine. Check the map and labels first.';
 for(const i of flags)select.add(new Option('Part '+(i+1)+' · '+size(parts[i].pixels),i));
 let plan;
 function render(){
  const i=Number(select.value),part=parts[i];
  plan=null;
  try{plan=preview(i)}catch{}
  confirm.hidden=!plan;
  const b=bounds(part.points),pad=Math.max(b.width,b.height)*.55;
  const view=[b.x-pad,b.y-pad,b.width+2*pad,b.height+2*pad].join(' ');
  const shape=(ps,fill,stroke,tag='polygon')=>'<'+tag+' points="'+ps.map(p=>[+p.x,+p.y].join(',')).join(' ')+'" fill="'+fill+'" stroke="'+stroke+'" stroke-width="2" vector-effect="non-scaling-stroke"/>';
  const panel=(label,shapes)=>'<section>'+label+'<svg viewBox="'+view+'" aria-label="'+label+'">'+shapes+'</svg></section>';
  const before=shape(part.parent,'#eef2ff','#42447e')+shape(part.points,'#ffde9c','#ae5300');
  box.innerHTML=plan?panel('Before',before+shape(plan.trim.cut.points,'none','#be123c','polyline'))+panel('After',shape(plan.points,'#c8f4e9','#007660')):panel('Current portion',before);
  out.textContent=plan?'Remove the red divider section. Join part '+(i+1)+' to part '+(plan.j+1)+' ('+size(parts[plan.j].pixels)+'). Result · '+size(plan.sum)+'. Labels stay in place. PDF Undo restores the divider.':'No single editable divider verified. Keep this portion or inspect the boundary manually.'
 }
 select.onchange=render;
 keep.onclick=()=>d.close();
 confirm.onclick=()=>{
  if(!plan)return;
  try{if(apply(plan)){d.close();return}}catch{}
  out.textContent='Repair was not saved. Check locks and reselect the divider.'
 };
 d.onclose=()=>d.remove();
 d.addEventListener('keydown',e=>e.stopPropagation());
 document.body.append(d);render();d.showModal()
}
