import {area,validLoop,edges,length,projectPoint} from './pdf-objects.js';
import {outlines} from './mauja.js';
import {bounds} from './print-boundary.js';
import {intersection} from './linework.js';
import {inside} from './pdf-offset.js';
import {localLines} from './shared-side.js';
import {labelPoint,parallelDivision} from './rakba-geometry.js';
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
  results.push(...pieces.map(f=>({parent:parent.points,points:f.points,pixels:f.size,at:labelPoint(f.points)})))
 }
 // Keep the same side selected when a nearly vertical divider tilts.
 if(results.length===2&&line.points.length===2){
  const [a,b]=line.points;
  const side=p=>(p.at.x-a.x)*(b.y-a.y)-(p.at.y-a.y)*(b.x-a.x);
  return results.sort((x,y)=>side(x)-side(y))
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
// Keep a preview local to the drawing layer. Build its spatial index once
// per visible geometry array. A preview never writes PDF objects.
const drawings=new WeakMap();
export function previewCut(points,group,visible){
 if(points.length<2)return [];
 let spans=drawings.get(visible);
 if(!spans){
  spans=[];
  for(const o of visible)if(o.type==='line'&&!o.filled&&!o.removed){
   const b=bounds(o.points);
   spans.push({a:{x:b.x,y:b.y},b:{x:b.x+b.width,y:b.y+b.height},o})
  }
  drawings.set(visible,spans)
 }
 const box=bounds(points),center={x:box.x+box.width/2,y:box.y+box.height/2};
 const line={type:'line',group,points,closed:false};
 const local=localLines(spans,center,Math.max(box.width,box.height,1)*2).filter(s=>s.o.group===group);
 const parts=splitAreas(line,local.map(s=>s.o));
 if(parts.length<2)return [];
 // Include internal holes and dividers further from the short intersection.
 const region=bounds(parts.flatMap(f=>f.points));
 const full=localLines(spans,{x:region.x+region.width/2,y:region.y+region.height/2},Math.max(region.width,region.height)/2+1e-5);
 return measureCut(full.filter(s=>s.o.group===group).map(s=>s.o),line)
}
export function cutReadings(parts,index,scale,target){
 const chosen=parts[index];
 if(!chosen||parts.length<2)return null;
 const siblings=parts.filter(p=>p.parent===chosen.parent);
 const total=siblings.reduce((n,p)=>n+p.pixels,0);
 if(!(total>0)||siblings.length<2)return null;
 const remaining=siblings.reduce((n,p)=>n+(p===chosen?0:p.pixels),0);
 const measured=decimal(chosen.pixels,scale),limit=decimal(total,scale);
 const value=String(target??'').trim();
 const valid=limit!==null&&Number(value)>0&&Number(value)<limit;
 return {total,remaining,measured,limit,delta:valid?measured-Number(value):null,
  error:!value?'':!limit?'Set the scale first':!valid?'Enter a target above zero and below the plot area':''}
}
export function fitCut(points,parts,index,scale,value,group,visible){
 const stats=cutReadings(parts,index,scale,value);
 if(!stats||stats.delta===null)throw Error(stats?.error||'Enter a target in decimal.');
 const parent=parts[0].parent;
 if(points.length!==2||parts.length!==2||!parent||parent!==parts[1].parent)
  throw Error('Draw one straight line across a single plot.');
 const [a,b]=points,d=length(a,b);
 if(d<1e-5)throw Error('Choose two distinct points.');
 const side=p=>((p.x-a.x)*(b.y-a.y)-(p.y-a.y)*(b.x-a.x))/d;
 const sign=side(parts[index].at)>0?-1:1;
 const pair=parallelDivision(parent,p=>sign*side(p),Number(value)/factor(scale));
 const fail=()=>{throw Error('A single parallel line cannot make that share here. Try another direction.')};
 if(!pair)fail();
 const divider=pair[0].filter(p=>pair[1].some(q=>length(p,q)<1e-6));
 if(divider.length!==2||length(...divider)<1e-5)fail();
 const along=p=>(p.x-a.x)*(b.x-a.x)+(p.y-a.y)*(b.y-a.y);
 divider.sort((p,q)=>along(p)-along(q));
 const after=previewCut(divider,group,visible);
 if(after.length!==2||after.some(f=>f.parent!==after[0].parent))fail();
 const coverage=audit(after.map(f=>f.points),parent,true,true);
 if(coverage.invalid||coverage.excess+coverage.gap+coverage.beyond>epsilon(stats.total))fail();
 const chosen=after.findIndex(f=>sign*side(f.at)<sign*side(divider[0]));
 if(chosen<0||Math.abs(decimal(after[chosen].pixels,scale)-Number(value))>1e-6)fail();
 return {points:divider.map(({x,y})=>({x,y})),chosen}
}

export function surveyArea(state){
 if(state.batwara&&state.pieces?.length)return state.pieces.map((p,i)=>({name:p.label||'Part '+(i+1),pixels:p.area}));
 const plot=state.open?state.plots.find(p=>p.id===state.open):state.activePlot;
 if(!plot||plot.points.length<3)return [];
 if(!validLoop(plot.points))return [{name:'Check boundary',pixels:null}];
 return [{name:state.open?'If closed':plot.name||'Plot',pixels:plot.region?.pixelArea??area(plot.points)}]
}

// This row lives outside the horizontally scrolling PDF tools.
export function makeMeter(root,live,choose,fit){
 const readout=root.querySelector('[data-id="readout"]');
 const items=readout.querySelector('div'),setup=readout.querySelector('button');
 setup.onclick=()=>live().openScale();
 const tools=root.querySelector('[data-id="cutSummary"]'),value=tools.querySelector('input');
 const result=tools.querySelector('output'),remaining=tools.querySelector('span'),apply=tools.querySelector('button');
 const review=document.createElement('button');
 review.type='button';review.className='bm-review-small';review.hidden=true;
 tools.prepend(review);
 let state,prev='';
 function update(){
  if(!state)return;
  const {parts,selected,scale}=state;
  const info=cutReadings(parts,selected,scale,value.value);
  if(!info){tools.hidden=true;return}
  remaining.textContent='Remaining '+measurement(info.remaining,scale)+' · Total '+measurement(info.total,scale);
  value.hidden=!(scale>0);
  apply.hidden=!state.canFit||!value.value||!(scale>0);
  apply.disabled=info.delta===null;
  const delta=info.delta;
  result.textContent=info.error||(delta===null?'':Math.abs(delta)<.000005?'On target':(delta>0?'Over ':'Short ')+format.format(Math.abs(delta))+' decimal');
  result.style.color=info.error||Math.abs(delta)>=.000005?'#91430b':'#056451'
 }
 value.oninput=update;
 apply.onclick=()=>{try{fit(value.value)}catch(e){result.style.color='#a32715';result.textContent=e.message}};

 return (pieces=[],current=-1,detail='',cut=null)=>{
  const {scale,excelEstimate}=live();
  if(cut&&state?.key!==cut.key)value.value='';
  state=cut?{...cut,scale}:null;
  tools.hidden=!state;
  const flags=cut?.flags||[];
  review.hidden=!flags.length;
  if(flags.length){
   const label='Review '+flags.length+' small '+(flags.length===1?'part':'parts');
   if(review.textContent!==label)review.textContent=label;
   review.onclick=cut.review
  }else review.onclick=null;
  update();
  const captions=pieces.map(({name,pixels},i)=>(flags.includes(i)?'⚠ ':'')+name+(pixels?' · '+measurement(pixels,scale):''));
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

// Check the local face once per tap. An open edge or a duplicate divider
// must not be reported as a new parcel with a reliable Rakba.
export function trimReading(line,preview,visible,vp,scale){
 const {paths,cut,joints,edits,hit}=preview;
 const b=bounds(cut.points),region=margin(b,Math.max(1,b.width,b.height)*4);
 const updated=new Map(edits.map(e=>[e.line,e.path]));
 const local=paths.map(path=>({...path,type:'line'}));
 const on=(p,o)=>edges(o).some(([a,b])=>length(p,projectPoint(p,a,b))<1e-5);
 let count=0;
 for(const o of visible){
  if(o===line||o.type!=='line'||o.group!==line.group||o.filled||o.removed)continue;
  const path=updated.get(o)||o;
  if(!near(region,bounds(path.points)))continue;
  if(on(hit,path))return 'Another line remains here.';
  count+=path.points.length;
  if(count>12000)return 'Check nearby boundaries.';
  local.push(updated.has(o)?{...path,type:'line'}:o)
 }
 if(joints.length<2)return 'End trimmed to the junction.';
 const faces=outlines(local,vp.width,vp.height,true);
 const closed=faces.filter(f=>inside(f.points,hit)&&joints.every(p=>on(p,{points:f.points,closed:true})));
 if(closed.length!==1)return 'Check for an open boundary.';
 const face=closed[0];
 if(faces.some(f=>f!==face&&f.points.every(p=>inside(face.points,p))))return 'Check inner boundaries.';
 return 'Closed · '+measurement(face.size,scale)
}

// Desktop-only view of the editor's existing preview. Never store a second
// geometry model or recalculate the neighbourhood during a pointer move.
export function plotInspector(panel,signal,refresh,enabled){
 const desktop=matchMedia('(min-width:901px) and (min-height:521px) and (pointer:fine)');
 let root,content,previous;
 function mount(){
  root?.remove();root=content=previous=null;
  if(!enabled||!desktop.matches||!panel)return;
  root=document.createElement('section');
  root.className='bm-inspector';
  root.innerHTML='<div role="group" aria-label="PDF panel"><button type="button" aria-pressed="true">Plot Inspector</button><button type="button" aria-pressed="false">Worked Plots</button></div><div class="bm-inspect-body"></div>';
  content=root.lastElementChild;
  const buttons=[...root.querySelectorAll('button')];
  buttons.forEach((button,i)=>button.onclick=()=>{
   root.classList.toggle('register',i===1);
   buttons.forEach(b=>b.setAttribute('aria-pressed',String(b===button)));
   if(!i)refresh()
  });
  panel.prepend(root)
 }
 mount();
 desktop.addEventListener('change',()=>{mount();refresh()},{signal});
 signal.addEventListener('abort',()=>root?.remove(),{once:true});
 return {
  setMode(value){if(enabled!==value){enabled=value;mount()}},
  get active(){return !!root&&!root.classList.contains('register')},
  show(title,layer,hero,rows,changes,note){
   const key=JSON.stringify([title,layer,hero,rows,changes,note]);
   if(key===previous)return;
   previous=key;
   const fragment=document.createDocumentFragment();
   const add=(parent,tag,text)=>{const el=document.createElement(tag);el.textContent=text;parent.append(el);return el};
   add(fragment,'small',layer);
   add(fragment,'h2',title);
   if(hero){
    const block=add(fragment,'section','');
    add(block,'span',hero[0]);add(block,'strong',hero[1])
   }
   function table(items){
    const list=add(fragment,'dl','');
    for(const [label,value] of items){
     add(list,'dt',label);
     const dd=add(list,'dd',value);
     if(/^[+−]/.test(value))dd.className=value.startsWith('+')?'gain':'loss'
    }
   }
   table(rows);
   if(changes?.items.length){
    add(fragment,'h3','Affected plots · '+changes.unit);
    table(changes.items.map(([name,,after,delta])=>[name,after+' ('+delta+')']))
   }
   if(note)add(fragment,'p',note);
   content.replaceChildren(fragment)
  }
 }
}
