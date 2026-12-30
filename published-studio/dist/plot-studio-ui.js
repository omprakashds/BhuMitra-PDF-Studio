import {segments} from './align.js';
import {drawnObjects} from './drawn-line.js';
import {labelObject} from './map-labels.js';
import {desktopGuidance} from './desktop-guidance.js';
import {state,source,retain,retentionList,mergeRing,mergeRS,plan,applyPlan,workedPlan,retainWorked} from './plot-studio.js';
import {numbers,indexLayer} from './parcel-align.js';
import {area} from './pdf-objects.js';
import {inside} from './pdf-offset.js';
import {bounds} from './print-boundary.js';
import {labelPoint} from './rakba-geometry.js';
import {factor,records,loadTable} from './rakba-import.js';
import {database} from './rakba-save.js';
import {journal} from './rakba-session.js';
const el=(tag,text)=>{const n=document.createElement(tag);n.textContent=text;return n};
function picture(ring,lines,labels,after,trim=[],parents=[],neighbours=[],junctions=[],connections=[],openEnds=[]){
 const b=bounds([...ring,...neighbours.flatMap(n=>n.points),...openEnds,...connections.flat()]),pad=Math.max(b.width,b.height)*.15;
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
 svg.setAttribute('viewBox',[b.x-pad,b.y-pad,b.width+2*pad,b.height+2*pad].join(' '));
 function add(tag,attrs){
  const n=document.createElementNS(svg.namespaceURI,tag);
  for(const [k,v] of Object.entries(attrs))n.setAttribute(k,v);
  svg.append(n);return n
 }
 const path=(ps,color,w,closed=false)=>add(closed?'polygon':'polyline',{points:ps.map(p=>p.x+','+p.y).join(' '),stroke:color,'stroke-width':w,'vector-effect':'non-scaling-stroke',fill:closed&&after?'#00997d18':'none'});
 for(const ps of lines)path(ps,'#265abc',1.7);
 if(trim.length){
  const id='trim'+crypto.randomUUID();
  const clip=add('clipPath',{id});clip.append(path(ring,'none',0,true));
  for(const ps of trim)path(ps,'#d55a12',3).setAttribute('clip-path','url(#'+id+')')
 }
 for(const parent of parents){
  path(parent.points,'#c63740',1.6,true).setAttribute('stroke-dasharray','5 3');
  const q=labelPoint(parent.points);
  add('text',{x:q.x,y:q.y-pad*.33,'text-anchor':'middle','font-size':pad*.26,fill:'#ae233b',stroke:'white','stroke-width':pad*.06,'paint-order':'stroke'}).textContent='RS '+parent.id
 }
 if(after)for(const n of neighbours){
  const shape=path(n.points,n.repaired?'#b56500':'#00806e',1.8,true);
  shape.setAttribute('fill',n.repaired?'#f59e0b22':'#00806e10')
 }
 path(ring,after?'#00806e':'#313064',2.6,true).setAttribute('stroke-dasharray',after?'none':'5 4');
 for(const p of junctions)add('circle',{cx:p.x,cy:p.y,r:pad*.105,fill:'#005c50',stroke:'white','stroke-width':pad*.035});
 for(const [p] of connections)add('circle',{cx:p.x,cy:p.y,r:pad*.16,fill:'#f7a614',stroke:'#924400','stroke-width':pad*.04});
 for(const p of openEnds)add('circle',{cx:p.x,cy:p.y,r:pad*.21,fill:'#fff3ef',stroke:'#c63222','stroke-width':pad*.095});
 for(const l of labels)add('text',{x:l.x,y:l.y,'text-anchor':'middle','dominant-baseline':'middle','font-size':pad*.32,fill:'#17254c',stroke:'white','stroke-width':pad*.06,'paint-order':'stroke'}).textContent=l.value;
 return svg
}
export async function studio(opts){
 const {objects,refs,names,bm,vp,changes,ring,excel}=opts,land=state(changes);
 opts={...opts,operator:true,factor:factor(opts.scale)};
 const d=el('dialog','');d.className='landStudio';
 d.innerHTML=`<style>
 .landStudio{box-sizing:border-box;width:min(910px,96vw);max-height:92dvh;overflow:auto;border:1px solid #d6dbe6;border-radius:18px;background:white;padding:20px;color:#22254a;font:15px/1.45 system-ui;margin:auto;box-shadow:0 20px 70px #16173633}
 .landStudio::backdrop{background:#11173477}.landStudio h2{font-size:22px;margin:0 auto 0 0}.landStudio p{margin:8px 0}.landStudio .lsrow{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin:8px 0}.landStudio :is(button,input,select){padding:9px 11px;border:1px solid #cbd2e1;background:white;border-radius:8px;font:inherit;color:inherit;max-width:100%}.landStudio button{cursor:pointer;font-weight:600}.landStudio button:disabled{opacity:.48;cursor:default}.landStudio button:hover{border-color:#008372}.landStudio button.main{background:#007d6b;color:white}.landStudio button.lspill{padding:6px 12px;border-radius:999px;font-size:13.5px;background:#f4f6fb;border-color:#cbd2e1;color:#22254a}.landStudio button.lspill.active{background:#e6f6f2;border-color:#007d6b;color:#005f52}.landStudio .lssum{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin:6px 0 8px}.landStudio .lssum-lbl{font-size:12.5px;color:#5a627a}.landStudio .lslist{display:flex;flex-direction:column;gap:6px;margin-top:8px;max-height:240px;overflow:auto}.landStudio .lsitem{display:flex;gap:8px;flex-wrap:wrap;align-items:center;justify-content:space-between;background:white;border:1px solid #dde3ee;border-radius:8px;padding:7px 10px}.landStudio .lsitem-meta{font-size:12.5px;color:#5a627a}.landStudio .lsitem-acts{display:flex;gap:6px;flex-wrap:wrap}.landStudio .lsitem-acts button{padding:5px 9px;font-size:13px}.landStudio input{flex:1;min-width:120px}.landStudio summary{cursor:pointer;font-weight:600}.landStudio .lsgrid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(230px,100%),1fr));gap:10px;text-align:center}.landStudio svg{display:block;width:100%;height:220px;background:#f7f9fc;border-radius:10px}.landStudio article,.landStudio details{padding:10px;background:#f1f4fa;border-radius:10px;margin:10px 0}.landStudio output{color:#a33216;white-space:pre-line}.landStudio footer{position:sticky;bottom:-20px;padding:10px 0;background:white;display:flex;justify-content:flex-end;gap:8px}.landStudio table{width:100%;text-align:left;font-size:14px}.landStudio td{padding:4px;border-bottom:1px solid #dde3ee}.landStudio pre{overflow:auto;max-height:230px;font-size:12px}
 </style><div class="lsrow"><h2>Plot Studio</h2><button id="close">Close</button></div>
 <p>Retain government RS and SS plots that must stay unchanged. Choose one survey and separate numbers with commas, or upload a mixed list.</p>
 <details id="layers"><summary>Source layers</summary><div class="lsrow">Red RS <select id="RS"></select> Blue SS <select id="SS"></select></div></details>
 <div class="lsrow"><select aria-label="Survey" id="kind"><option>RS</option><option>SS</option></select><input id="ids" aria-label="Plot numbers" placeholder="Plot numbers, e.g. 5, 6, 7"><button class="main" id="hold">Retain unchanged</button><button id="mergeRS">Merge RS → 1 SS</button></div>
 <label id="blueOption"><input type="checkbox" id="autoBlue" checked> Apply retained RS boundary to Blue automatically after confirmation</label>
 <div class="lsrow" id="retentionFiles"><input hidden type="file" id="retainFile" accept=".xlsx,.csv"><button id="upload">Upload Excel / CSV</button><button id="template">↓ Excel template</button><small>Survey · Plot Number</small></div>
 <details><summary>More tools</summary><div class="lsrow"><button hidden id="copyRS">Retain RS and copy onto Blue</button><button id="merge">Merge SS plots</button><button id="cover">Use RS outline</button><button id="draw">Draw closed Blue plot</button><button id="proposal">Review Excel outline</button></div></details>
 <div class="lssum" id="statusBar"><span class="lssum-lbl">Saved in this map:</span><button type="button" class="lspill" id="toggleHeld" aria-expanded="false" aria-controls="held"></button><button type="button" class="lspill" id="toggleMerged" aria-expanded="false" aria-controls="merged"></button></div>
 <section id="held" hidden></section><section id="merged" hidden></section><section id="review"></section><output role="alert"></output>
 <footer><button id="cancel">Cancel</button><button id="apply" class="main" disabled>Confirm and apply</button></footer>`;
 if(!opts.worked)desktopGuidance(d,'Selecting many plot numbers and reviewing transfer or merge proposals takes less scrolling on desktop. Mobile is suitable for smaller batches; check the preview before transfer.','कई प्लॉट चुनना और स्थानांतरण या मर्ज प्रस्ताव जाँचना डेस्कटॉप पर कम स्क्रॉल में होता है। मोबाइल छोटे समूह के लिए ठीक है; स्थानांतरण से पहले पूर्वावलोकन देखें।');
 const $=k=>d.querySelector('#'+k),out=d.querySelector('output'),review=$('review');
 document.body.append(d);d.onclose=()=>d.remove();d.showModal();
 const selectionWarnings=[];
 let pending=null,rows=excel?.rows||[],cache=new Map(),readError='';
 let revision=0,retentionTable;
 $('autoBlue').checked=true;
 $('autoBlue').onchange=()=>{
  const table=retentionTable;
  if(table)run(()=>previewRetention(table))()
 };
 const reset=()=>{revision++;retentionTable=null;selectionWarnings.length=0;$('apply').textContent='Confirm and apply';review.replaceChildren();pending=null;$('apply').disabled=true;out.textContent=''};
 const run=fn=>()=>{reset();try{fn()}catch(e){out.textContent=e.message}};
 $('close').onclick=$('cancel').onclick=()=>d.close();
 for(const k of ['RS','SS']){
  const list=[...new Set(refs[k==='RS'?'red':'blue'].map(e=>e.o.group))];
  for(const g of list)$(k).add(new Option(names.get(g)||g,g));
  const g=k==='SS'?opts.blueGroup:opts.redGroup;if(list.includes(g))$(k).value=g;
  $(k).onchange=reset
 }
 $('ids').oninput=reset;$('kind').onchange=reset;
 const get=k=>{
  const group=$(k).value;
  if(excel&&group!==(k==='SS'?opts.blueGroup:opts.redGroup))throw Error('Change layers in Excel Mapping and recalculate first.');
  if(!group)throw Error('Show the '+k+' vector layer in the editor first.');
  if(!cache.has(k+group))cache.set(k+group,indexLayer(objects,refs,names,bm,vp,group,k==='SS'?'blue':'red',new Set()));
  return cache.get(k+group)
 };
 const selected=k=>{
  const ids=numbers($('ids').value);
  if(!ids.length)throw Error('Enter one or more '+k+' numbers.');
  return ids.map(id=>({...source(get(k),id,k,selectionWarnings),links:rows.filter(r=>(k==='RS'?r.rs:r.ss)===id)}))
 };
 const arm=fn=>{pending=fn;$('apply').disabled=false};
 function maps(before,after){
  const grid=el('div','');grid.className='lsgrid';
  for(const [title,svg] of [['Before · orange lines replaced',before],['After · Green result on Blue',after]]){
   const card=el('div',title);card.append(svg);grid.append(card)
  }
  review.append(grid)
 }
 function table(items){
  if(!items.length)return;
  const wrap=el('div','');wrap.style.overflow='auto';
  const t=el('table','');const row=(values,k)=>{const tr=el('tr','');values.forEach(v=>tr.append(el(k,v??'—')));t.append(tr)};
  row(['Excel row','RS','SS','Rakba (dec)','Working SS','Action'],'th');
  for(const r of items)row([r.row,r.rs,r.ss||'—',r.target,r.to??'—',r.role],'td');
  wrap.append(t);review.append(wrap)
 }
 // Use the last draft for the next RS, including clipped PDF paths and replacement labels.
 function draftContext(next){
  const originals=objects.filter(o=>!o.source&&!o.added);
  const sources=new Map(originals.map(o=>[o.key,o]));
  const list=originals.filter(o=>o.type==='line'?!next[o.key]?.removed?.[o.index]:next[o.key]?.text!=='');
  for(const c of next.copies||[]){
   if(c.draw)continue;
   const src=sources.get(c.source)||objects.find(o=>o.source===c.source);
   if(!src)throw Error('Reopen the Blue layer to verify the edited paths.');
   const {a,b,c:u,d,e,f}=src.m;
   const points=c.points.map((p,at)=>{
    const {x,y}=next[c.key]?.[at]||p;
    return {x:a*x+u*y+e,y:b*x+d*y+f,at}
   });
   list.push({...src,...c,points,index:0,removed:false,filled:false})
  }
  list.push(...drawnObjects(next),...(next.labels||[]).map(l=>labelObject(l,bm.scale*(opts.page?.userUnit||1))));
  const refs=segments(list,names,bm.styles||{},bm.referenceIds),model={...bm,changes:next};
  return {objects:list,refs,bm:model,blue:indexLayer(list,refs,names,model,vp,$('SS').value,'blue',new Set())}
 }
 function previewRetention(table){
  retentionTable=table;
  const targets=[],auto=$('autoBlue').checked;
  const queue=p=>{
   if(auto&&p.kind==='RS'&&!land.green.some(g=>g.group===$('SS').value&&g.retainedRS?.group===p.group&&g.retainedRS.id===p.id))targets.push(p)
  };
  const {entries,issues}=retentionList(table),added=[],existing=[];
  const indexes=new Map();
  for(const {kind,id} of entries){
   const group=$(kind).value;
   const held=land.held.find(h=>h.kind===kind&&h.group===group&&h.id===id);
   if(held){queue(held);existing.push(kind+' '+id);continue}
   try{
    if(!indexes.has(kind))indexes.set(kind,get(kind));
    const p=source(indexes.get(kind),id,kind);
    p.links=rows.filter(r=>(kind==='RS'?r.rs:r.ss)===id);
    added.push(p);queue(p)
   }catch(e){issues.push(kind+' '+id+' · '+e.message.replace(kind+' '+id+' · ',''))}
  }
  review.append(el('article',added.length+' ready · '+existing.length+' already retained · '+issues.length+' to check.'+(targets.length?' Review the Blue changes below.':' Blue lines, labels and subdivisions stay unchanged.')));
  for(const kind of ['RS','SS']){
   const ids=added.filter(p=>p.kind===kind).map(p=>p.id);
   if(ids.length)review.append(el('p',kind+' ('+ids.length+') · '+ids.join(', ')))
  }
  if(existing.length)review.append(el('p','Already retained · '+existing.join(', ')));
  if(issues.length)review.append(el('article','Skipped · '+issues.join(' • ')));
  if(targets.length){
   const token=revision;
   let next=added.length?retain(changes,added):changes,previous=null,count=0;
   const summary=el('article','');review.append(summary);
   const step=()=>{
    if(token!==revision||!d.open)return;
    const rs=targets[count++];
    summary.textContent='Previewing RS '+rs.id+' · '+count+' / '+targets.length;
    try{
     if(previous!==next){
      previous=next;
      draft=count===1?{blue:get('SS')} :draftContext(next)
     }
     if(!draft)throw Error('Check the Blue layer.');
     next=proposal(rs.points,rs,next,true,null,[],draft)
    }catch(e){
     previous=null;
     review.append(el('article','RS '+rs.id+' · Retain only. Blue change skipped · '+e.message))
    }
    if(count<targets.length){setTimeout(step,0);return}
    const applied=state(next).green.length-land.green.length-added.length;
    summary.textContent=applied+' / '+targets.length+' RS outlines to apply to working Blue. Original PDF stays unchanged.';
    $('apply').textContent=applied?'Confirm and apply':'Confirm retention only';
    if(added.length||applied)arm(()=>next)
   };
   let draft;
   step();return
  }
  if(!added.length)return;
  if(added.length===1)review.append(picture(added[0].points,[],[added[0].label],true));
  $('apply').textContent='Confirm and retain '+added.length;
  arm(()=>retain(changes,added))
 }
 $('hold').onclick=run(()=>previewRetention([['Survey','Plot Number'],[$('kind').value,$('ids').value]]));
 $('template').onclick=async()=>{
  try{
   const {r:book}=await import('./_next/static/chunks/colourNames-BoETVYye.js');
   const a=document.createElement('a');
   a.download='BhuMitra-Retain-Plots.xlsx';
   a.href=URL.createObjectURL(book([{name:'Retain',rows:[['Survey','Plot Number'],['RS','924'],['RS','925'],['SS','1551']]},
    {name:'Instructions',rows:[['Replace all examples on the first sheet before uploading.'],['Use RS or SS in Survey. Enter one plot per row.'],['Format Plot Number as Text for subdivisions such as 12/3.'],['Review before confirming. RS outlines apply to working Blue by default.'],['Uncheck the Blue option for retention only. Protected SS plots take priority.']]}]));
   document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),60000)
  }catch(e){out.textContent=e.message}
 };
 $('upload').onclick=()=>$('retainFile').click();
 $('retainFile').onchange=async()=>{
  const file=$('retainFile').files[0];if(!file)return;
  $('retainFile').value='';reset();
  const token=revision;
  review.textContent='Reading plot list…';
  try{
   const table=await loadTable(file);
   if(!d.open||token!==revision)return;
   reset();review.append(el('b',file.name));previewRetention(table)
  }catch(e){if(token===revision){reset();out.textContent=e.message}}
 };
 $('copyRS').onclick=run(()=>{
  if($('kind').value!=='RS')throw Error('Choose RS first.');
  const ps=selected('RS');
  if(ps.length!==1)throw Error('Enter one RS number to copy onto Blue.');
  const h=land.held.find(p=>p.kind==='RS'&&p.id===ps[0].id&&p.group===ps[0].group);
  proposal((h||ps[0]).points,h||ps[0],h?changes:retain(changes,ps),true)
 });
 const mergedList=land.green.filter(g=>!g.linked&&!g.retainedRS&&g.workedId==null);
 function syncSummaryBar(){
  const th=$('toggleHeld'),tm=$('toggleMerged');
  th.textContent='Retained ('+land.held.length+')';
  tm.textContent='Merged ('+mergedList.length+')';
  th.disabled=!land.held.length;
  tm.disabled=!mergedList.length;
 }
 function setDrawer(which){
  const showHeld=which==='held'&&$('held').hidden;
  const showMerged=which==='merged'&&$('merged').hidden;
  $('held').hidden=!showHeld;
  $('merged').hidden=!showMerged;
  $('toggleHeld').classList.toggle('active',showHeld);
  $('toggleMerged').classList.toggle('active',showMerged);
  $('toggleHeld').setAttribute('aria-expanded',String(showHeld));
  $('toggleMerged').setAttribute('aria-expanded',String(showMerged));
 }
 $('toggleHeld').onclick=()=>setDrawer('held');
 $('toggleMerged').onclick=()=>setDrawer('merged');
 function renderHeldDrawer(q=''){
  const sec=$('held');sec.replaceChildren();
  if(!land.held.length)return;
  const head=el('div','');head.className='lsrow';
  head.append(el('b','Retained plots ('+land.held.length+')'));
  const hide=el('button','Hide');hide.type='button';hide.onclick=()=>setDrawer(null);
  head.append(hide);sec.append(head);
  let searchEl=null;
  if(land.held.length>5){
   searchEl=el('input','');searchEl.type='search';searchEl.placeholder='Filter retained plots…';searchEl.value=q;
   searchEl.oninput=()=>{const cur=searchEl.selectionStart;renderHeldDrawer(searchEl.value);const next=sec.querySelector('input');if(next){next.focus();next.setSelectionRange(cur,cur)}};
   sec.append(searchEl);
  }
  const list=el('div','');list.className='lslist';
  const needle=q.trim().toLowerCase();
  const items=needle?land.held.filter(p=>(p.kind+' '+p.id).toLowerCase().includes(needle)):land.held;
  if(!items.length)list.append(el('p','No retained plots match "'+q+'".'));
  for(const p of items){
   const item=el('div','');item.className='lsitem';
   const info=el('div','');info.append(el('b',p.kind+' '+p.id));
   const aVal=opts.factor?(p.area*opts.factor).toFixed(4)+' dec':p.area.toFixed(1)+' px²';
   const applied=p.kind==='RS'&&land.green.findLast(g=>g.retainedRS?.group===p.group&&g.retainedRS.id===p.id);
   const meta=el('div',(p.workedId!=null?'Worked plot · '+p.workedName:applied?'Applied to Blue · SS '+applied.id:'Linked Green copy')+' · '+aVal);meta.className='lsitem-meta';
   info.append(meta);
   const acts=el('div','');acts.className='lsitem-acts';
   if(p.kind==='RS'&&!applied){
    const use=el('button','Use on Blue');use.onclick=run(()=>{
     $('autoBlue').checked=true;
     $('RS').value=p.group;
     previewRetention([['Survey','Plot Number'],['RS',p.id]])
    });acts.append(use);
   }
   const view=el('button','View');
   view.onclick=run(()=>{review.append(el('b','Linked Green copy · '+p.kind+' '+p.id),picture(p.points,[],[p.label],true));table((p.links||[]).map(r=>({...r,to:r.ss,role:'Retain'})))});
   const rel=el('button','Release');
   rel.onclick=run(()=>{review.append(el('article','Authorise editing of '+p.kind+' '+p.id+'?'),picture(p.points,[],[p.label],true));arm(()=>retain(changes,[p],true))});
   acts.append(view,rel);item.append(info,acts);list.append(item);
  }
  sec.append(list);
 }
 function renderMergedDrawer(q=''){
  const sec=$('merged');sec.replaceChildren();
  if(!mergedList.length)return;
  const head=el('div','');head.className='lsrow';
  head.append(el('b','Merged / applied plots ('+mergedList.length+')'));
  const hide=el('button','Hide');hide.type='button';hide.onclick=()=>setDrawer(null);
  head.append(hide);sec.append(head);
  if(mergedList.length>5){
   const searchEl=el('input','');searchEl.type='search';searchEl.placeholder='Filter merged plots…';searchEl.value=q;
   searchEl.oninput=()=>{const cur=searchEl.selectionStart;renderMergedDrawer(searchEl.value);const next=sec.querySelector('input');if(next){next.focus();next.setSelectionRange(cur,cur)}};
   sec.append(searchEl);
  }
  const list=el('div','');list.className='lslist';
  const needle=q.trim().toLowerCase();
  const items=needle?mergedList.filter(g=>(String(g.id)+' '+(g.parents||[]).join(' ')+' '+(g.rsPlots||[]).join(' ')).toLowerCase().includes(needle)):mergedList;
  if(!items.length)list.append(el('p','No merged plots match "'+q+'".'));
  for(const g of items){
   const item=el('div','');item.className='lsitem';
   const info=el('div','');
   const from=g.rsPlots?.length?'RS '+g.rsPlots.join(', '):g.parents?.length?'SS '+g.parents.join(', '):'';
   info.append(el('b',(g.kind||'SS')+' '+g.id));
   const aPx=g.points?.length>=3?area(g.points):0;
   const aVal=opts.factor?(aPx*opts.factor).toFixed(4)+' dec':aPx.toFixed(1)+' px²';
   const when=g.when?new Date(g.when).toLocaleDateString([],{day:'numeric',month:'short'}):'';
   const meta=el('div',[from?from+' → '+g.id:'',aVal,when].filter(Boolean).join(' · '));meta.className='lsitem-meta';
   info.append(meta);
   const acts=el('div','');acts.className='lsitem-acts';
   const view=el('button','View');
   view.onclick=run(()=>{
    const lbl={...labelPoint(g.points),value:String(g.id)};
    review.append(el('b','Merged / applied · '+(g.kind||'SS')+' '+g.id+(from?' (from '+from+')':'')),picture(g.points,[],[lbl],true,[],[],g.neighbours||[]));
    table(g.links||[]);
   });
   acts.append(view);item.append(info,acts);list.append(item);
  }
  sec.append(list);
 }
 renderHeldDrawer();
 renderMergedDrawer();
 syncSummaryBar();
 function proposal(ps,parent,retained,trace=false,merged=null,extraWarnings=[],draft=null){
  const context={...opts,...draft,trace,changes:retained||changes};

  const blue=draft?.blue||get('SS'),p=merged||plan(context,blue,ps,rows,parent);
  if(draft&&p.errors.length)throw Error(p.errors.join(' '));
  p.warnings.push(...extraWarnings,...selectionWarnings);
  if(readError&&(merged||!p.keepLabel||p.neighbours.some(n=>n.created||n.relocated)))p.warnings.push(readError);
  if((merged||!p.keepLabel||p.neighbours.some(n=>n.created||n.relocated))&&!excel&&opts.savedGroup&&opts.savedGroup!==blue.group)p.warnings.push('Check the worksheet layer in Excel Mapping first.');
  const neighbours=p.neighbours;
  const labels=blue.labels.filter(l=>p.ids.includes(l.value)||neighbours.some(n=>n.from===l.value));
  const resultLabels=[...(p.keepLabel?labels.filter(l=>l.value===p.id):[{...labelPoint(ps),value:p.id}]),
   ...neighbours.map(n=>({...n.position,value:n.id}))];
  if(draft?.workedSource)review.append(el('article',draft.workedSource.name+' → SS '+p.id+' · Retain on Blue · '+(p.actual?p.actual.toFixed(5)+' dec':area(ps).toFixed(2)+' px²')));
  else if(merged)review.append(el('article','RS '+parent.id+' → '+(p.ids.length?'SS ':'New SS ')+p.id+' · '+(p.actual?p.actual.toFixed(5)+' dec':area(ps).toFixed(3)+' px²')+' · Red originals stay unchanged'));
  else if(trace)review.append(el('article','Copy RS '+parent.id+' to Blue'+(p.ids.length?' · Keep SS ':' · New SS ')+p.id+(p.keepLabel?' · No renumbering':' · '+p.moves.length+' tail changes')));
  maps(picture(ps,p.before,labels,false,p.trimmed,parent?.rsPlots,neighbours),picture(ps,p.after,resultLabels,true,[],[],neighbours,p.staged?.junctions,p.staged?.connections,p.staged?.openEnds));
  const fixes=p.staged?.connections?.length,open=p.staged?.openEnds?.length;
  if(fixes||open){
   const legend=el('div','');
   for(const [n,title,color] of [[fixes,fixes===1?'automatic repair':'automatic repairs','#8b4900'],[open,open===1?'open end to check':'open ends to check','#ac281e']]){
    if(!n)continue;
    const item=el('span','● '+n+' '+title);
    item.style.color=color;item.style.marginRight='12px';legend.append(item)
   }
   review.append(legend)
  }
  const count=p.staged?.junctions?.length;
  if(count)review.append(el('small','● '+count+' shared junction'+(count===1?'':'s')+' on the new outline'));
  if(neighbours.length){
   review.append(el('article',neighbours.length+' closed SS neighbour'+(neighbours.length===1?'':'s')+' · Blue outlines share the retained edge'));
   const summary=el('details','');
   summary.append(el('summary','Neighbour areas · '+(opts.factor?'decimal':'px² · set scale for decimal')));
   const value=a=>a==null?'Open':(a*(opts.factor||1)).toFixed(opts.factor?5:2);
   for(const n of neighbours){
    summary.append(el('p','SS '+n.from+(n.repaired?' · Repaired':' · Closed')+' · '+value(n.before)+' → '+value(n.after)));
    if(n.created||n.relocated)review.append(el('p',n.created?'New SS '+n.id+' for land remaining from SS '+n.from+'. Confirm this number before applying.':'SS '+n.id+' stays with its remaining land. Its label will move outside the RS outline.'))
   }
   review.append(summary)
  }
  if(!trace&&!draft?.workedSource)review.append(el('article','SS '+p.ids.join(', ')+' → SS '+p.id+' · '+(p.actual?p.actual.toFixed(5)+' dec':area(ps).toFixed(3)+' px²')));
  if(p.affected.length&&!p.keepLabel)review.append(el('p','Covered SS '+p.affected.map(h=>h.id).join(', ')+' stay linked in Plot Studio.'));
  for(const n of p.ids.slice(1)){
   const m=p.moves.find(m=>m.to===n);
   review.append(el('p','SS '+n+' joins '+p.id+' · '+(m?'tail SS '+m.from+' → '+n:'number leaves the end of the sequence')))
  }
  const details=el('details','');
  details.append(el('summary','Boundary checks and Excel rows'+(p.notes.length?' · check outside edges':'')));
  details.append(el('p','Blue strokes trimmed inside · '+p.trimmed.length+'. Shared boundaries are drawn once.'));
  if(p.nearby.length)details.append(el('p','Adjacent SS · '+p.nearby.join(', ')));
  for(const msg of p.notes)details.append(el('p',msg));
  if(p.links.length||p.adjacentRows.length){
   if(p.target&&!merged)details.append(el('p','Excel target · '+p.target.toFixed(5)+' dec'));
   table([...p.links,...p.adjacentRows.filter(r=>!p.links.some(l=>l.row===r.row))]);details.append(review.lastChild);
   if(p.links.some(l=>l.role==='Unmatched'))details.append(el('p','Unmatched rows stay open for review.'));
   details.open=!!merged||(!p.keepLabel&&!!excel)||p.moves.length>0
  }
  review.append(details);
  if(p.errors.length){
   out.textContent=[...new Set(p.errors)].join('\n');return
  }
  if(p.discrepancy)p.warnings.push('Measured area differs from Excel by '+p.discrepancy.toFixed(5)+' dec. Source values stay unchanged.');
  if(merged&&p.targets?.length){
   const note=el('p','');review.append(note);
   const show=()=>{note.textContent='Excel target · '+p.target.toFixed(5)+' dec'+(p.actual?' · Difference '+(p.actual-p.target).toFixed(5)+' dec':'')};
   if(p.targets.length===1)show();
   else{
    const select=el('select','');select.setAttribute('aria-label','How is SS Rakba entered?');
    select.add(new Option('Keep Excel values · decide total later',''));
    select.add(new Option('Each row is a share · '+p.targets[0]+' dec','0'));
    select.add(new Option('Same total repeated · '+p.targets[1]+' dec','1'));
    select.onchange=()=>{
     p.targetChosen=select.value!=='';note.textContent='';
     if(p.targetChosen){p.target=p.targets[+select.value];show()}
    };
    review.append(select);
    p.warnings.push('Repeated Rakba. You can apply the geometry and leave the Excel total undecided.')
   }
  }
  const warned=p.warnings.length>0;
  if(warned){
   const warnings=el('article','');
   warnings.style.background='#fff3d9';warnings.style.color='#773b06';
   warnings.append(el('b','Check before applying'));
   for(const msg of new Set(p.warnings))warnings.append(el('p',msg));
   warnings.append(el('small','Apply updates the working map. Check neighbouring edges and numbers afterwards. PDF Undo restores the previous map.'));
   review.append(warnings);
   $('apply').textContent='Apply with warnings'
  }
  if(draft){
   const next=applyPlan(context,p,warned);
   if(draft.workedSource)return next;
   next.land.green.at(-1).retainedRS={group:parent.group,id:parent.id};
   return next
  }
  arm(()=>applyPlan(context,p,warned))
 }
 $('mergeRS').onclick=run(()=>{
  if($('kind').value!=='RS')throw Error('Choose RS and enter the adjacent Red numbers.');
  const p=mergeRS(opts,get('SS'),selected('RS'),rows);
  proposal(p.ring,p.parent,changes,true,p)
 });
 $('merge').onclick=run(()=>{if($('kind').value!=='SS')throw Error('Choose SS and enter the adjacent Blue numbers.');const plots=selected('SS'),warnings=[];proposal(mergeRing(plots,opts,warnings),null,null,false,null,warnings)});
 $('cover').onclick=run(()=>{if($('kind').value!=='RS')throw Error('Choose RS and enter one Red plot number.');const ps=selected('RS');if(ps.length!==1)throw Error('Enter one RS number for the outline.');proposal(ps[0].points,ps[0],changes,true)});
 $('proposal').hidden=!excel?.ring;$('proposal').onclick=run(()=>proposal(excel.ring,{kind:'RS',id:excel.rs,points:excel.ring}));
 $('draw').hidden=!!excel;$('draw').onclick=()=>{if($('SS').value){d.close();opts.draw($('SS').value)}else out.textContent='Show a Blue layer first.'};
 $('apply').onclick=async()=>{
  if(!pending)return;
  $('apply').disabled=true;
  try{const next=pending();await opts.apply(next);d.close()}catch(e){out.textContent=e.message;$('apply').disabled=false}
 };
 if(!excel){
  $('review').textContent='Checking saved Excel relationships…';
  for(const b of d.querySelectorAll('button:not(#close):not(#cancel)'))b.disabled=true;
  try{
   const book=await journal(await database(),bm.key).load();
   if(book?.table)opts.savedGroup=book.ss;
   if(book?.table)rows=records(book.table,book.map).map(r=>({...r,original:book.source?.rows?.get(r.row),file:book.filename,source:book.source?.id}))
  }catch{readError='Saved Excel links unavailable. Reopen Excel Mapping before consolidating.'}
  for(const b of d.querySelectorAll('button'))b.disabled=false;
  syncSummaryBar();
  reset()
 }
 if(!d.open)return;
 if(excel){$('RS').disabled=true;$('SS').disabled=true}
 $('kind').value=opts.kind||'RS';$('ids').value=opts.ids||'';
 if(opts.worked){
  d.querySelector('h2').textContent='Convert to Blue';
  d.querySelector('p').textContent='Review the boundary and SS number for each plot. The original Worked Plots stay in place. Release retained boundaries in Plot Studio.';
  for(const node of [$('ids').parentElement,$('blueOption'),$('retentionFiles'),$('merge').closest('details'),$('statusBar')])node.style.display='none';
  const ss=$('SS');
  $('layers').replaceWith(ss);
  ss.setAttribute('aria-label','Working Blue SS layer');
  ss.hidden=ss.options.length<2;
  if(!ss.hidden){
   ss.add(new Option('Choose Blue SS layer…',''),0);
   ss.value=''
  }
  const preview=run(()=>{
   if(!ss.value)throw Error(ss.options.length?'Choose the Blue SS layer.':'Show the Blue SS layer first.');
   const token=revision;
   let next=changes,draft={blue:get('SS')},i=0;
   const step=()=>{
    if(token!==revision||!d.open)return;
    const plot=opts.worked[i];
    try{
     const context={...opts,...draft,changes:next};
     const p=workedPlan(context,draft.blue,plot,rows);
     const pendingMap=proposal(p.ring,null,next,false,p,[],{...draft,workedSource:plot});
     draft=draftContext(pendingMap);
     next=retainWorked(pendingMap,p,plot,draft.blue);
     draft.bm.changes=next;
     if(++i<opts.worked.length){out.textContent='Preparing '+(i+1)+' / '+opts.worked.length+'…';setTimeout(step,0);return}
     out.textContent='';
     $('apply').textContent='Confirm and apply ('+i+')';
     arm(()=>next)
    }catch(e){out.textContent=plot.name+' · '+e.message+' No changes applied.'}
   };
   step()
  });
  ss.onchange=preview;
  preview();return
 }
 if(ring){
  for(const k of ['blueOption','retentionFiles','copyRS','merge','cover','hold','draw'])$(k).hidden=true;
  $('ids').parentElement.hidden=true;
  $('SS').disabled=true;$('RS').disabled=true;
  run(()=>proposal(ring))()
 }
 else if(opts.action)$(opts.action).click();
 else if(opts.focusRetention)$('ids').focus()
}
