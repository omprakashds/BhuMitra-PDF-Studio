import {protectedPath} from './plot-studio.js';
import {edges,length,projectPoint} from './pdf-objects.js';
import {localLines} from './shared-side.js';
import {intersection} from './linework.js';
import {canShift} from './gis.js';
import {outlines} from './mauja.js';
import {newStroke} from './drawn-line.js';
import {layerPen} from './line-style.js';

const eps=1e-5;
const near=(p,a,b)=>length(p,projectPoint(p,a,b))<eps;
const dot=(a,b)=>a.x*b.x+a.y*b.y;
const unit=(a,b)=>({x:(b.x-a.x)/length(a,b),y:(b.y-a.y)/length(a,b)});
const ray=(p,u,d)=>({x:p.x+d*u.x,y:p.y+d*u.y});
const intervals=points=>edges({points,closed:false});
const meets=(a,b,c,d)=>intersection(a,b,c,d)||near(a,c,d)||near(b,c,d)||near(c,a,b)||near(d,a,b);
function movable(o){
 return !o.filled&&!o.bends?.length&&!o.draw?.independent&&!o.rakba&&(!o.source||o.linked)
}
export function scanGaps({objects,refs,group,bm,page,vp},mm){
 if(!Number.isFinite(mm)||mm<.01||mm>2)throw Error('Choose a gap from 0.01 to 2 mm on paper.');
 if(bm.styles?.[group]?.lock)throw Error('Unlock the blue layer to repair it.');
 const factor=72/25.4*bm.scale*(page.userUnit||1),radius=mm*factor;
 const lines=objects.filter(o=>o.group===group&&o.type==='line'&&!o.removed&&refs.types.get(o)==='blue');
 if(!lines.length)throw Error('Select a visible blue SS layer in the PDF editor first.');
 const spans=[],ends=[];
 for(const o of lines){
  edges(o).forEach(([a,b],i)=>{
   const size=length(a,b);
   if(size<eps)return;
   const edge={a,b,o,size,ends:[]};spans.push(edge);
   if(o.closed||!movable(o))return;
   function end(p,q){
    const item={edge,p,dir:unit(q,p),max:Math.min(radius,size*.2),id:ends.length};
    ends.push(item);edge.ends.push(item)
   }
   if(i===0)end(a,b);
   if(i===o.points.length-2)end(b,a)
  })
 }
 const found=[],counts=new Map();
 for(const tip of ends){
  tip.nearby=localLines(spans,tip.p,radius+eps);
  tip.free=!tip.nearby.some(s=>s!==tip.edge&&near(tip.p,s.a,s.b))
 }
 for(const tip of ends){
  if(!tip.free)continue;
  const {p,dir,max,edge,nearby}=tip;
  function propose(kind,points,target,other){
   const parts=intervals(points);
   if(points.some(v=>!Number.isFinite(v.x+v.y)||v.x<0||v.y<0||v.x>vp.width||v.y>vp.height))return;
   if(parts.some(([a,b])=>nearby.some(s=>s!==edge&&s!==target&&meets(a,b,s.a,s.b))))return;
   if(!canShift(bm,[],points,false))return;
   const tips=other?[tip,other]:[tip];
   for(const t of tips)counts.set(t,(counts.get(t)||0)+1);
   const distance=parts.reduce((n,[a,b])=>n+length(a,b),0);
   found.push({kind,points,tips,distance,mm:distance/factor,source:edge.o})
  }
  for(const s of nearby){
   if(s===edge||!movable(s.o)||length(p,projectPoint(p,s.a,s.b))>max+eps)continue;
   for(const other of s.ends){
    if(!other.free||other.id<=tip.id)continue;
    const q=other.p,d=length(p,q);
    if(d<=eps||d>Math.min(max,other.max)+eps)continue;
    if(dot(dir,unit(p,q))>.985&&dot(other.dir,unit(q,p))>.985){
     propose('Straight gap',[p,q],s,other);
    }else if(Math.abs(dot(dir,other.dir))<.94){
     const v=intersection(p,ray(p,dir,max),q,ray(q,other.dir,other.max));
     if(v&&length(p,v)>eps&&length(q,v)>eps&&length(p,v)+length(q,v)<=radius+eps)
      propose('Open corner',[p,{x:v.x,y:v.y},q],s,other)
    }
   }
   if(s.o===edge.o||Math.abs(dot(dir,unit(s.a,s.b)))>.86)continue;
   const hit=intersection(p,ray(p,dir,max),s.a,s.b);
   if(!hit)continue;
   const q=projectPoint(hit,s.a,s.b);
   if(length(p,q)>eps&&Math.min(length(q,s.a),length(q,s.b))>max)propose('T junction',[p,q],s)
  }
 }
 // Ambiguous targets and crossing proposals are never selected for repair.
 const segments=found.flatMap(r=>intervals(r.points).map(([a,b])=>({a,b,r})));
 for(const item of found){
  item.conflict=protectedPath(bm,group,item.points)||item.tips.some(t=>counts.get(t)>1)||intervals(item.points).some(([a,b])=>
   localLines(segments,a,radius+eps).some(s=>s.r!==item&&meets(a,b,s.a,s.b)))
 }
 const candidates=found.filter(x=>!x.conflict).sort((a,b)=>a.distance-b.distance);
 return {candidates,held:found.length-candidates.length,spans,lines:lines.filter(o=>!o.filled),factor}
}
export function reconstruct(scan,vp,chosen){
 const extras=chosen.map(r=>({points:r.points,type:'line',closed:false}));
 return outlines([...scan.lines,...extras],vp.width,vp.height,true)
}
export function repairChanges({bm,group,changes,names},chosen){
 if(!chosen.length||bm.styles?.[group]?.lock)throw Error('Choose repairs on an unlocked layer.');
 const copies=[...(changes.copies||[])];
 for(const r of chosen){
  if(r.source.group!==group||protectedPath(bm,group,r.points)||r.conflict||!canShift(bm,[],r.points,false))throw Error('Recheck the proposed connections and locks.');
  const pen=layerPen(bm,group,names.get(group),[],r.source);
  copies.push(newStroke({},r.points,false,group,pen.ink,pen.width).copies[0])
 }
 return {...changes,copies}
}

export function repairDialog(config){
 const {refs,names,bm,vp,scale,apply,focus}=config;
 const groups=[...new Set(refs.blue.map(s=>s.o.group))];
 if(!groups.length)throw Error('Show a blue vector layer in Layers to repair gaps.');
 const dialog=document.createElement('dialog');
 dialog.className='studio-dialog xm gap-review';
 dialog.innerHTML=`<header><div><small>LINE TOOLS</small><h2>Repair gaps</h2></div><button data-r="close">Cancel</button></header>
 <p>Join loose blue ends with editable vector lines. Check each connection for roads or intentional openings before applying.</p>
 <div class="xm-line"><label>Blue layer <select data-r="layer"></select></label><label>Maximum gap on paper (mm) <input data-r="mm" type="number" min="0.01" max="2" step="0.01" value="0.25"></label><button data-r="scan">Scan layer</button></div>
 <output role="status" data-r="status"></output>
 <section data-r="panel" hidden><div><div class="xm-line"><label><input type="checkbox" data-r="all"> Select all</label><select data-r="kind" aria-label="Repair type"><option value="">All types</option><option>Straight gap</option><option>Open corner</option><option>T junction</option></select></div>
 <div data-r="list"></div></div><div><canvas width="940" height="560" aria-label="Close-up of the proposed connection"></canvas>
 <div class="xm-line"><strong data-r="detail"></strong><button data-r="show">Show on map</button></div>
 <p>Blue shows existing lines. Green shows the proposed connection. The circles mark its ends.</p></div></section>
 <footer><span data-r="count"></span><button class="primary" data-r="apply" disabled>Apply selected</button></footer>`;
 const $=k=>dialog.querySelector('[data-r="'+k+'"]');
 for(const id of groups)$('layer').add(new Option((names.get(id)||id)+(bm.styles?.[id]?.lock?' · locked':''),id));
 if(groups.includes(config.group))$('layer').value=config.group;
 const draft=config.draft;
 if(draft)$('mm').value=draft.mm;
 let scan,active,base,timer,selected=new Set(),shown=[];
 const ctx=dialog.querySelector('canvas').getContext('2d');
 const size=r=>r.mm.toFixed(3)+' mm'+(scale>0?' · '+(r.distance*scale).toFixed(3)+' m':'');
 function preview(item){
  active=item;
  $('detail').textContent=item.kind+' · '+size(item);
  const [a,b]=[item.points[0],item.points.at(-1)],p={x:(a.x+b.x)/2,y:(a.y+b.y)/2};
  const r=item.distance*3.5,z=440/r;
  ctx.clearRect(0,0,940,560);
  const x=v=>470+(v.x-p.x)*z,y=v=>280+(v.y-p.y)*z;
  function line(ps,color,w){
   ctx.beginPath();ps.forEach((v,i)=>i?ctx.lineTo(x(v),y(v)):ctx.moveTo(x(v),y(v)));
   ctx.strokeStyle=color;ctx.lineWidth=w;ctx.stroke()
  }
  for(const e of localLines(scan.spans,p,r*1.2))line([e.a,e.b],'#2159b5',6);
  line(item.points,'#008163',8);
  for(const v of [a,b]){
   ctx.beginPath();ctx.arc(x(v),y(v),10,0,Math.PI*2);ctx.fillStyle='white';ctx.fill();ctx.lineWidth=4;ctx.stroke()
  }
 }
 function update(){
  clearTimeout(timer);
  const n=shown.filter(r=>selected.has(r)).length;
  $('all').checked=!!n&&n===shown.length;$('all').indeterminate=n>0&&n<shown.length;
  $('apply').disabled=true;
  $('apply').textContent='Apply selected ('+selected.size+')';
  $('count').textContent=selected.size?'Checking selected connections…':base+' closed outlines before repair';
  if(selected.size)timer=setTimeout(()=>{
   try{
    const after=reconstruct(scan,vp,[...selected]).length;
    $('count').textContent='Closed outlines · '+base+' → '+after;
    $('apply').disabled=false
   }catch(e){$('count').textContent=e.message}
  },180)
 }
 function render(){
  shown=scan.candidates.filter(r=>!$('kind').value||r.kind===$('kind').value);
  $('list').replaceChildren();
  for(const r of shown){
   const row=document.createElement('div'),box=document.createElement('input'),button=document.createElement('button');
   box.type='checkbox';box.checked=selected.has(r);box.setAttribute('aria-label','Select repair '+r.id);
   button.textContent=r.id+' · '+r.kind+' · '+size(r);
   button.onclick=()=>{
    $('list').querySelector('[aria-pressed=true]')?.setAttribute('aria-pressed','false');
    button.setAttribute('aria-pressed','true');preview(r)
   };
   box.onchange=()=>{if(box.checked)selected.add(r);else selected.delete(r);button.click();update()};
   row.append(box,button);$('list').append(row)
  }
  $('list').querySelector('button')?.click();
  if(!shown.length){$('list').textContent='No matches for this type.';ctx.clearRect(0,0,940,560);$('detail').textContent='';active=null}
  $('show').disabled=!active;$('all').disabled=!shown.length;update()
 }
 function clear(){
  selected.clear();clearTimeout(timer);scan=active=null;
  $('panel').hidden=true;$('apply').disabled=true;$('apply').textContent='Apply selected';$('count').textContent='';
  $('status').textContent='Scan the layer to update suggestions.'
 }
 function run(){
  clear();
  try{
   config.group=$('layer').value;
   scan=scanGaps(config,$('mm').valueAsNumber);
   const n=scan.candidates.length;
   $('status').textContent=n+' proposed · '+scan.held+' ambiguous or crossing options skipped.'+(n?'':' No suitable loose ends within this distance.');
   if(!n)return;
   base=reconstruct(scan,vp,[]).length;
   scan.candidates.forEach((r,i)=>r.id=i+1);
   $('kind').value='';$('panel').hidden=false;render()
  }catch(e){$('status').textContent=e.message}
 }
 $('all').onchange=()=>{for(const r of shown)if($('all').checked)selected.add(r);else selected.delete(r);render()};
 $('kind').onchange=render;$('layer').onchange=run;$('mm').oninput=clear;$('scan').onclick=run;
 $('show').onclick=()=>{
  if(!active)return;
  const p=active.points[0],d=Math.max(active.distance*10,8);
  const state={group:config.group,mm:$('mm').value,ids:[...selected].map(r=>r.id),kind:$('kind').value,active:active.id,scroll:$('list').scrollTop};
  dialog.close();focus([{x:p.x-d,y:p.y-d},{x:p.x+d,y:p.y+d}],state)
 };
 $('close').onclick=()=>dialog.close();
 $('apply').onclick=()=>{
  try{
   const next=repairChanges(config,[...selected]);
   if(apply(next,selected.size,config.group))dialog.close()
  }catch(e){$('status').textContent=e.message}
 };
 dialog.onkeydown=e=>e.stopPropagation();
 dialog.onclose=()=>{clearTimeout(timer);dialog.remove()};
 document.body.append(dialog);dialog.showModal();run();
 if(draft&&scan?.candidates.length&&!$('panel').hidden){
  const ids=new Set(draft.ids);
  selected=new Set(scan.candidates.filter(r=>ids.has(r.id)));
  $('kind').value=draft.kind;render();
  const i=shown.findIndex(r=>r.id===draft.active);
  if(i>=0)$('list').children[i].querySelector('button').click();
  $('list').scrollTop=draft.scroll
 }
}
