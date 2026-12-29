import {desktopGuidance} from './desktop-guidance.js';
import {rsGroups} from './plot-studio.js';
import {inside as inPlot} from './pdf-offset.js';
import {limits} from './gis.js';
import {afterReview,drafts,recover,rowKey,resumeRow,journal} from './rakba-session.js';
import {legacyOverlay} from './rakba-workspace.js';
import {blueEdit,inspectJoins} from './rakba-blue.js';
import {batwara,deviation} from './rakba-batwara.js';
import {validateMapping,autoMap,loadTable,records,match,example,headings,factor} from './rakba-import.js';
import {indexLayer,readLabels} from './parcel-align.js';
import {downloadMapAdjustment} from './map-adjustment.js';
import {shareSizes} from './rakba-balance.js';
import {generate,check} from './rakba-geometry.js';
import {preview} from './rakba-map.js';
import {database,loadHistory,saveHistory,verifyGreen,snapshot} from './rakba-save.js';
import {area} from './pdf-objects.js';
import {r as book} from './_next/static/chunks/colourNames-BoETVYye.js';

const dec=x=>Number.isFinite(x)?+x.toFixed(5):'—';
const el=(type,text)=>{const n=document.createElement(type);n.textContent=text;return n};
function save(name,blob){
 const a=document.createElement('a');a.download='BhuMitra-'+name;a.href=URL.createObjectURL(blob);
 document.body.append(a);
 try{a.click()}finally{const url=a.href;a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000)}
}
const tableHTML=example.slice(0,4).map((row,i)=>'<tr>'+row.map(v=>i?'<td>'+v+'</td>':'<th>'+v+'</th>').join('')+'</tr>').join('');
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const balancedShare=(g,i)=>!g.rows[i].neighbor&&g.excelBalance&&g.available&&!g.errors.length?shareSizes(g.rows,g.available)[i]:null;
const clean=g=>!g.studioStatus&&g.item?.ok&&!g.errors.length&&!g.warnings.length&&g.rows.every(r=>r.old&&!r.inferred&&!r.neighbor)&&g.item.stats.every(s=>Math.abs(s.delta)<.99);
function status(g,i){
 if(g.studioStatus)return g.studioStatus;
 if(g.approved)return 'Approved';
 if(g.errors.length)return 'Fix records';
 if(!g.item)return 'No valid fit';
 if(!g.rows[i].old)return 'Generated';
 if(g.rows[i].inferred||g.rows[i].neighbor||g.warnings.length||Math.abs(g.item.stats[i].delta)>=.99)return 'Review';
 return g.item.stats[i].status==='Exact'?'Exact':'Adjusted'
}
export function excelMapping(opts){
 const {page,bm,refs,names,vp,live}=opts;let changes=opts.changes,blueGroup;
 const state=live(),d=document.createElement('dialog');d.className='studio-dialog xm';
 d.innerHTML=`<header><div><small>EXCEL MAPPING</small><h2>Adjust plot geometry</h2><small data-x="memory">Excel progress saves on this device</small></div><button data-x="close">Close</button></header>
 <section class="xm-start">
 <div><b>1 · Upload your plot list</b>
 <p>One row per SS plot. Areas in decimal. <b>Leave SS Plot blank to match by Rakba within the RS.</b> Enter IDs such as 001 as text. Formulas need to be pasted as values.</p>
 <label class="xm-upload">Choose Excel or CSV<input data-x="file" type="file" accept=".xlsx,.csv"></label>
 <button hidden data-x="importWarnings"></button> <span data-x="filename">First worksheet · up to 8 MB</span></div>
 <div><b>Recommended Excel format</b><table>${tableHTML}</table><button data-x="template">↓ Excel template</button> <button data-x="csv">↓ CSV</button></div>
 </section>
 <details data-x="setup"><summary>Map layers, scale and column mapping</summary>
 <div class="xm-line"><label>Red RS<select data-x="rs"></select></label><label>Blue SS / updated KP<select data-x="ss"><option value="">No blue reference</option></select></label><label>Verified scale 1 : <input type="number" min="1" step="any" data-x="ratio" placeholder="From sheet legend"></label><label>Start new SS at<input data-x="nextSS" inputmode="numeric" placeholder="Automatic"></label><button data-x="run">Recalculate</button></div>
 <div class="xm-line" data-x="columns"></div><p>Use a verified scale or calibrate the PDF by known distance or area. Changed boundaries or Rakba require a fresh review. Other drafts stay saved.</p><p>SS–KP export reads the original RS and SS and the current KP directly from the PDF. Areas use the map scale. Blank KP numbers with zero final area indicate retired SS numbers. Check Needs Review for unresolved plots.</p></details>
 <output data-x="msg" role="status"></output><progress data-x="bar" hidden></progress>
 <section data-x="results" hidden>
 <div data-x="sequence"></div><div data-x="stats" class="xm-stats"></div>
 <div class="xm-line"><button data-x="retainRS">Retain RS</button><button data-x="retainSS">Retain SS</button><button class="primary" data-x="mergeRS">Merge RS → 1 SS</button><button data-x="mergeSS">Merge SS plots</button><button data-x="overlay">Review consolidation</button><button data-x="studio">Plot Studio</button><b data-x="landInfo"></b></div>
 <div class="xm-grid"><section class="xm-left"><b>2 · Review plots</b>
 <div class="xm-line"><input aria-label="Search plots" data-x="query" type="search" placeholder="RS or SS"><select data-x="filter" aria-label="Filter records"><option>All</option><option>Merge RS → 1 SS</option><option>Retain unchanged</option><option>Review consolidation</option><option>Consolidated</option><option>Fix records</option><option>No valid fit</option><option>Generated</option><option>New SS</option><option>Review</option><option>Exact</option><option>Adjusted</option><option>Approved</option></select></div>
 <div data-x="list"></div></section>
 <section class="xm-center"><div class="xm-line"><b data-x="title"></b><select data-x="mode" aria-label="Map view"><option>Compare</option><option>Blue only</option><option>Green only</option><option>Edit divisions</option></select></div>
 <div data-x="shortfall" class="xm-deficit"></div>
 <div class="xm-deficit" data-x="joinBox" hidden><label><input type="checkbox" data-x="join" checked> <span data-x="joinInfo"></span></label><span data-x="joinWarning"></span></div>
 <svg role="img" aria-label="Red parent, blue source and green proposed plots" viewBox="0 0 460 350"></svg>
 <center><b style="color:#bc2b42">RS parent</b> · <b style="color:#3360c6">SS source</b> · <b style="color:#007d5d">Green proposal</b></center>
 <div data-x="split" class="xm-split">
 <div class="xm-line"><button data-x="near">Closest blue</button><button data-x="survey" class="primary">Batwara</button><button data-x="bat">Quick split ▾</button><span data-x="distance"></span></div>
 <div hidden data-x="controls">
 <div class="xm-line"><label>Split by<select data-x="method"><option>Excel targets</option><option>Proportional</option><option>Equal</option><option>Set area</option></select></label>
 <label>Cut direction<select data-x="direction"><option value="">Automatic</option><option value="0">Horizontal</option><option value="90">Vertical</option><option value="custom">Angle</option></select></label>
 <label hidden data-x="angleWrap">Degrees clockwise<input data-x="angle" type="number" step="any" value="45"></label>
 <label hidden data-x="sizeWrap"><span data-x="sizeTitle"></span><input data-x="size" type="number" step="any" min="0"></label>
 <button data-x="try" class="primary">Preview split</button></div>
 <small>Proportional uses the Excel shares of measured land. Set area divides the remainder among the other plots.</small></div>
 <div data-x="feedback" role="status"></div></div>
 <div class="xm-line"><select data-x="alt" aria-label="Compare alternatives"></select><button data-x="undo">Undo</button><button data-x="redo">Redo</button><button data-x="regen">Regenerate</button></div>
 <div data-x="editing" hidden><button data-x="lock">Lock sides</button> Drag a line, a white corner or a green midpoint. Tap a locked side in lock mode to unlock it.</div></section>
 <section class="xm-right"><b>3 · Check Rakba</b><div data-x="metrics"></div>
 <div data-x="warnings"></div>
 <div data-x="options"></div>
 <details data-x="correct"><summary>Correct Excel row</summary><div data-x="fields"></div><button data-x="correctRow">Update and recalculate</button></details>
 <button class="primary" data-x="approve">Approve plot</button>
 <div class="xm-line"><button data-x="prev">Previous</button><button data-x="next">Next plot ›</button></div>
 <details data-x="history"><summary>Saved versions</summary><div></div></details></section></div>
 <footer><output class="xm-adjustment-status" data-x="adjustmentStatus" role="status" aria-live="polite"></output><button data-x="audit">Survey check</button><button data-x="convert" hidden>Convert green approvals</button><button data-x="batch">Approve verified groups</button><button data-x="report">↓ Review Excel</button><label><input type="checkbox" data-x="changedOnly"> Changed plots only</label><button data-x="adjustment">↓ Export Adjustment Report</button><button data-x="workspace" class="primary">View on map</button></footer>
 <small>Green is a preview. Approval replaces blue lines inside the RS with editable blue boundaries. New SS plots receive blue labels on approval. Red lines stay unchanged. All children of an RS must pass together. Confirm locations and any road or common land before approval.</small></section>`;
 desktopGuidance(d,'Excel Mapping has a wide column-mapping form and a row-by-row adjustment table. Desktop is best for choosing worksheet columns and reviewing Rakba matches; verify the proposal before applying. Smaller files can still be handled on mobile.','Excel Mapping में चौड़ा कॉलम चयन और पंक्ति-दर-पंक्ति समायोजन तालिका है। वर्कशीट कॉलम चुनने और रकबा मिलान देखने के लिए डेस्कटॉप बेहतर है; लागू करने से पहले प्रस्ताव जाँचें। छोटी फ़ाइलें मोबाइल पर भी इस्तेमाल की जा सकती हैं।');
 const $=k=>d.querySelector('[data-x="'+k+'"]'),svg=d.querySelector('svg');
 const ids=t=>[...new Set(refs[t].map(e=>e.o.group))];
 for(const [t,k] of [['red','rs'],['blue','ss']])for(const id of ids(t))$(k).add(new Option(names.get(id)||id,id));
 if(ids('blue').length)$('ss').selectedIndex=1;
 if(ids('blue').includes(opts.initialSS))$('ss').value=opts.initialSS;
 if(ids('red').includes(opts.initialRS))$('rs').value=opts.initialRS;
 const trusted=opts.scale>0&&!state.unverified;
 if(trusted&&state.sourceRatio>0)$('ratio').placeholder='Current · '+dec(state.sourceRatio);
 let scale=trusted?opts.scale:0,f=factor(scale),groups=[],rows=[],active,table,map,filename,source,red,blue,choices={},history=[],db,project,meta,working=false;
 let matchCache={},indexedObjects,ratioText;
 const labelKeys=new Map();
 const say=s=>{$('msg').textContent=s};
 const columns=headings.map((title,i)=>{
  const label=el('label',title),select=el('select','');label.append(select);$('columns').append(label);return select
 });
 const fields=headings.map(title=>{
  const label=el('label',title),input=el('input','');label.append(input);$('fields').append(label);return input
 });
 function template(csv){
  if(csv)save('RS-SS-template.csv',new Blob(['\ufeff'+example.map(r=>r.join(',')).join('\r\n')],{type:'text/csv'}));
  else save('RS-SS-template.xlsx',book([{name:'RS-SS',rows:example},{name:'Instructions',rows:[['Replace the examples on the first sheet.'],['One row per SS child. Only decimal units.'],['SS Plot is optional. Blank numbers match the closest available blue areas in that RS. Check adjoining plots before approval.'],['Repeat the RS ID and area, or leave both blank for the same parent.'],['Format both plot columns as Text before entering leading zeroes.'],['Use values, not formulas. Include all child plots.']]}]))
 }
 $('template').onclick=()=>template(false);$('csv').onclick=()=>template(true);
 if(!ids('red').length||!scale||ids('red').length>1||ids('blue').length>1)$('setup').open=true;
 if(!ids('red').length)say('Show a red vector layer in Layers and reopen Excel Mapping.');
 else if(!scale)say('The scale is unverified. You can import now. Confirm the sheet scale to generate proposals.');
 async function task(fn){
  if(working){say('Please wait for the current Excel Mapping step to finish.');return}
  working=true;$('bar').hidden=false;d.classList.add('xm-busy');say('');
  if(fn===exportAdjustmentNow)$('adjustmentStatus').textContent='Starting adjustment report…';
  try{await fn()}catch(e){const message=e.message||String(e);say(message);if(fn===exportAdjustmentNow)$('adjustmentStatus').textContent=message}
  finally{working=false;$('bar').hidden=true;d.classList.remove('xm-busy')}
 }
 const pause=()=>new Promise(r=>setTimeout(r,0));
 let store,ready=false,dirtyBook=false,saving=Promise.resolve(),timer,retired=false,priorView,scroll=0;
 function checkpoint(){
  clearTimeout(timer);
  if(!ready||!table||!store||retired)return saving;
  const book=dirtyBook?{filename,table,source,choices,map,rs:$('rs').value,ss:blueGroup,scale,ratio:$('ratio').value}:null;
  dirtyBook=false;
  const progress={pending:groups.some(g=>!g.approved&&!g.studioStatus&&g.item),plot:rowKey(active),drafts:drafts(groups),mode:$('mode').value,query:$('query').value,filter:$('filter').value,scroll:$('list').scrollTop};
  $('memory').textContent='Saving…';
  saving=saving.then(()=>store.save(book,progress)).then(()=>{
   $('memory').textContent='Saved on this device'
  }).catch(e=>{dirtyBook=true;$('memory').textContent='Progress not saved';say(e.message)});
  return saving
 }
 function schedule(){
  if(!ready||retired)return;
  $('memory').textContent='Saving…';clearTimeout(timer);timer=setTimeout(checkpoint,180)
 }
 function setColumns(initial){
  $('filename').textContent=filename;
  columns.forEach((s,i)=>{
   s.replaceChildren(new Option(i===2?'Auto-match by Rakba':'Select column',-1));
   Array.from(table[0],(v,k)=>s.add(new Option(v||'Column '+(k+1),k)));
   s.value=initial[i]
  })
 }
 async function restore(){
  db=await database();store=journal(db,bm.key);
  const saved=await store.load();
  if(!saved||retired)return;
  if(!saved.ratio&&!trusted&&saved.scale>0)$('ratio').placeholder='Saved · '+dec(saved.scale*72*bm.scale*(page.userUnit||1)/.0254);
  ({filename,table,source,choices}=saved);
  setColumns(saved.map);
  $('rs').value=saved.rs;$('ss').value=saved.ss;
  $('ratio').value=state.excelEstimate&&Math.abs(saved.scale-opts.scale)>1e-10?'':saved.ratio;
  if($('rs').value!==saved.rs||$('ss').value!==saved.ss){
   $('setup').open=true;say('Worksheet restored. Show the saved PDF layers or choose matching layers and recalculate.');return
  }
  await process(null,saved)
 }
 function reveal(){
  const list=$('list'),b=list.querySelector('[aria-pressed=true]');
  if(b)b.scrollIntoView({block:'nearest'})
 }
 async function process(rowNumber,saved,edit=false,importing=false){
  const local=edit&&ready&&blueGroup===$('ss').value&&JSON.parse(project)[2]===$('rs').value&&
   ratioText===$('ratio').value&&same(map,columns.map(c=>+c.value));
  const oldRows=local?new Map(groups.map(g=>[g,[]])):null;
  if(local)for(const x of rows)oldRows.get(x.g).push(x);
  else matchCache={};
  if(ready&&!saved&&blueGroup===$('ss').value&&JSON.parse(project)[2]===$('rs').value){
   saved={drafts:drafts(groups),plot:rowKey(active),mode:$('mode').value,filter:$('filter').value,query:$('query').value,scroll:$('list').scrollTop}
  }
  $('adjustmentStatus').textContent='';
  clearTimeout(timer);ready=false;
  if(!table)throw Error('Choose Excel or CSV first.');
  if(!local)$('results').hidden=true;
  map=columns.map(c=>+c.value);
  if(new Set(map).size!==4||map.some((n,i)=>n<0&&i!==2)){$('setup').open=true;throw Error('Choose the RS number and both Rakba columns and press Recalculate.')}
  const input=records(table,map),rs=$('rs').value,ss=$('ss').value;
  if(!rs||rs===ss)throw Error('Choose distinct visible layers for RS and SS.');
  const ratio=+$('ratio').value;
  if($('ratio').value&&!(ratio>=1&&Number.isFinite(ratio)))throw Error('Check the scale denominator.');
  scale=ratio?ratio*.0254/(72*bm.scale*(page.userUnit||1)):trusted?opts.scale:saved?.scale||0;f=factor(scale);
  ratioText=$('ratio').value;
  say(local?'Updating RS '+active.g.id+' and linked plots…':'Matching plot numbers and outlines…');
  $('bar').removeAttribute('value');await pause();
  blueGroup=ss;
  project=JSON.stringify([bm.key,page.pageNumber,rs,ss,vp.width,vp.height]);
  db??=await database();if(!local)history=await loadHistory(db,project);
  meta={project,filename,source:source.id,imported:source.time,mapping:map.map(i=>i===-1?'Auto-match':table[0][i]),scale,operator:'Local operator',rsLayer:names.get(rs),ssLayer:names.get(ss)};
  const manualRows=new Set(table.filter(t=>t.manualMatch).map(t=>t.number));
  for(const r of input)r.manualMatch=manualRows.has(r.row);
  const prior=new Map();
  for(const h of history)prior.set(h.id,h);
  const stamps=new Set((changes.copies||[]).filter(c=>c.draw?.group===ss&&c.rakba).map(c=>JSON.stringify([c.rakba.rs,c.rakba.when])));
  for(const [id,h] of prior)if(!stamps.has(JSON.stringify([id,h.when])))prior.delete(id);
  // A re-import can include the approved surplus as an explicit worksheet row.
  for(const r of input)if(r.ss&&prior.get(r.rs)?.rows.some(x=>x.surplus&&x.ss===r.ss)){
   const h=prior.get(r.rs);prior.set(r.rs,{...h,rows:h.rows.map(x=>({...x,surplus:false}))})
  }
  const objects=opts.objects.filter(o=>!(o.added&&o.group===ss&&o.surplusProject===project&&prior.get(o.surplusRS)?.rows.some(r=>r.ss===o.text&&(r.surplus||r.unlabelled&&input.some(x=>x.rs===o.surplusRS&&x.row===r.row&&x.ss!==r.ss&&same(x.raw,r.raw))))));
  // A row correction cannot change the PDF paths. Refresh label filtering
  // only when an identifier or the set of hidden surplus labels changes.
  const layer=(group,t,k,current)=>{
   const wanted=new Set(input.map(r=>r[k]));
   const old=labelKeys.get(t);
   labelKeys.set(t,wanted);
   if(!local||t==='blue'&&indexedObjects!==opts.objects)return indexLayer(objects,opts.refs,names,bm,vp,group,t,wanted);
   if(old?.size===wanted.size&&[...wanted].every(id=>old.has(id))&&
      (t==='red'||!opts.objects.some(o=>o.surplusProject===project)))return current;
   const labels=readLabels(objects,names,group,t,wanted);
   return same(current.labels,labels)?current:{...current,labels}
  };
  red=layer(rs,'red','rs',red);blue=layer(ss,'blue','ss',blue);
  indexedObjects=opts.objects;
  const mergeGroups=rsGroups(input);
  groups=match(input,red,blue,scale,choices,prior,matchCache);
  $('nextSS').value=choices.nextSS||'';
  $('sequence').textContent='Last SS number on Blue · '+(choices.sequence.last==='0'?'—':choices.sequence.last)+' · Next SS number · '+choices.sequence.next;
  const pending=local?groups.filter(g=>!oldRows.has(g)):groups;
  rows=[];$('bar').max=Math.max(1,pending.length);
  let last=performance.now(),skipped=0,done=0;
  for(const g of groups){
   if(!d.open)return;
   if(oldRows?.has(g)){
    for(const x of oldRows.get(g))rows.push(x);
    continue
   }
   if(performance.now()-last>75){
    $('bar').value=done;say('Checking RS '+(done+1)+' of '+pending.length);await pause();last=performance.now()
   }
   done++;
   g.factor=f;g.versions=history.filter(h=>h.id===g.id);
   g.locks=new Set();g.undo=[];g.redo=[];g.checked=new Set();
   for(const r of g.rows)r.original=source.rows.get(r.row);
   const held=changes.land?.held||[],results=changes.land?.green?.filter(p=>!p.linked)||[];
   const affected=held.some(p=>p.kind==='RS'?p.group===rs&&p.id===g.id:p.group===ss&&(g.rows.some(r=>r.ss===p.id)||g.ring&&inPlot(g.ring,p.label)));
   for(const r of g.rows){
    const result=results.findLast(p=>p.group===ss&&p.links.some(l=>l.source===source.id&&l.row===r.row));
    r.working=result?.links.find(l=>l.row===r.row)?.to
   }
   g.mergeIds=g.rows.map(r=>mergeGroups.get(r.ss)).find(ids=>ids?.includes(g.id));
   const combined=results.find(p=>p.group===ss&&p.rsPlots?.some(q=>q.group===rs&&q.id===g.id));
   if(combined){g.studioStatus='Consolidated';g.mergedSS=combined.id;g.mergedArea=area(combined.points)*f}
   else if(g.mergeIds)g.studioStatus='Merge RS → 1 SS';
   else if(affected)g.studioStatus='Retain unchanged';
   else if(g.rows.some(r=>r.working)||results.some(p=>p.group===ss&&g.rows.some(r=>p.parents.includes(r.ss)||p.moves.some(m=>m.from===r.ss))))g.studioStatus='Consolidated';
   g.linkedGreen=[...held.filter(p=>p.kind==='RS'?p.id===g.id:g.rows.some(r=>r.ss===p.id)),...results.filter(p=>p.group===ss&&(p===combined||g.rows.some(r=>p.id===r.working||p.parents.includes(r.ss))))];
   g.alts=g.studioStatus?[]:generate(g,f);g.item=g.alts[0];
   const old=g.versions.at(-1);
   const inBlue=old&&changes.copies?.some(c=>c.draw?.group===ss&&c.rakba?.rs===g.id&&c.rakba.when===old.when);
   if(!g.studioStatus&&old&&(inBlue||same(old.rows.map(r=>r.old),g.rows.map(r=>r.old?.map(({x,y})=>({x,y})))))&&!g.errors.length&&old.f===f&&same(old.ring,g.ring.map(({x,y})=>({x,y})))&&same(old.rows.map(r=>[r.ss,r.target,r.parent]),g.rows.map(r=>[r.ss,r.target,r.parent]))){
    const saved=check(g,old.parts,f);
    if(saved.ok){
     g.item={...saved,method:'Saved'};
     g.approved=!!inBlue;g.legacy=live().plots.some(p=>legacyOverlay(p,old))
    }
   }
   const draft=saved?.drafts.get(g.id);
   if(draft&&!g.studioStatus&&!recover(g,draft))skipped++;
   if(!g.studioStatus&&!g.approved&&g.ring){
    const labels=blue.labels.filter(l=>inPlot(g.ring,l));
    if(labels.length>1&&(g.rows.length===1||g.item?.parts.some(part=>labels.filter(l=>inPlot(part,l)).length>1)))g.studioStatus='Review consolidation'
   }
   g.rows.forEach((r,i)=>rows.push({g,i,r}))
  }
  const order=x=>x.r.surplus?Math.max(...x.g.rows.map(r=>r.row||0))+.5:x.r.row??Infinity;
  rows.sort((a,b)=>order(a)-order(b));
  active=(saved&&resumeRow(rows,saved.plot))||(rowNumber!=null&&rows.find(x=>x.r.row===rowNumber))||rows.find(x=>x.g.item&&!x.g.approved)||rows[0];
  if(!active)throw Error('No data rows.');
  $('filter').value=saved?.filter||'All';$('query').value=saved?.query||'';$('mode').value=saved?.mode||'Compare';$('results').hidden=false;
  if(!shown().includes(active)){$('filter').value='All';$('query').value=''}
  const matched=groups.filter(g=>g.ring).length;
  $('setup').open=!f||!matched;d.classList.add('xm-loaded');
  say(!f?'Confirm the map scale above, then Recalculate.':!red.labels.length?'No readable RS plot numbers. Check the label layer.':!matched?'No RS outlines matched. Check the red layer and RS Plot column, then Recalculate.':matched+' of '+groups.length+' RS outlines matched. Areas in decimal.');
  if(saved&&f&&matched)say('Resumed '+filename+' · RS '+active.g.id+' · SS '+(active.r.ss||'?')+(skipped?' · '+skipped+' changed groups need a fresh review.':''));
  if(local)say('Recalculated '+done+' of '+groups.length+' RS groups · '+(groups.length-done)+' unchanged'+(skipped?' · '+skipped+' need review':''));
  ready=true;dirtyBook=true;
  showWarnings();render(local);$('list').scrollTop=saved?.scroll||0;reveal();
  if(importing){
   await checkpoint();
   if(dirtyBook)throw Error('Check browser storage or another open tab.')
  }else checkpoint()
 }
 const discard=()=>!ready||(blueGroup===$('ss').value&&JSON.parse(project)[2]===$('rs').value)||!drafts(groups).size||confirm('Changing map layers resets unfinished reviews. Continue?');
 function importReview(name,initial,candidate,recheck){
  const popup=el('dialog','');popup.className='studio-dialog xm-import-review';
  popup.innerHTML=`<style>
  .xm-import-review{box-sizing:border-box;width:min(760px,96vw);max-height:92dvh;overflow:auto;padding:18px;border:1px solid #ccd5e4;border-radius:16px;background:white;color:#23254b;font:15px/1.45 system-ui;margin:auto}
  .xm-import-review::backdrop{background:#10183370}.xm-import-review h2{font-size:21px;margin:0}.xm-import-review p{margin:8px 0;overflow-wrap:anywhere}
  .xm-import-review :is(select,button){font:inherit;border-radius:8px;background:white;color:inherit;border:1px solid #c6d0e1;padding:8px;cursor:pointer}
  .xm-import-review select{display:block;width:100%}.xm-import-review summary{cursor:pointer;font-weight:600}
  .xm-import-review section{display:grid;grid-template-columns:repeat(auto-fit,minmax(145px,1fr));gap:8px;margin:8px 0}
  .xm-import-review article{max-height:35dvh;overflow:auto;margin:10px 0}.xm-import-review table{width:100%;border-collapse:collapse;text-align:left;font-size:14px}
  .xm-import-review :is(td,th){padding:6px;border-bottom:1px solid #e4e8f0;overflow-wrap:anywhere}.xm-import-review th{background:#f0f3fa;position:sticky;top:0}
  .xm-import-review footer{display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap;position:sticky;bottom:0;background:white;padding-top:8px}
  .xm-import-review .go{background:#007965;color:white;font-weight:600}
  </style><h2></h2><p></p><strong role="status"></strong><details><summary>Check column mapping</summary><section></section></details><article></article><footer></footer>`;
  const find=k=>popup.querySelector(k),footer=find('footer'),body=find('article');
  find('h2').textContent=candidate?'Check Excel import':'Original import warnings';
  find('p').textContent=name+(candidate&&table?' · Continuing replaces the current worksheet and unfinished reviews. Approved map edits stay in place.':'');
  let report=initial;
  const action=(name,fn)=>{const b=el('button',name);b.onclick=fn;footer.append(b);return b};
  const download=action('Download issues',()=>save('import-warnings.xlsx',book([{name:'Warnings',rows:[['Excel row','Column','Warning','Source value'],...report.issues.map(x=>[x.row,x.col,x.message,x.value])]}])));
  action(candidate?'Close Import':'Close',()=>popup.close());
  const go=candidate&&action('Proceed Anyway',()=>popup.close('yes'));
  if(go)go.className='go';
  if(!candidate&&source.originalFile)action('Original file',()=>save(source.originalFile.name,source.originalFile));
  const opts=[];
  const draw=()=>{
   const {issues,count,affected}=report;
   find('strong').textContent=count+' records · '+affected.size+' flagged rows · '+issues.length+' warnings';
   download.hidden=!issues.length;
   if(go)go.textContent=issues.length?'Proceed Anyway':'Replace worksheet';
   body.replaceChildren();
   if(!issues.length)return;
   const t=el('table','');body.append(t);
   const line=(cells,tag='td')=>{const tr=el('tr','');for(const v of cells){const td=el(tag,'');if(typeof v==='object')td.append(v);else td.textContent=v;tr.append(td)}t.append(tr)};
   line(['Row','Column','Warning','Value'],'th');
   let index=0;
   function more(){
    const stop=Math.min(issues.length,index+100);
    for(;index<stop;index++){
     const x=issues[index];let row=x.row;
     if(!candidate&&typeof row==='number'&&row!==source.first){
      row=el('button',x.row);
      row.onclick=()=>{
       const target=rows.find(a=>a.r.row===x.row);
       if(target){popup.close();$('query').value='';$('filter').value='All';active=target;render();reveal()}
      }
     }
     line([row,x.col,x.message,x.value])
    }
    next.hidden=index>=issues.length
   }
   const next=el('button','Show more');next.onclick=more;body.append(next);more()
  };
  if(candidate){
   const initialMap=autoMap(candidate[0]);
   for(const [i,title] of headings.entries()){
    const label=el('label',title),s=el('select','');opts.push(s);
    s.add(new Option(i===2?'Match by Rakba':'Fill later',-1));
    for(let j=0;j<initial.width;j++)s.add(new Option((j+1)+' · '+(candidate[0][j]||'Unnamed'),j));
    s.value=initialMap[i];label.append(s);find('section').append(label);
    s.onchange=()=>{report=recheck(opts.map(s=>+s.value));draw()}
   }
   find('details').open=initialMap.some((c,i)=>i!==2&&c<0)
  }else find('details').hidden=true;
  draw();popup.onkeydown=e=>e.stopPropagation();
  document.body.append(popup);
  return new Promise(resolve=>{
   popup.onclose=()=>{popup.remove();resolve(popup.returnValue==='yes'?report:null)};
   popup.showModal()
  })
 }
 function showWarnings(){
  const n=source?.validation?.issues.length||0;
  $('importWarnings').hidden=!n;
  $('importWarnings').textContent='Import warnings ('+n+')'
 }
 $('importWarnings').onclick=()=>importReview(filename,source.validation);
 $('file').onchange=()=>task(async()=>{
  const file=$('file').files[0];$('file').value='';
  if(!file)return;
  say('Checking the first worksheet and map labels…');$('bar').removeAttribute('value');await pause();
  let parsed;
  try{parsed=await loadTable(file,true)}catch(err){throw Error('Import cancelled. '+err.message+' Current work is unchanged.')}
  if(retired||!d.open)return;
  const labels={};
  for(const [k,t] of [['rs','red'],['ss','blue']]){
   const id=$(k).value;
   if(id)labels[k]=new Set(readLabels(opts.objects,names,id,t,new Set()).map(l=>l.value))
  }
  const recheck=cols=>validateMapping(parsed,cols,labels);
  let report=recheck(autoMap(parsed[0]));
  if(report.issues.length||table){
   $('bar').hidden=true;
   report=await importReview(file.name,report,parsed,recheck);
   $('bar').hidden=false
  }
  if(!report||retired||!d.open){say('Import cancelled. Current work is unchanged.');return}
  await checkpoint();
  if(ready&&dirtyBook)throw Error('Could not save current work. Import cancelled.');
  const prior={table,source,filename,map,ready,choices,scale,f,groups,rows,active,red,blue,history,project,meta,blueGroup,matchCache,indexedObjects,ratioText};
  const oldKeys=new Map(labelKeys),view=['filter','query','mode'].map(k=>$(k).value),pos=$('list').scrollTop;
  try{
   ready=false;choices={};filename=file.name;
   source={id:crypto.randomUUID(),time:new Date().toISOString(),first:parsed[0].number??1,validation:report,originalFile:file,rows:new Map(parsed.slice(1).map((r,i)=>[r.number||i+2,[...r]]))};
   table=[report.header,...parsed.slice(1)];
   setColumns(report.map);
   await process(null,null,false,true)
  }catch(err){
   clearTimeout(timer);dirtyBook=false;
   ({table,source,filename,map,ready,choices,scale,f,groups,rows,active,red,blue,history,project,meta,blueGroup,matchCache,indexedObjects,ratioText}=prior);
   labelKeys.clear();oldKeys.forEach((v,k)=>labelKeys.set(k,v));
   if(table)setColumns(map||autoMap(table[0]));
   else{$('filename').textContent='First worksheet · up to 8 MB';columns.forEach(s=>s.replaceChildren())}
   $('results').hidden=!ready;showWarnings();
   if(ready){['filter','query','mode'].forEach((k,i)=>$(k).value=view[i]);render();$('list').scrollTop=pos}
   throw Error('Could not import. Previous worksheet kept. '+err.message)
  }
 });
 $('run').onclick=()=>task(()=>{const nextSS=$('nextSS').value.trim();
  if(nextSS&&(!/^[1-9]\d*$/.test(nextSS)||!Number.isSafeInteger(+nextSS)))throw Error('Enter a positive whole SS number or leave it blank.');
  if(!discard())return;
  choices={...choices,nextSS};return process()});
 $('correctRow').onclick=()=>task(()=>{
  if(!discard())return;
  const r=active.r,row=table.find(t=>t.number===r.row);
  if(map[2]===-1&&fields[2].value.trim()){
   const n=Math.max(...table.map(t=>t.length));
   table[0][n]='SS Plot';columns[2].add(new Option('SS Plot',n));columns[2].value=n;map[2]=n
  }
  if(fields[2].value.trim()!==r.raw[2]||fields[0].value.trim()!==r.raw[0])delete choices['ss:'+r.row];
  fields.forEach((field,i)=>{if(map[i]>=0)row[map[i]]=field.value.trim()});
  return process(r.row,null,true)
 });
 async function openLand(action,kind){
  if(!active||working)return;
  const {g,r,i}=active,ring=g.item?.parts[i]||g.ring;
  await checkpoint();
  const input=records(table,map).map(t=>{
   const match=rows.find(x=>x.r.row===t.row)?.r;
   return {...t,ss:match?.ss||t.ss,inferred:match?.inferred,original:source.rows.get(t.row),file:filename,source:source.id}
  });
  const ids=action==='mergeRS'?(g.mergeIds||[g.id]).join(', '):action==='merge'?g.rows.filter(x=>!x.neighbor).map(x=>x.ss).filter(Boolean).join(', '):kind==='RS'?g.id:r.ss;
  await opts.openStudio({kind,action,ids,scale,blueGroup,redGroup:$('rs').value,excel:{rows:input,nextSS:choices.nextSS,ring,rs:g.id},
   refresh:async()=>{changes=opts.changes;$('filter').value='All';await task(()=>process(r.row))}
  })
 }
 $('retainRS').onclick=()=>openLand('hold','RS');
 $('retainSS').onclick=()=>openLand('hold','SS');
 $('mergeRS').onclick=()=>openLand('mergeRS','RS');
 $('mergeSS').onclick=()=>openLand('merge','SS');
 $('overlay').onclick=()=>openLand('proposal','RS');
 $('studio').onclick=()=>openLand(null,'RS');
 function shown(){
  const s=$('query').value.trim().toLowerCase(),filter=$('filter').value;
  return rows.filter(({g,i,r})=>(!s||r.rs.includes(s)||r.ss.includes(s)||r.working?.includes(s))&&(filter==='All'||filter==='New SS'&&(r.surplus||r.unlabelled)||status(g,i)===filter))
 }
 function stats(){
  const data=[['RS merge groups',new Set(groups.filter(g=>g.mergeIds&&!g.mergedSS).map(g=>g.mergeIds.join(','))).size],['Retained',changes.land?.held?.length||0],['Review consolidation',groups.filter(g=>g.studioStatus==='Review consolidation').length],['RS plots',groups.length],['Excel rows',rows.filter(x=>!x.r.neighbor&&!x.r.surplus).length],['By Rakba',rows.filter(x=>x.r.inferred).length],['Neighbours',rows.filter(x=>x.r.neighbor).length],['Unique pairs',new Set(rows.filter(x=>x.r.ss&&x.r.rs).map(x=>JSON.stringify([x.r.rs,x.r.ss]))).size],['Missing Rakba',rows.filter(x=>!x.r.target||!x.r.parent).length],['Duplicates',rows.filter(x=>x.r.errors.some(e=>/Duplicate/.test(e)||!x.g.mergeIds&&/multiple/.test(e))).length],['RS unmatched',groups.filter(g=>!g.ring).length],['New SS',rows.filter(x=>x.r.surplus||x.r.unlabelled).length],['No blue',rows.filter(x=>!x.r.old&&!x.r.surplus&&!x.r.unlabelled).length],['Approved',rows.filter(x=>x.g.approved).length]];
  $('stats').replaceChildren(...data.map(([l,v])=>el('span',l+' · '+v)));
  const legacy=groups.filter(g=>g.legacy&&!g.approved&&g.item?.method==='Saved').length;
  $('convert').hidden=!legacy;$('convert').textContent='Convert green approvals ('+legacy+')';
  $('batch').disabled=!groups.some(g=>clean(g)&&!g.approved);
  $('workspace').disabled=!active?.g.ring&&!groups.some(g=>g.approved)
 }
 function repairs(g){
  return g.ring&&g.item&&!g.approved?inspectJoins(opts,blueGroup,g.ring):[]
 }
 $('join').onchange=()=>{
  active.g.skipJoins=!$('join').checked;
  active.g.checked.clear();render()
 };
 const buttons=new WeakMap();
 function render(reuse=false){
  schedule();const list=$('list'),pos=list.scrollTop,items=shown();
  if(reuse!==true||!list.children.length)list.replaceChildren();
  if(!items.includes(active))active=items[0];stats();
  let cursor=list.firstChild;
  for(const e of items){
   let b=reuse===true&&buttons.get(e);
   if(!b){
   const {g,i,r}=e;
   b=el('button','RS '+(r.rs||'?')+' → SS '+(r.ss||'?')+(r.working?' → '+r.working:''));
   b.append(el('small',(dec(r.target))+' dec · '+(r.surplus||r.unlabelled?'New SS · ':r.inferred?'By Rakba · ':r.neighbor?'Neighbour · ':'')+(g.checked.has(i)&&!g.approved?'Checked':status(g,i))));
   if(source.validation?.affected.has(r.row))b.append(el('small','⚠ Import · row '+r.row));
   b.onclick=()=>{active=e;render()};buttons.set(e,b)
   }
   if(b.getAttribute('aria-pressed')!==String(e===active))b.setAttribute('aria-pressed',String(e===active));
   if(b!==cursor&&b.parentNode===list){
    while(cursor&&cursor!==b){const next=cursor.nextSibling;cursor.remove();cursor=next}
   }
   if(b!==cursor)list.insertBefore(b,cursor);
   cursor=b.nextSibling
  }
  while(cursor){const next=cursor.nextSibling;cursor.remove();cursor=next}
  list.scrollTop=pos;
  if(!items.length)list.textContent='No matching plots';
  for(const k of ['.xm-center','.xm-right'])d.querySelector(k).hidden=!active;
  $('landInfo').textContent=active?.g.studioStatus||'';
  if(!active)return;
  const {g,i,r}=active,s=g.item?.stats[i];
  $('title').textContent='RS '+g.id+' → SS '+(r.ss||'?');
  $('metrics').replaceChildren();
  const share=balancedShare(g,i);
  for(const [l,v] of [['Row',r.row??'Map'],...(g.mergedSS&&f?[['Merged area',dec(g.mergedArea)]]:[]),...(r.working?[['Working SS',r.working]]:[]),['Source',!g.ring?'Awaiting RS':r.unlabelled?(r.old?'New SS · blue outline':'New SS · Excel share'):r.surplus?'New SS · surplus':r.neighbor?'Neighbour':r.inferred?'By Rakba':r.old?'Blue':'Generated proposal'],['RS Rakba',dec(r.parent)],...(g.available&&r.parent?[['RS difference',dec(g.available-r.parent)]]:[]),['RS on map',!g.ring?g.missing:!f?'Verify scale':dec(g.available)],[g.partial?'Excel subtotal':'SS total',dec(g.rows.filter(x=>!x.neighbor&&!x.surplus).reduce((n,x)=>n+(x.target||0),0))],[r.neighbor?'Blue reference':'SS target',dec(r.target)],['Blue area',r.old&&f?dec(area(r.old)*f):null],...(share!=null?[['Balanced share',dec(share)],['Proposal vs share',s?dec(s.actual-share):null]]:[]),['Green area',dec(s?.actual)],['Difference',dec(s?.delta)],['Deviation',s?dec(s.pct)+'%':null],['Overshoot',dec(s?.over)],['Status',s?.status||status(g,i)]]){
   const line=el('div',l);line.append(el('b',v??'—'));$('metrics').append(line)
  }
  const reasons=[...(r.surplus?['Proposed extra plot for the difference between measured RS and Excel RS Rakba.']:[]),...(r.inferred?['Suggested SS '+r.ss+' by area. Blue '+dec(r.before)+' dec, target '+dec(r.target)+' dec. Check location before approval.']:r.neighbor?['Adjoining plot from the map. Check its new shared boundary.']:[]),...r.errors,...g.errors,...g.warnings,...(!g.item&&!g.errors.length?[g.failure||'Check parent shape or label positions']:[])];
  if(g.mergedSS)reasons.splice(0,reasons.length,'Combined into SS '+g.mergedSS+'. Original RS records preserved.');
  else if(g.mergeIds)reasons.splice(0,reasons.length,'RS '+g.mergeIds.join(', ')+' share an SS number. Select Merge RS → 1 SS to review.');
  $('warnings').replaceChildren(...reasons.map(w=>el('div',w)));
  $('correct').hidden=!!(r.neighbor||r.surplus);$('correct').open=!g.mergeIds&&!g.mergedSS&&!!r.errors.length;fields.forEach((input,j)=>input.value=r.raw[j]);
  $('options').replaceChildren();
  if((r.inferred||r.manualMatch)&&r.old&&!g.approved){
   const pick=el('select','');pick.setAttribute('aria-label','Choose SS match');
   pick.add(new Option((r.manualMatch?'Selected':'Auto')+' · SS '+r.ss,''));
   for(const x of g.rows.filter(x=>x.old&&(x.neighbor||x.inferred||x.manualMatch)).sort((a,b)=>Math.abs(area(a.old)*f-r.target)-Math.abs(area(b.old)*f-r.target))){
    pick.add(new Option('Use SS '+x.ss+' · '+dec(area(x.old)*f)+' dec',x.ss))
   }
   pick.onchange=()=>task(()=>{
    if(!pick.value||!discard())return render();
    if(map[2]===-1){
     const n=Math.max(...table.map(t=>t.length));
     table[0][n]='SS Plot';columns[2].add(new Option('SS Plot',n));columns[2].value=n;map[2]=n
    }
    const entry=table.find(t=>t.number===r.row);entry[map[2]]=pick.value;entry.manualMatch=true;
    delete choices['ss:'+r.row];return process(r.row,null,true)
   });
   $('options').append(pick)
  }
  for(const [opts,k] of [[g.options,'rs:'+g.id],[r.options,'ss:'+r.row]]){
   if(!opts?.length||(opts.length<2&&!(opts===g.options&&g.errors.includes('Choose RS outline'))))continue;
   const s=el('select','');s.add(new Option('Choose '+k.slice(0,2).toUpperCase()+' outline',-1));
   opts.forEach((o,j)=>{const c=o.c||o;s.add(new Option('At '+Math.round(c.box.x)+', '+Math.round(c.box.y)+(f?' · '+dec(area(c.points)*f)+' dec':''),j))});
   s.value=choices[k]??-1;s.onchange=()=>task(()=>{if(!discard())return render();choices[k]=+s.value;return process(r.row,null,true)});$('options').append(s)
  }
  const deficit=r.parent-g.available;
  $('shortfall').hidden=!g.ring||!f||!(deficit>.005);
  $('shortfall').textContent='Short by '+dec(deficit)+' dec.'+(share!=null?' SS '+r.ss+' balanced share is '+dec(share)+' dec.':'')+' Excel values are unchanged.';
  $('split').hidden=g.rows.length<2||!!g.errors.length;
  const blocked=!!g.studioStatus||g.approved||!!g.locks.size;
  $('near').disabled=blocked||!g.rows.some(x=>x.old);
  $('try').disabled=blocked;$('bat').disabled=blocked;$('survey').disabled=blocked||!f||!g.ring;
  $('sizeTitle').textContent='SS '+r.ss+' · decimal';
  $('size').value=dec(s?.actual??r.target);
  $('feedback').textContent='';
  const metric=g.item?.metric||deviation(g,g.item);
  $('distance').textContent=metric?'Blue offset ≈ '+(metric.mean*scale).toFixed(2)+' m avg · '+(metric.peak*scale).toFixed(2)+' m peak':'';
  $('distance').title='Sampled distances between matching green and blue plot outlines across this RS.';
  $('alt').replaceChildren();
  if(!g.alts.includes(g.item))$('alt').add(new Option(g.item?.method||'No valid fit',-1));
  g.alts.forEach((it,j)=>$('alt').add(new Option((j+1)+' · '+it.method+(it.metric?' · '+(it.metric.mean*scale).toFixed(2)+' m':''),j)));
  $('alt').value=g.alts.indexOf(g.item);$('alt').disabled=g.approved||!!g.locks.size;
  $('undo').disabled=g.approved||!g.undo.length;$('redo').disabled=g.approved||!g.redo.length;
  $('regen').disabled=g.approved||!g.item||!!g.locks.size;
  $('editing').hidden=$('mode').value!=='Edit divisions'||!g.item||g.approved;
  $('lock').textContent=g.locking?'Done locking':'Lock sides';
  $('approve').disabled=!!g.studioStatus||!g.item||g.approved||g.checked.has(i);
  $('approve').textContent=g.studioStatus|| (g.approved?'Saved':g.checked.has(i)?'Checked':g.checked.size+1===g.rows.length?'Replace blue · RS '+g.id:'Check SS '+r.ss);
  $('next').disabled=items.indexOf(active)===items.length-1;$('prev').disabled=items.indexOf(active)===0;
  const h=$('history').querySelector('div');h.replaceChildren();
  for(const v of g.versions.slice().reverse()){
   const b=el('button','Restore · '+new Date(v.when).toLocaleString());
   b.disabled=!f||!!g.errors.length||!same(v.rows.map(x=>x.ss),g.rows.map(x=>x.ss));
   b.onclick=()=>{const item=check(g,v.parts,f);if(!item.ok)return say(item.reason);g.approved=false;change({...item,method:'Restored'})};h.append(b)
  }
  if(!h.childElementCount)h.textContent='No saved version';
  const marks=repairs(g),safe=marks.filter(m=>!m.blocked),held=marks.length-safe.length;
  $('joinBox').hidden=!marks.length;
  $('join').parentElement.hidden=!safe.length;
  $('join').checked=!g.skipJoins;
  $('joinInfo').textContent='Repair '+safe.length+' blue endpoint'+(safe.length===1?'':'s')+' on approval (teal circles).';
  $('joinWarning').textContent=held?' Check '+held+' orange marker'+(held===1?'':'s')+' manually. These ends stay unchanged.':'';
  preview(svg,g,i,$('mode').value,f,say,change,marks)
 }
 function change(item){
  const g=active.g;if(!item||g.approved)return;
  if(g.item)g.undo.push(g.item);
  g.dirty=true;g.item=item;g.redo=[];g.checked.clear();say('Draft changed. Check the areas before approval.');render()
 }
 for(const k of ['undo','redo'])$(k).onclick=()=>{
  const g=active.g;g[k==='undo'?'redo':'undo'].push(g.item);g.item=g[k].pop();g.checked.clear();g.locks.clear();render()
 };
 $('survey').onclick=async()=>{
  const {g}=active;
  try{
   const {openSurvey}=await import('./rakba-survey.js');
   if(active.g!==g||g.approved||g.locks.size||!d.open)return;
   openSurvey(g,scale,live().surveyUnits,item=>{
    if(active.g!==g||g.approved||g.locks.size||page!==live().page||changes!==bm.changes)throw Error('Map changed. Reopen Excel Mapping.');
    g.alts=[item,...g.alts.slice(0,9)];$('mode').value='Compare';$('filter').value='All';change(item)
   })
  }catch(error){say(error.message)}
 };
 $('bat').onclick=()=>{
  $('controls').hidden=!$('controls').hidden;
  $('bat').textContent=$('controls').hidden?'Quick split ▾':'Quick split ▴'
 };
 $('method').onchange=()=>$('sizeWrap').hidden=$('method').value!=='Set area';
 $('direction').onchange=()=>$('angleWrap').hidden=$('direction').value!=='custom';
 function split(near){
  const {g,i}=active;
  if(g.approved||g.locks.size)return;
  const mode=near?'Closest blue':$('method').value;
  const direction=near?'':$('direction').value;
  const angle=direction==='custom'?$('angle').valueAsNumber:direction===''?undefined:+direction;
  try{
   if(direction&&!Number.isFinite(angle))throw Error('Enter a cut angle.');
   const list=batwara(g,f,mode,angle,i,$('size').valueAsNumber);
   g.alts=list;$('mode').value='Compare';$('filter').value='All';change(list[0]);
   $('feedback').textContent=near?'Lowest average blue offset among tested valid splits. Check Rakba before applying.':'Preview only. Check the areas or undo to restore the previous split.'
  }catch(error){$('feedback').textContent=error.message}
 }
 $('near').onclick=()=>split(true);$('try').onclick=()=>split(false);
 $('regen').onclick=()=>task(()=>{
  const g=active.g;g.alts=generate(g,f);change(g.alts[0])
 });
 $('lock').onclick=()=>{active.g.locking=!active.g.locking;render()};
 $('alt').onchange=()=>change(active.g.alts[+$('alt').value]);
 $('mode').onchange=render;$('query').oninput=render;$('filter').onchange=render;
 function go(n){
  const a=shown();active=a[a.indexOf(active)+n]||active;render();
  $('list').querySelector('[aria-pressed=true]')?.scrollIntoView({block:'nearest'})
 }
 $('next').onclick=()=>go(1);$('prev').onclick=()=>go(-1);
 async function approve(list,joins=[]){
  if(list.some(g=>g.studioStatus))throw Error('Use Plot Studio to review retained or consolidated plots.');
  if(page!==live().page||bm.changes!==changes)throw Error('The map changed. Reload this worksheet.');
  const updates=list.map(g=>{
   verifyGreen(g,f,bm);
   return snapshot(g,f,meta)
  });
  if(blueGroup!==$('ss').value||JSON.parse(project)[2]!==$('rs').value)throw Error('Layer selection changed. Recalculate first.');
  const {next,count}=blueEdit(opts,blueGroup,updates,joins);
  const apply=live().prepareRakba(updates,scale,list.flatMap(g=>g.versions));
  if((await loadHistory(db,project)).length!==history.length)throw Error('Approvals changed in another tab. Recalculate first.');
  if(page!==live().page||bm.changes!==changes)throw Error('Map changed. Recalculate first.');
  await opts.applyBlue(next,blueGroup);
  changes=next;apply();
  list.forEach((g,i)=>{g.approved=true;g.legacy=false;g.versions.push(updates[i])});
  try{history=await saveHistory(db,project,history,updates)}
  catch(e){say('Blue lines saved but approval history could not be recorded. '+e.message);return}
  say('Updated '+list.length+' RS groups and trimmed '+count+' blue paths. '+(joins.length?'Repaired '+joins.length+' endpoints. ':'')+'Use PDF Undo to reverse this edit.')
 }
 $('approve').onclick=()=>task(async()=>{
  const {g,i}=active;
  if(g.checked.size+1===g.rows.length){
   const shortfall=g.rows[0].parent-g.available>.005?'RS shortfall '+dec(g.rows[0].parent-g.available)+' decimal. ':'';
   const marks=repairs(g),joins=marks.filter(m=>!m.blocked&&!g.skipJoins);
   const report=marks.length?'Repair '+joins.length+' nearby blue ends. Leave '+(marks.length-joins.length)+' unchanged. ':'';
   if((!clean(g)||marks.length)&&!confirm(shortfall+report+'Approve all reviewed SS plots under RS '+g.id+'? Check locations, area differences and common land.'))return;
   await approve([g],joins)
  }else say('Plot checked. Review the other SS plots under RS '+g.id+' to save the group.');
  g.checked.add(i);
  active=afterReview(rows,active);
  if(!shown().includes(active)){$('filter').value='All';$('query').value=''}
  render();reveal();await checkpoint()
 });
 $('convert').onclick=()=>task(async()=>{
  const list=groups.filter(g=>g.legacy&&!g.approved&&g.item?.method==='Saved');
  if(!list.length||!confirm('Replace blue lines inside '+list.length+' previously approved RS boundaries and remove their unchanged Excel overlays?'))return;
  await approve(list);render()
 });
 $('batch').onclick=()=>task(async()=>{
  const ready=groups.filter(g=>clean(g)&&!g.approved);
  const list=ready.filter(g=>!repairs(g).length);
  if(!list.length)return say('Review the marked boundary connections individually before replacing blue lines.');
  if(!confirm('Replace blue linework inside '+list.length+' RS groups across this worksheet? '+(ready.length-list.length)+' groups with endpoint markers are reserved for individual review. Only matched records without warnings and with differences under 0.99 decimal qualify.'))return;
  await approve(list);render()
 });
 $('workspace').onclick=()=>{
  const points=active?.g.ring||groups.filter(g=>g.approved).flatMap(g=>g.item.parts.flat());
  hide();opts.showMap(points)
 };
 const surveyCache={};
 $('audit').onclick=()=>task(async()=>{
  if(page!==live().page||bm.changes!==changes||blueGroup!==$('ss').value||JSON.parse(project)[2]!==$('rs').value)throw Error('The map or layers changed. Recalculate first.');
  schedule();
  const {startSurvey}=await import('./survey-check.js');
  const lock=limits(bm);
  startSurvey(opts,blueGroup,groups,lock.mauja?lock.map:null,f,meta,sheets=>save('Survey-check.xlsx',book(sheets)),points=>{hide();opts.showMap(points)},surveyCache);
  say('')
 });
 $('report').onclick=()=>task(()=>{
  const results=[['Source row',...headings,'RS measured','SS before','Green','Difference','Deviation %','Overshoot','Source','Decision','Warnings','Balanced share (dec)','Proposal minus share (dec)','Batwara method','RS mean blue offset (m)','Working SS']];
  const offsets=new Map();
  for(const {g,r,i} of rows){
   const s=g.item?.stats[i],share=balancedShare(g,i);
   if(!offsets.has(g))offsets.set(g,g.item?.metric||deviation(g,g.item));
   const metric=offsets.get(g);
   results.push([r.row,r.rs,r.parent,r.ss,r.target,f?dec(g.available):null,f&&r.old?dec(area(r.old)*f):null,dec(s?.actual),dec(s?.delta),dec(s?.pct),dec(s?.over),r.unlabelled?(r.old?'New SS · blue outline':'New SS · Excel share'):r.surplus?'New SS · surplus':r.neighbor?'Neighbour':r.inferred?'By Rakba':r.old?'Blue':'Missing blue',status(g,i),[...r.errors,...g.errors,...g.warnings,g.item?'':g.failure].filter(Boolean).join(' · '),dec(share),share!=null&&s?dec(s.actual-share):null,g.item?.method||'',metric?dec(metric.mean*scale):null,r.working||r.ss])
  }
  save('Rakba-review.xlsx',book([{name:'Plot review',rows:results},{name:'Source',rows:[['File',filename],['Metres per pixel',scale||'Unverified'],['Source row',...headings],...rows.filter(x=>!x.r.neighbor&&!x.r.surplus).map(({r})=>[r.row,...map.map(i=>r.original?.[i]||'')])]},{name:'Approval log',rows:[['RS','Approved','File','Method','Operator'],...history.map(h=>[h.id,h.when,h.filename,h.method,h.operator])]}]))
 });
 async function exportAdjustmentNow(){
  await downloadMapAdjustment(page,[],live,message=>{$('adjustmentStatus').textContent=message;say(message)},$('changedOnly').checked)
 }
 $('adjustment').onclick=()=>task(exportAdjustmentNow);
 function hide(){
  if(working||!d.open)return;
  scroll=d.scrollTop;priorView={scale:live().scale,objects:opts.objects};
  checkpoint();d.close();
  if(ready)opts.button.textContent='Resume Excel'
 }
 function flush(){if(ready&&d.open)checkpoint()}
 function background(){if(document.hidden)flush()}
 d.onkeydown=e=>e.stopPropagation();d.oncancel=e=>{e.preventDefault();hide()};
 $('close').onclick=hide;
 $('list').onscroll=schedule;
 svg.addEventListener('pointerdown',schedule);
 window.addEventListener('pagehide',flush);
 document.addEventListener('visibilitychange',background);
 document.body.append(d);d.showModal();task(restore);
 return {
  resume(){
   if(d.open)return true;
   if(!ready||changes!==opts.changes||priorView?.objects!==opts.objects||priorView.scale!==live().scale)return false;
   d.showModal();d.scrollTop=scroll;reveal();return true
  },
  dispose(){
   flush();retired=true;clearTimeout(timer);
   window.removeEventListener('pagehide',flush);
   document.removeEventListener('visibilitychange',background);
   saving.finally(()=>db?.close());d.remove()
  }
 }
}
