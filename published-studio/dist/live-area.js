import {area,validLoop,edges,length,projectPoint} from './pdf-objects.js';
import {outlines} from './mauja.js';
import {bounds} from './print-boundary.js';
import {intersection} from './linework.js';
import {inside} from './pdf-offset.js';
import {labelPoint} from './rakba-geometry.js';
import {audit} from './gis.js';
import {factor} from './rakba-import.js';

const near=(a,b)=>a.x<=b.x+b.width+1e-5&&b.x<=a.x+a.width+1e-5&&a.y<=b.y+b.height+1e-5&&b.y<=a.y+a.height+1e-5;
const margin=(b,d)=>({x:b.x-d,y:b.y-d,width:b.width+d*2,height:b.height+d*2});
const faceLines=points=>({points,closed:true,type:'line'});
const epsilon=a=>Math.max(1e-5,a*1e-9);
export const decimal=(pixels,scale)=>pixels>0&&scale>0&&Number.isFinite(scale)&&Number.isFinite(pixels)?pixels*factor(scale):null;
const format=new Intl.NumberFormat('en-IN',{maximumFractionDigits:5});
export function measurement(pixels,scale){
 const value=decimal(pixels,scale);
 if(!(pixels>0&&Number.isFinite(pixels)))return '—';
 return value===null?format.format(pixels)+' px²':(value<.00001?'<0.00001':format.format(value))+' decimal'
}
export function changeText(now,was,scale){
 const delta=now-was;
 return Math.abs(delta)<epsilon(was)?'':(delta>0?'+':'−')+measurement(Math.abs(delta),scale)
}
// Every measured face must use a real length of the selected divider.
// Touching a corner is insufficient and a dangling end never closes a plot.
function follows(face,line){
 const sides=edges(line);
 return edges(faceLines(face)).some(([a,b])=>sides.some(([c,d])=>
  length(a,b)>1e-6&&length(a,projectPoint(a,c,d))<1e-5&&length(b,projectPoint(b,c,d))<1e-5))
}
export function cutContext(pieces,line,visible){
 const boxes=pieces.map(p=>bounds(p.points));
 return visible.filter(o=>o===line||o.type==='line'&&o.group===line.group&&!o.removed&&!o.filled&&boxes.some(box=>near(box,bounds(o.points))))
}
function measureCut(local,line,complete=false){
 const polygons=paths=>outlines(paths,Infinity,Infinity,true);
 const parents=polygons(local);
 if(!parents.length&&!complete)return [];
 const boundary=bounds(line.points);
 const after=polygons([...local,line]).filter(f=>near(bounds(f.points),boundary)&&follows(f.points,line));
 // A final segment may close a previously open U shape at T junctions.
 // Only accept this case with the complete graph and no pre-existing coverage.
 if(complete&&after.length===1&&line.draw){
  const f=after[0],box=bounds(f.points);
  const prior=parents.filter(p=>near(bounds(p.points),box)).map(p=>p.points);
  if(!prior.length||audit(prior,f.points,true,true).covered<epsilon(f.size))
   return [{points:f.points,pixels:f.size,at:labelPoint(f.points)}]
 }
 if(after.length<2)return [];
 const results=[];
 for(const parent of parents){
  if(!near(bounds(parent.points),boundary))continue;
  const pieces=after.filter(f=>f.size<parent.size-epsilon(parent.size)&&inside(parent.points,labelPoint(f.points)));
  if(pieces.length<2)continue;
  // Nested rings need a separate hole interpretation. Never count those as simple land.
  if(parents.some(f=>f!==parent&&f.size<parent.size&&near(bounds(parent.points),bounds(f.points))&&inside(parent.points,labelPoint(f.points))))continue;
  const check=audit(pieces.map(f=>f.points),parent.points,true,true);
  if(check.invalid||check.excess+check.beyond+check.gap>epsilon(parent.size))continue;
  results.push(...pieces.map(f=>({points:f.points,pixels:f.size,at:labelPoint(f.points)})))
 }
 return results.sort((a,b)=>a.at.y-b.at.y||a.at.x-b.at.x)
}
// Resolve locally only on selection or a geometry change. Never polygonize on pan/zoom.
export function splitAreas(line,visible){
 if(!line||line.closed||line.type!=='line'||line.filled||line.points.length<2)return [];
 const box=bounds(line.points),radius=Math.max(box.width,box.height,1);
 const candidates=visible.filter(o=>o!==line&&o.type==='line'&&!o.filled&&!o.removed&&o.group===line.group)
   .map(o=>({o,b:bounds(o.points)}));
 // A line that meets the network only once cannot divide land.
 const segments=edges(line);
 let first=null,through=false;
 search:for(const {o,b} of candidates){
  if(!near(box,b))continue;
  for(const [a,c] of edges(o))for(const [p,q] of segments){
   const t=intersection(a,c,p,q);
   if(!t)continue;
   if(first&&length(first,t)>1e-5){through=true;break search}
   first=t
  }
 }
 if(!through)return [];
 let previous=-1;
 for(const distance of [0,radius,radius*4,Infinity]){
  const search=Number.isFinite(distance)?margin(box,distance):null;
  const local=candidates.filter(t=>!search||near(t.b,search)).map(t=>t.o);
  if(local.length===previous)continue;
  previous=local.length;
  const pieces=measureCut(local,line,local.length===candidates.length);
  if(pieces.length){
   // Include dividers and holes inside the parent even when their own
   // bounds do not intersect the picked edge.
   const complete=cutContext(pieces,line,candidates.map(c=>c.o));
   const set=new Set(complete);
   return set.size===local.length&&local.every(o=>set.has(o))?pieces:measureCut(complete,line,complete.length===candidates.length)
  }
  if(local.length===candidates.length)return []
 }
 return []
}
export function surveyArea(state){
 if(state.batwara&&state.pieces?.length)return state.pieces.map((p,i)=>({name:p.label||'Part '+(i+1),pixels:p.area}));
 const plot=state.open?state.plots.find(p=>p.id===state.open):state.activePlot;
 if(!plot||plot.points.length<3)return [];
 if(!validLoop(plot.points))return [{name:'Check boundary',pixels:null}];
 return [{name:state.open?'If closed':plot.name||'Plot',pixels:plot.region?.pixelArea??area(plot.points)}]
}

// This row lives outside the horizontally scrolling PDF tools.
export function makeMeter(root,live,choose){
 const readout=root.querySelector('[data-id="readout"]');
 const items=readout.querySelector('div'),setup=readout.querySelector('button');
 setup.onclick=()=>live().openScale();
 let prev='';
 return (pieces=[],current=-1,detail='')=>{
  const {scale,excelEstimate}=live();
  const captions=pieces.map(({name,pixels})=>name+(pixels?' · '+measurement(pixels,scale):''));
  const key=JSON.stringify([captions,current,detail,!!scale,excelEstimate]);
  if(key===prev)return;
  prev=key;
  const active=captions.length>0;
  readout.hidden=!active;
  root.classList.toggle('has-meter',active);
  setup.hidden=!!scale;
  items.replaceChildren();
  if(!active)return;
  const add=(tag,text)=>{const n=document.createElement(tag);n.textContent=text;items.append(n);return n};
  if(excelEstimate&&scale)add('small','Approx.');
  captions.forEach((text,i)=>{
   if(current<0)add('b',text);
   else{
    const b=add('button',text);
    b.type='button';b.setAttribute('aria-pressed',String(i===current));b.onclick=()=>choose(i);
   }
  });
  if(detail)add('small',detail);
  if(current>=0){
   const pressed=items.querySelector('[aria-pressed=true]');
   if(pressed)items.scrollTop+=pressed.getBoundingClientRect().top-items.getBoundingClientRect().top
  }
 }
}
