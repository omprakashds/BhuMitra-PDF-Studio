import {desktopGuidance} from './desktop-guidance.js';

// Preferences are independent of geometry history. Undo cannot unlock a layer.
export const styled=s=>!!s&&(s.opacity<100||s.width>0||!!s.ink);
// A reference is identified by the PDF layer family, never by stroke colour.
export const referenceName=name=>/^cs[\s_-]*merge(?:\s*[-_]\s*default)?(?:\s*\(red\))?$/i.test(String(name||'').trim());
export function protectReferences(bm,config,layers=[]){
 const ids=bm.referenceIds??=new Set();
 const add=id=>{if(id&&id!=='base')ids.add(id)};
 for(const [id,g] of config||[])if(referenceName(g?.name??g))add(id);
 function walk(order,parent=false){
  for(const entry of order||[]){
   if(typeof entry==='string'){if(parent)add(entry)}
   else if(entry?.order)walk(entry.order,parent||referenceName(entry.name))
  }
 }
 walk(config?.getOrder?.());
 for(const group of layers)if(referenceName(group.name))group.ids.forEach(add);
 bm.styles??={};
 for(const id of ids)bm.styles[id]={...bm.styles[id],lock:!bm.referenceUnlocked};
}
export function storedStyles(styles,ids){
 const saved={...styles};
 for(const id of ids||[])saved[id]={...saved[id],lock:true};
 return saved
}
function confirmReferenceUnlock(){
 const d=document.createElement('dialog');d.className='studio-dialog layer-panel';
 d.innerHTML='<h2>Unlock CS_Merge for this session?</h2><p>This reference contains original RS boundaries and labels. Edits can affect area measurements, alignment and comparisons. Saved edits remain when the map reopens locked.</p><footer><button autofocus>Keep locked</button><button>Unlock for this session</button></footer>';
 const [no,yes]=d.querySelectorAll('button');
 no.onclick=()=>d.close();yes.onclick=()=>d.close('yes');
 document.body.append(d);
 return new Promise(resolve=>{
  d.onclose=()=>{d.remove();resolve(d.returnValue==='yes')};
  d.showModal()
 })
}
export function lockedChange(prev,next,styles={}){
 const ids=new Set(Object.keys(styles).filter(id=>styles[id]?.lock));
 if(!ids.size)return false;
 const locked=group=>ids.has(group)||!!group?.includes(',')&&group.split(',').some(id=>ids.has(id));
 const from=k=>locked(k?.split('/')[1]);
 function subset(d){
  const copies=(d.copies||[]).filter(c=>from(c.source)||locked(c.draw?.group)||locked(c.group));
  const labels=(d.labels||[]).filter(l=>locked(l.group));
  const patches=Object.keys(d).filter(k=>from(k)).sort().map(k=>[k,d[k]]);
  return JSON.stringify([patches,copies.map(c=>[c,d[c.key]]),labels.map(l=>[l,d[l.key]])])
 }
 return subset(prev)!==subset(next)
}
export function manageLayers({bm,names,layers,hidden,active,apply}){
 const dlg=document.createElement('dialog');
 dlg.className='studio-dialog layer-panel';
 dlg.innerHTML=`<h2>PDF layers</h2><p>Show controls the workspace. Print sets the default export selection. Lock protects PDF geometry and labels.</p><div class="layer-actions"><button>Show all</button><button>Isolate active</button><button>Print visible</button></div><div class="layer-grid"></div><p>Opacity affects vector lines and text. Line width and ink override strokes. Leave mm blank for the original weight. The B&amp;W view can hide ink colours.</p><output role="status"></output><footer><button>Cancel</button><button class="primary">Apply layers</button></footer>`;
 desktopGuidance(dlg,'When a PDF has many layers, comparing visibility, print selection, locks and styles is easier on a wider screen. Mobile works, with more scrolling.','PDF में कई लेयर हों तो दृश्यता, प्रिंट चयन, लॉक और शैली की तुलना बड़ी स्क्रीन पर आसान है। मोबाइल पर भी काम होगा, पर स्क्रॉल अधिक करना पड़ेगा।');
 const [all,solo,print,cancel,ok]=dlg.querySelectorAll('button'),rows=[];
 const grid=dlg.querySelector('.layer-grid'),msg=dlg.querySelector('output');
 protectReferences(bm,names,layers);
 const options=bm.styles;
 const references=bm.referenceIds;
 function referenceStatus(locked){
  for(const r of rows)if(references.has(r.id)){
   r.lock.checked=locked;
   r.status.textContent=locked?'🔒 Reference Layer – Locked':'Reference · unlocked for this session'
  }
 }
 for(const [id,name] of names){
  const row=document.createElement('section'),s=options[id]||{},group=layers.find(l=>l.ids.includes(id));
  row.innerHTML=`<div class="layer-title"><b></b><small></small><button>Reset style</button></div>
   <div class="layer-switch"><label><input type="checkbox">Show</label><label><input type="checkbox">Lock</label><label><input type="checkbox">Print</label></div>
   <div class="layer-values"><label>Opacity <input type="range" min="5" max="100" step="5"><span></span></label>
   <label>Line mm <input type="number" min="0.01" max="10" step="0.01" placeholder="PDF"></label>
   <label><input type="checkbox">Ink <input type="color"></label></div>`;
  const [show,lock,include,opacity,width,custom,ink]=row.querySelectorAll('input');
  row.querySelector('b').textContent=name;
  row.querySelector('small').textContent=active===id?'Active':'';
  if(active===id)row.classList.add('current');
  show.checked=!group||!hidden.includes(group.key);show.disabled=!group;
  if(!group)show.parentElement.title='Visibility follows the page for ungrouped content.';
  lock.checked=!!s.lock;include.checked=s.print??show.checked;
  const preview=()=>row.querySelector('span').textContent=opacity.value+'%';
  const load=o=>{opacity.value=o.opacity??100;width.value=o.width||'';custom.checked=!!o.ink;ink.value=o.ink||group?.color||'#161616';preview()};
  load(s);ink.oninput=()=>custom.checked=true;opacity.oninput=preview;row.querySelector('button').onclick=()=>load({});
  show.onchange=()=>{for(const r of rows)if(r.group===group)r.show.checked=show.checked};
  const survey=document.createElement('select');
  survey.setAttribute('aria-label','Editing survey for '+name);
  for(const key of ['','SS','RS','CS','Other'])survey.add(new Option(key||'Auto',key));
  survey.value=references.has(id)?'RS':s.survey||'';survey.disabled=references.has(id);
  const field=document.createElement('label');field.append('Editing survey ',survey);row.append(field);
  rows.push({group,id,show,include,lock,width,opacity,custom,ink,survey,status:row.querySelector('small')});grid.append(row);
  if(references.has(id))lock.onchange=async()=>{
   if(lock.checked)return referenceStatus(true);
   referenceStatus(true);
   if(await confirmReferenceUnlock())referenceStatus(false)
  }
 }
 referenceStatus(!bm.referenceUnlocked);
 all.onclick=()=>rows.forEach(r=>r.show.checked=true);
 solo.disabled=!rows.some(r=>r.id===active&&r.group);
 solo.onclick=()=>rows.forEach(r=>r.show.checked=!r.group||r.group.ids.includes(active));
 print.onclick=()=>rows.forEach(r=>r.include.checked=r.show.checked);
 cancel.onclick=()=>dlg.close();
 ok.onclick=()=>{
  const hide=layers.filter(g=>rows.some(r=>r.group===g&&!r.show.checked)).map(l=>l.key);
  if(layers.length&&hide.length===layers.length){msg.textContent='Keep one map layer visible.';return}
  const styles={...options};
  for(const r of rows){
   if(!r.width.reportValidity())return;
   styles[r.id]={survey:r.survey.value,lock:r.lock.checked,print:r.include.checked,opacity:+r.opacity.value,width:+r.width.value,ink:r.custom.checked?r.ink.value:null}
  }
  try{localStorage.setItem(bm.key+':styles',JSON.stringify(storedStyles(styles,references)))}catch{msg.textContent='Unable to save settings. Check device storage.';return}
  const reference=rows.find(r=>references.has(r.id));
  if(reference)bm.referenceUnlocked=!reference.lock.checked;
  bm.styles=styles;apply(hide);dlg.close()
 };
 dlg.onclose=()=>dlg.remove();document.body.append(dlg);dlg.showModal()
}
export function applyPaint(g,style,method,draw){
 if(!styled(style))return draw();
 const ctx=g.ctx,c=g.current,sa=c.strokeAlpha,fa=c.fillAlpha,w=c.lineWidth,alpha=(style.opacity??100)/100;
 const old=[ctx.globalAlpha,ctx.strokeStyle,ctx.lineWidth];
 try{
  c.strokeAlpha=sa*alpha;c.fillAlpha=fa*alpha;ctx.globalAlpha*=alpha;
  if(method==='stroke'){
   if(style.ink)ctx.strokeStyle=style.ink;
   if(style.width)c.lineWidth=ctx.lineWidth=style.width*72/25.4/(ctx.bmUnit||1)
  }
  return draw()
 }finally{
  c.strokeAlpha=sa;c.fillAlpha=fa;c.lineWidth=w;
  [ctx.globalAlpha,ctx.strokeStyle,ctx.lineWidth]=old
 }
}

// Classify visible objects without rewriting the PDF's optional content groups.
// Layer colours chosen for printing must never change the inferred survey.
export const layerFamily=name=>String(name||'').trim().toLowerCase()
 .replace(/(?:[\s_-]+(?:default|plot[\s_-]+numbers?|labels?|boundaries|geometry|text|numbers?))+$/i,'').trim();

export function surveyRole(name,style,ink,reference=false){
 if(reference||referenceName(name))return 'RS';
 if(style?.survey)return style.survey;
 // Original ink separates the two surveys in a flattened OCG. A display
 // override is never a survey assignment. Named layers can also be black.
 if(/^#[0-9a-f]{6}$/i.test(ink)){
  const [r,g,b]=ink.slice(1).match(/../g).map(v=>parseInt(v,16));
  if(b>Math.max(r,g)+20)return 'SS';
  if(r>Math.max(g,b)+20)return 'RS'
 }
 const n=String(name||'').toLowerCase().replace(/[_-]/g,' ');
 const ss=/\b(?:blue|ss|kistwar|kishtwar|khanapuri|kp)\b|नील/.test(n);
 const rs=/\b(?:red|rs)\b|लाल/.test(n);
 if(ss&&rs)return '';
 if(ss)return 'SS';
 if(rs)return 'RS';
 return /\bcs\b/.test(n)?'CS':''
}
// New strokes inherit their source survey even when the active pen is
// black or recoloured. Never collapse a mixed red/blue PDF into one role.
export function objectSurvey(objects,names,styles={},references){
 const native=new Map(),families=new Map();
 const family=id=>layerFamily(names.get(id)||id);
 const survey=(id,ink)=>surveyRole(names.get(id),styles[id],ink,references?.has(id));
 for(const o of objects){
  if(o.removed||o.draw||o.type!=='line'||o.filled)continue;
  const role=survey(o.group,o.ink);
  if(!role)continue;
  for(const [map,key] of [[families,family(o.group)],[native,o.group]]){
   if(!map.has(key))map.set(key,new Set());
   map.get(key).add(role)
  }
 }
 return o=>{
  const group=o.group,own=native.get(group);
  const set=own||(o.type==='text'?families.get(family(group)):null);
  if(!own&&(styles[group]?.survey||references?.has(group)||referenceName(names.get(group))))return survey(group);
  if(set?.size===1)return set.values().next().value;
  return survey(group,o.color||o.ink)||'Other'
 }
}
export function editingTasks(objects,names,bm){
 const family=id=>layerFamily(names.get(id)||id);
 const roleFor=objectSurvey(objects,names,bm.styles,bm.referenceIds);
 const tasks=new Map();
 function task(role,kind,group){
  const key=JSON.stringify([role,kind,group]);
  if(!tasks.has(key))tasks.set(key,{key,role,kind,group,items:[]});
  return tasks.get(key)
 }
 for(const o of objects){
  if(o.removed||o.type==='text'&&!o.text?.trim())continue;
  const group=o.group,role=roleFor(o);
  let kind=o.type==='line'?'Boundaries':/^[0-9०-९]+[a-z]?(?:[/.⁄∕-][0-9०-९]+[a-z]?)*$/i.test(o.text.trim())?'Plot numbers':'Text';
  if(role==='Other')kind=o.type==='line'?'Objects':'Text';
  if(o.filled){task('Other','Objects',group).items.push(o);continue}
  task(role,kind,group).items.push(o);

 }
 // A blank text layer is still a valid destination for the first label.
 for(const role of ['SS','RS','CS']){
  const list=[...tasks.values()].filter(t=>t.role===role).sort((a,b)=>b.items.length-a.items.length);
  if(!list.length)continue;
  for(const kind of ['Plot numbers','Text'])if(!list.some(t=>t.kind===kind))
   task(role,kind,(list.find(t=>t.kind!=='Boundaries')||list[0]).group)
 }
 const rank=t=>['SS','RS','CS','Other'].indexOf(t.role)*5+['Boundaries','Plot numbers','Text','Objects'].indexOf(t.kind);
 const list=[...tasks.values()].sort((a,b)=>rank(a)-rank(b)||b.items.length-a.items.length);
 for(const t of list){
  const siblings=list.filter(s=>s.role===t.role&&s.kind===t.kind);
  t.title=t.role+' '+t.kind+(siblings.length>1?' · '+(siblings.indexOf(t)+1):'');
  t.family=family(t.group)
 }
 return list
}
