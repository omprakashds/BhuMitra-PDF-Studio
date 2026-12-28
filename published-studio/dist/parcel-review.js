import {desktopGuidance} from './desktop-guidance.js';
import {nodeId} from './pdf-objects.js';
import {indexLayer,numbers,inspect,planBatch} from './parcel-align.js';
import {bounds} from './print-boundary.js';

export function reviewPlots({query,objects,refs,names,bm,vp,group,scale,focus,apply,changes,search,allowed}){
 const groups=[...new Set(refs.blue.map(l=>l.o.group))];
 const d=document.createElement('dialog');
 d.className='studio-dialog parcel-review';
 d.innerHTML='<h2>Align blue to red</h2><p></p><form><input aria-label="Red plot numbers" placeholder="579, 580, 581"><button>Review</button></form><select aria-label="Blue layer"></select><div class="pr-grid"><div><label><input type="checkbox"> Select all matches</label><section></section></div><div><svg viewBox="0 0 300 216" role="img" aria-label="Boundary comparison"></svg><div class="pr-key"><b>Red target</b> · <b>Blue now</b></div><div class="pr-detail"></div></div></div><output role="status"></output><button type="button" class="pr-held" hidden>Next held plot</button><label class="pr-share" hidden><input type="checkbox"> Allow shared edges and corners to move on skipped plots</label><details hidden><summary></summary><div></div></details><small>Only RS boundaries with exactly one detected blue plot label qualify. Only ready plots will align. Unchecked matches stay protected.</small><footer><button>Cancel</button><button>Normal search</button><button>Show on map</button><button class="primary">Align selected</button></footer>';
 desktopGuidance(d,'The side-by-side red/blue map preview needs careful visual comparison. A larger screen helps keep both boundaries visible while reviewing each match.','लाल और नीली सीमा का साथ-साथ नक्शा ध्यान से तुलना माँगता है। बड़ी स्क्रीन पर दोनों सीमाएँ दिखाते हुए हर मिलान जाँचना आसान है।');
 const [input,all,share]=d.querySelectorAll('input'),sel=d.querySelector('select'),list=d.querySelector('section'),svg=d.querySelector('svg'),detail=d.querySelector('.pr-detail'),msg=d.querySelector('output');
 const [cancel,normal,show,ok]=d.querySelectorAll('footer button');
 normal.hidden=!search;normal.onclick=()=>{d.close();search()};
 input.value=query;d.querySelector('p').textContent=(names.get(group)||'Page content')+' · Separate red plot numbers with commas or spaces.';
 for(const id of groups)sel.add(new Option('Blue · '+(names.get(id)||id),id));
 sel.hidden=groups.length<2;
 let red,blue,rows=[],current;
 const held=d.querySelector('.pr-held');
 held.onclick=()=>{
  const queue=rows.filter(r=>plan?.issues.has(r));
  if(!queue.length)return;
  const r=queue[(queue.indexOf(current)+1)%queue.length];
  preview(r);r.button.scrollIntoView({block:'nearest'})
 };
 const neighbours=d.querySelector('details'),option=share.parentElement;
 let timer,plan;
 function sync(){
  clearTimeout(timer);plan=null;
  const selected=rows.filter(r=>r.checked),n=selected.length,total=rows.filter(r=>r.moves).length;
  ok.disabled=true;ok.textContent='Align ready (0)';all.disabled=!total;all.checked=n>0&&n===total;all.indeterminate=n>0&&n<total;
  held.hidden=option.hidden=neighbours.hidden=true;
  for(const r of rows){
   r.box.indeterminate=false;r.button.dataset.held='false';
   r.button.textContent=r.id+' · '+(r.moves?'Match':r.status)
  }
  msg.textContent=total+' matches · '+(rows.length-total)+' skipped';
  if(!n){share.checked=false;return}
  msg.textContent='Checking shared boundaries for '+n+' plots…';
  timer=setTimeout(()=>{
   if(!d.open)return;
   try{
    plan=planBatch(rows,selected,blue,changes,vp,allowed,share.checked);
    const {ready,issues,blocked,neighbours:affected}=plan;
    for(const r of selected){
     r.box.indeterminate=issues.has(r);
     r.button.dataset.held=String(issues.has(r));
     r.button.textContent=r.id+' · '+(issues.has(r)?'Held · '+issues.get(r):'Ready')
    }
    held.hidden=!issues.size;
    const ids=share.checked?affected:blocked;
    option.hidden=!ids.length&&!share.checked;
    neighbours.hidden=!ids.length;
    neighbours.querySelector('summary').textContent=ids.length+' skipped neighbours '+(share.checked?'may move':'blocking alignment');
    neighbours.querySelector('div').textContent=ids.join(', ');
    msg.textContent=ready.length+' ready · '+issues.size+' held · '+(rows.length-total)+' skipped';
    ok.textContent='Align ready ('+ready.length+')';ok.disabled=!ready.length;
    preview(current)
   }catch(err){msg.textContent=err.message}
  },80)
 }
 share.onchange=sync;
 function preview(row){
  current=row;show.disabled=!row?.label;svg.replaceChildren();detail.textContent='';
  for(const r of rows)r.button.setAttribute('aria-pressed',String(r===row));
  if(!row)return;
  const planned=plan?.ready.find(r=>(r.original||r)===row);
  detail.textContent=row.id+' · '+(plan?.issues.get(row)||(row.moves&&!planned?'Match':row.status));
  row=planned||row;
  if(!row.red)return;
  if(row.blueLabels?.length===1)detail.textContent+=' · Blue plot '+row.blueLabels[0].value;
  if(row.moves)detail.textContent+=' · Max move '+(scale>0?(row.shift*scale).toFixed(2)+' m':row.shift.toFixed(2)+' px')+' · Area '+(row.delta>=0?'+':'')+(scale>0?(row.delta*scale*scale).toFixed(2)+' m²':row.delta.toFixed(1)+' px²')+' ('+(row.areaChange>0?'+':'')+row.areaChange.toFixed(1)+'%)';
  const box=bounds([...row.red,...(row.blue||[])]),z=Math.min(252/box.width,178/box.height);
  function line(ps,color,dash,closed){
   const path=document.createElementNS(svg.namespaceURI,'path');
   path.setAttribute('d',ps.map((p,i)=>(i?'L':'M')+(150+(p.x-box.x-box.width/2)*z)+' '+(108+(p.y-box.y-box.height/2)*z)).join(' ')+(closed?'Z':''));
   path.setAttribute('fill','none');path.setAttribute('stroke',color);path.setAttribute('stroke-width','2');
   if(dash)path.setAttribute('stroke-dasharray','5 3');
   svg.append(path)
  }
  for(const ps of row.context||[])line(ps,'#88aaf2',false,false);
  line(row.red,'#c32936',false,true);
  if(row.blue)line(row.blue,'#154abc',true,true);
  if(row.adjusted?.length){
   detail.textContent+=' · Green shows the adjusted adjoining line';
   for(const {a,to,c} of row.adjusted)line([a,to,c].map(p=>row.moves.get(nodeId(p))||p),'#008469',false,false)
  }
  for(const p of row.blueLabels||[]){
   const tag=document.createElementNS(svg.namespaceURI,'text');
   tag.setAttribute('x',150+(p.x-box.x-box.width/2)*z);
   tag.setAttribute('y',108+(p.y-box.y-box.height/2)*z);
   tag.setAttribute('text-anchor','middle');tag.setAttribute('dominant-baseline','middle');
   tag.setAttribute('fill','#154abc');tag.setAttribute('stroke','white');tag.setAttribute('stroke-width','3');
   tag.setAttribute('paint-order','stroke');tag.textContent=p.value;svg.append(tag)
  }
 }
 function run(){
  share.checked=false;const ids=numbers(input.value);rows=[];list.replaceChildren();preview(null);sync();
  if(!ids.length){msg.textContent='Enter red plot numbers.';return}
  try{
   red??=indexLayer(objects,refs,names,bm,vp,group,'red');
   if(groups.length&&blue?.group!==sel.value)blue=indexLayer(objects,refs,names,bm,vp,sel.value,'blue');
   rows=ids.map(id=>inspect(id,red,blue));
   for(const r of rows){
    const item=document.createElement('div'),box=r.box=document.createElement('input'),btn=r.button=document.createElement('button');
    box.type='checkbox';box.disabled=!r.moves;box.setAttribute('aria-label','Select plot '+r.id);
    btn.textContent=r.id+' · '+r.status;btn.onclick=()=>preview(r);
    box.onchange=()=>{share.checked=false;r.checked=box.checked;sync();preview(r)};
    item.append(box,btn);list.append(item)
   }
   d.querySelector('p').textContent=(names.get(group)||'Page content')+' · '+red.labels.length+' red labels · '+(blue?.labels.length||0)+' blue labels read. Separate numbers with commas or spaces.';
   preview(rows.find(r=>r.moves)||rows.find(r=>r.label)||rows[0]);sync()
  }catch(err){msg.textContent=err.message}
 }
 all.onchange=()=>{share.checked=false;for(const r of rows)if(r.moves)r.checked=r.box.checked=all.checked;sync()};
 d.querySelector('form').onsubmit=e=>{e.preventDefault();run()};sel.onchange=run;
 input.oninput=()=>{normal.hidden=!search||input.value!==query;rows=[];list.replaceChildren();preview(null);sync();msg.textContent='Choose Review to refresh the matches.'};
 cancel.onclick=()=>d.close();show.onclick=()=>{if(current?.label){d.close();focus(current)}};
 ok.onclick=()=>{
  try{
   if(!plan?.ready.length)return;
   apply(plan.next,plan.ready);d.close()
  }catch(err){msg.textContent=err.message}
 };
 d.onkeydown=e=>e.stopPropagation();d.onclose=()=>{clearTimeout(timer);d.remove()};document.body.append(d);d.showModal();
 msg.textContent='Checking red and blue boundaries…';ok.disabled=show.disabled=all.disabled=true;
 requestAnimationFrame(()=>{if(d.open)run()})
}
