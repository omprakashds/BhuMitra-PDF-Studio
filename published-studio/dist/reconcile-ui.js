import {desktopGuidance} from './desktop-guidance.js';
import {indexLayer,numbers} from './parcel-align.js';
import {classify,category,eligible,outcome,review,report} from './reconcile.js';
import {area} from './pdf-objects.js';
import {bounds} from './print-boundary.js';
import {r as workbook} from './_next/static/chunks/colourNames-BoETVYye.js';

const sessions=new WeakMap();
function save(name,blob){
 const a=document.createElement('a');a.download='BhuMitra-'+name;
 a.href=URL.createObjectURL(blob);a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000)
}
export function reconcileUI(options){
 const {objects,refs,names,bm,vp,scale,changes,allowed,focus}=options;
 const d=document.createElement('dialog');
 d.className='studio-dialog rs-work';
 d.innerHTML=`<header><h2>RS → SS reconciliation</h2><button data-k="close">Close</button></header>
 <p>Keep verified RS boundaries and retain current SS divisions. Work in a separate draft. The source PDF stays unchanged.</p>
 <div class="rs-tools"><label>RS · red<select data-k="rs"></select></label><label>SS · blue<select data-k="ss"></select></label>
 <label>Mode<select data-k="mode"><option>Conservative</option><option selected>Balanced</option><option>Manual</option></select></label>
 <button class="primary" data-k="scan">Review sheet</button></div>
 <p data-k="help"></p><output role="status" data-k="status"></output>
 <div data-k="body" hidden>
 <div data-k="stats" class="rs-stats"></div>
 <div class="rs-grid"><div>
 <div class="rs-tools"><input data-k="query" placeholder="RS or SS numbers" aria-label="Filter plot numbers"><select data-k="filter" aria-label="Category"><option>All</option><option>One to one</option><option>Unchanged</option><option>Subdivision</option><option>Check division</option><option>Merger</option><option>Conflict</option><option>Development</option><option>Keep SS</option><option>Ready</option><option>Held</option></select></div>
 <label><input type="checkbox" data-k="all"> Select one-to-one matches in view</label>
 <section data-k="list"></section></div>
 <article data-k="detail"><header><b data-k="title"></b><button data-k="locate">Show on map</button></header>
 <svg viewBox="0 0 410 216" role="img" aria-label="Plot comparison"></svg>
 <div class="rs-key"><b>RS target</b> · <b>SS now</b> · <b>Draft</b></div>
 <div data-k="info"></div><div data-k="areas" class="rs-areas"></div>
 <div class="rs-tools"><select aria-label="Plot decision" data-k="decision"><option value="">Review match</option><option>Keep SS</option><option>Development</option></select><input data-k="note" maxlength="240" placeholder="Survey note" aria-label="Survey note"></div>
 <label><input type="checkbox" data-k="choose"> Use RS boundary and keep SS divisions</label></article></div>
 <label><input type="checkbox" data-k="share"> Allow shared corners to move on skipped plots. Protected plots stay fixed.</label>
 <details hidden data-k="near"><summary></summary><div></div></details>
 <strong data-k="summary"></strong>
 <small>Green shows the draft. Selections and notes are temporary. Export before closing the page. Confirm the scale, labels and site conditions before use. Development and conflict layers mark RS areas for review. Reopen the layered PDF in Edit PDF to adjust the corrected SS layer.</small>
 <footer><button data-k="excel">Excel report</button><button data-k="single">SS draft PDF</button><button data-k="stack" class="primary">Layered PDF</button></footer></div>`;
 desktopGuidance(d,'The RS/SS table combines plot names, categories and review decisions. A wider screen makes comparisons and filtering easier; check each decision before applying it.','RS/SS तालिका में प्लॉट नाम, श्रेणियाँ और समीक्षा निर्णय साथ दिखते हैं। बड़ी स्क्रीन पर तुलना और फ़िल्टर आसान हैं; लागू करने से पहले हर निर्णय जाँचें।');
 const $=k=>d.querySelector('[data-k="'+k+'"]'),svg=d.querySelector('svg'),mode=()=>$('mode').value;
 let red,blue,rows=[],active,plan,timer,scanning=false,working=false;
 const fileButtons=['excel','single','stack'];
 const disable=value=>fileButtons.forEach(k=>$(k).disabled=value);
 for(const [k,list] of [['rs',refs.red],['ss',refs.blue]]){
  for(const g of new Set(list.map(e=>e.o.group)))$(k).add(new Option(names.get(g)||g,g));
 }
 function help(){
  $('help').textContent=({Conservative:'Only one-to-one matches within 5% area change and a small corner shift qualify.',Balanced:'Selects close one-to-one matches. Review each subdivision and larger adjustment before including it.',Manual:'Start with no selections. Inspect each candidate and choose corrections individually.'})[mode()]
 }
 function notice(s){$('status').textContent=s}
 function reset(){
  clearTimeout(timer);rows=[];plan=null;active=null;$('body').hidden=true;$('share').checked=false;
  $('query').value='';$('filter').value='All';notice('');help();
  const valid=$('rs').value&&$('ss').value&&$('rs').value!==$('ss').value&&$('ss').value!=='base';
  $('scan').disabled=!valid;
  if(!valid)notice('Show separate red RS and blue SS vector layers in Layers, then reopen RS → SS.')
 }
 const cacheKey=r=>[red.group,blue.group,r.id].join('|');
 if(!sessions.has(changes))sessions.set(changes,new Map());
 const memory=sessions.get(changes);
 function remember(r){memory.set(cacheKey(r),{keep:r.keep,note:r.note,chosen:r.chosen,mode:mode()})}
 function defaults(){
  for(const r of rows){
   const s=memory.get(cacheKey(r));
   r.chosen=eligible(r,mode())&&(s?.mode===mode()&&mode()!=='Manual'?s.chosen:mode()!=='Manual'&&r.high)
  }
  $('share').checked=false;update()
 }
 function shown(){
  const ids=new Set(numbers($('query').value)),f=$('filter').value;
  return rows.filter(r=>(!ids.size||ids.has(r.id)||r.blueLabels?.some(l=>ids.has(l.value)))&&(f==='All'||category(r)===f||f==='Held'&&plan?.issues.has(r)||f==='Ready'&&plan?.accepted.has(r)))
 }
 function select(r,v){r.chosen=v;remember(r);active=r;update()}
 function renderList(){
  const list=$('list'),scroll=list.scrollTop,items=shown(),valid=items.filter(r=>eligible(r,mode())&&!r.parts);
  list.replaceChildren();
  $('all').disabled=!valid.length||mode()==='Manual';
  $('all').checked=!!valid.length&&valid.every(r=>r.chosen);
  $('all').indeterminate=!$('all').checked&&valid.some(r=>r.chosen);
  if(!items.length)list.textContent='No matching plots';
  if(!items.includes(active))active=items.find(r=>r.moves)||items[0];
  for(const r of items){
   const el=document.createElement('div'),b=document.createElement('button'),c=document.createElement('input'),sub=document.createElement('small');
   c.type='checkbox';c.checked=r.chosen;c.disabled=!eligible(r,mode());c.setAttribute('aria-label','Include RS '+r.id);
   c.onchange=()=>select(r,c.checked);
   b.textContent='RS '+r.id+' · '+category(r);
   sub.textContent=plan?.issues.has(r)?'Held':plan?.accepted.has(r)?'Ready':r.keep?'Protected':r.high?'Close match':r.moves?'Review':'';
   b.append(sub);b.setAttribute('aria-pressed',String(active===r));
   b.onclick=()=>{active=r;renderList();detail()};
   el.append(c,b);list.append(el)
  }
  list.scrollTop=scroll
 }
 function detail(){
  $('detail').hidden=!active;if(!active)return;
  const r=active,labels=r.blueLabels||[],unit=scale>0?' m²':' px²';
  $('title').textContent='RS '+r.id+' · SS '+(labels.map(l=>l.value).join(', ')||'—');
  $('decision').value=r.keep||'';$('note').value=r.note||'';
  $('choose').disabled=!eligible(r,mode());$('choose').checked=r.chosen;
  $('locate').disabled=!r.label;
  $('info').textContent=(plan?outcome(r,plan):r.status)+(r.parts?' · Confirm all divisions':r.moves&&!r.high?' · Check displacement':'')+(r.shift?' · Max move '+((plan?.ready.find(p=>(p.original||p)===r)?.shift||r.shift)*(scale||1)).toFixed(2)+(scale?' m':' px'):'');
  const amount=ps=>(area(ps)*(scale||1)**2).toFixed(2);
  $('areas').replaceChildren();svg.replaceChildren();
  $('decision').disabled=!r.red;
  if(!r.red)return;
  const box=bounds([...r.red,...(r.blue||[])]),z=Math.min(368/box.width,184/box.height);
  const x=p=>205+z*(p.x-box.x-box.width/2),y=p=>108+z*(p.y-box.y-box.height/2);
  function path(ps,ink,dash='',closed=true){
   const e=document.createElementNS(svg.namespaceURI,'path');
   e.setAttribute('d',ps.map((p,i)=>(i?'L':'M')+x(p)+' '+y(p)).join(' ')+(closed?'Z':''));
   e.setAttribute('stroke',ink);e.setAttribute('stroke-width',ink==='#c1cce4'?'1':'2');
   e.setAttribute('stroke-dasharray',dash||'none');e.setAttribute('fill','none');svg.append(e)
  }
  for(const ps of r.context||[])path(ps,'#c1cce4','',false);
  path(r.red,'#c4283e');
  const ps=r.parts||(r.blue?[r.blue]:[]);
  const add=text=>{const e=document.createElement('div');e.textContent=text;$('areas').append(e)};
  add('RS area '+amount(r.red)+unit);
  for(const [i,p] of ps.entries()){
   const after=plan?plan.project(p):p;
   path(p,'#235bd4','5 4');
   if(plan)path(after,'#008469','8 5');
   add('SS '+(r.parts?labels[i].value:labels.map(l=>l.value).join(', '))+' · '+amount(p)+' → '+amount(after)+unit+' ('+((area(after)-area(p))*(scale||1)**2).toFixed(2)+')')
  }
  for(const l of labels){
   const t=document.createElementNS(svg.namespaceURI,'text');t.textContent=l.value;t.setAttribute('x',x(l));t.setAttribute('y',y(l));t.setAttribute('text-anchor','middle');t.setAttribute('fill','#183679');svg.append(t)
  }
 }
 function update(){
  clearTimeout(timer);disable(true);plan=null;notice('');$('near').hidden=true;
  $('summary').textContent='Checking shared edges and plot areas…';
  const counts=['One to one','Unchanged','Subdivision','Check division','Merger','Development','Conflict','Keep SS'];
  $('stats').replaceChildren();
  for(const k of counts){
   const n=rows.filter(r=>category(r)===k).length;if(!n)continue;
   const b=document.createElement('button');b.textContent=k+' · '+n;b.onclick=()=>{$('filter').value=k;$('query').value='';filter()};$('stats').append(b)
  }
  timer=setTimeout(()=>{
   try{
    plan=review(rows,blue,changes,vp,allowed,$('share').checked);
    const ids=$('share').checked?plan.neighbours:plan.blocked;
    $('near').hidden=!ids.length;
    $('near').querySelector('summary').textContent=ids.length+' skipped neighbours '+($('share').checked?'may move':'blocking corrections');
    $('near').querySelector('div').textContent=ids.join(', ');
    $('summary').textContent=red.labels.length+' RS labels · '+blue.labels.length+' SS labels · '+plan.ready.length+' ready · '+plan.issues.size+' held · '+(rows.length-plan.ready.length-plan.issues.size)+' retained';
    if(!plan.ready.length){
     notice(plan.blocked.length?'No corrections yet. Review skipped neighbours below before allowing shared corners to move.':plan.issues.size?'No corrections passed. Filter by Held to review the reasons.':'No corrections selected. Choose a match to preview it.')
    }
    renderList();detail();disable(false)
   }catch(e){notice(e.message);$('summary').textContent='Draft unavailable'}
  },65)
 }
 function filter(){renderList();detail()}
 $('scan').onclick=async()=>{
  if(scanning)return;
  reset();scanning=true;
  for(const k of ['scan','mode','rs','ss'])$(k).disabled=true;
  try{
   notice('Reading plot outlines…');await new Promise(r=>setTimeout(r,30));
   const idx=(k,t)=>indexLayer(objects,refs,names,bm,vp,$(k).value,t);
   red=idx('rs','red');blue=idx('ss','blue');
   if(blue.locked)throw Error('The SS layer is locked. Unlock it in Layers to review corrections.');
   if(!red.labels.length||!blue.labels.length)throw Error('Both surveys need readable vector plot numbers. Show their label layers.');
   const ids=[...new Set(red.labels.map(l=>l.value))].sort((a,b)=>a.localeCompare(b,'en',{numeric:true}));
   for(const [i,id] of ids.entries()){
    if(!d.open)return;
    if(i%25===0){notice('Checking RS '+(i+1)+' of '+ids.length);await new Promise(r=>setTimeout(r,0))}
    const r=classify(id,red,blue),s=memory.get(cacheKey(r));r.keep=s?.keep;r.note=s?.note;rows.push(r)
   }
   $('body').hidden=false;defaults()
  }catch(e){notice(e.message)}
  finally{scanning=false;for(const k of ['scan','mode','rs','ss'])$(k).disabled=false}
 };
 $('rs').onchange=$('ss').onchange=reset;
 $('mode').onchange=()=>{help();if(rows.length)defaults()};
 $('query').oninput=$('filter').onchange=filter;
 $('choose').onchange=()=>select(active,$('choose').checked);
 $('share').onchange=update;
 $('all').onchange=()=>{for(const r of shown())if(!r.parts&&eligible(r,mode())){r.chosen=$('all').checked;remember(r)}update()};
 $('decision').onchange=()=>{active.keep=$('decision').value;select(active,false)};
 $('note').oninput=()=>{active.note=$('note').value;remember(active)};
 $('locate').onclick=()=>{d.close();focus(active)};
 $('close').onclick=()=>d.close();
 d.onkeydown=e=>e.stopPropagation();
 for(const k of fileButtons)$(k).onclick=async()=>{
  if(!plan||working)return;
  if(k==='excel'){
   try{save('RS-SS.xlsx',workbook(report(rows,plan,scale,red,blue,mode())));notice('Excel report prepared.')}
   catch(e){notice('Excel export failed. '+e.message)}
   return
  }
  if(!plan.ready.length&&!window.confirm('No corrections passed. Export the retained SS geometry without alignment?'))return;
  working=true;disable(true);notice('Preparing vector PDF…');$('body').inert=true;
  for(const id of ['scan','rs','ss','mode'])$(id).disabled=true;
  try{
   const {exportDraft}=await import('./reconcile-pdf.js');
   const bytes=await exportDraft(options,red,blue,rows,plan,k==='stack');
   save(k==='stack'?'RS-SS-layers.pdf':'SS-draft.pdf',new Blob([bytes],{type:'application/pdf'}));notice('PDF prepared with '+plan.ready.length+' corrections. Source unchanged.')
  }catch(e){notice(e.message)}
  finally{working=false;disable(false);$('body').inert=false;for(const id of ['scan','rs','ss','mode'])$(id).disabled=false}
 };
 d.onclose=()=>{clearTimeout(timer);d.remove()};
 reset();document.body.append(d);d.showModal()
}
