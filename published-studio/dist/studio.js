import {desktopGuidance} from './desktop-guidance.js';
import {surveyLines} from './line-style.js';
import {printControls,previewPage} from './print-controls.js';
import {tilePdf} from './print-layout.js';
import {renderer} from './pdf-objects.js';
const detectedSources=new WeakMap();
export async function showPrint(page,changes=page.bm.changes,current,live,ring){
 const doc=page.bm.doc,v=page.getViewport({scale:1}),mm=[v.width,v.height].map(n=>n*25.4/72);
 const groups=[...await doc.getOptionalContentConfig()];
 if(groups.length&&(changes.copies?.some(c=>c.draw?.group==="base")||Object.values(page.bm.pens||{}).some(p=>p.group==="base"))&&!groups.some(([k])=>k==="base"))groups.push(["base",{name:"Page content",visible:true}]);
 const dialog=document.createElement('dialog');dialog.className='studio-dialog';
 dialog.innerHTML='<h2>Print &amp; export vector PDF</h2><strong>Page '+page.pageNumber+' · '+mm.map(n=>n.toFixed(1)).join(' × ')+' mm'+(Math.abs(Math.min(...mm)-841)<2&&Math.abs(Math.max(...mm)-1189)<2?' · A0':'')+'</strong><label>Map type<select><option value="all">Full page · all source layers</option><option value="drawing">Full page + survey plots and Batwara</option><option value="plots">Survey plots and Batwara only</option><option value="layers">Choose PDF layers</option><optgroup label="Separate solid vector colours"><option value="red">Red only</option><option value="blue">Blue only</option></optgroup></select></label><fieldset hidden><legend>Layers to print</legend><div class="layer-choices"></div><label><input type="checkbox" id="survey"> Include survey plots and Batwara</label></fieldset><p>Print the saved PDF at Actual size (100%). Colour separation uses source colours and excludes images. Layer styles affect vector strokes and text. Scans retain their resolution.</p><label><input type="checkbox" id="lines"> Include measurement lines with survey plots</label><label hidden><input type="checkbox" id="printGuides"> Include construction guides</label><output role="status"></output><footer><button>Cancel</button><button class="primary">Download PDF</button></footer>';
 desktopGuidance(dialog,'Layer selection, paper size, orientation, margins and preview are easier to compare on desktop. Mobile can still make a simple export; inspect the preview before downloading.','लेयर चयन, पेपर आकार, दिशा, मार्जिन और पूर्वावलोकन की तुलना डेस्कटॉप पर आसान है। मोबाइल से साधारण निर्यात हो सकता है; डाउनलोड से पहले पूर्वावलोकन देखें।');
 document.body.append(dialog);
 const sel=dialog.querySelector('select'),box=dialog.querySelector('fieldset'),msg=dialog.querySelector('output'),[cancel,save]=dialog.querySelectorAll('button');
 const lines=dialog.querySelector('#lines'),survey=dialog.querySelector('#survey'),checks=[];
 if(changes.labels?.length){
  const note=document.createElement('p');
  note.textContent=changes.labels.length+' added label(s). Full page includes all labels. Named layers include their own labels. Colour exports follow text colour.';
  dialog.querySelector('footer').before(note)
 }
 const styles=page.bm.styles||{},configured=groups.some(([id])=>typeof styles[id]?.print==='boolean');
 const visible=page.bm.visibleLayers;
 const useCurrent=groups.some(([id])=>id===current);
 const hasPlots=window.__mauzaAreas?.some(p=>!p.onSheet&&p.sqm>0);
 if(!groups.length)sel.querySelector('[value=layers]').remove();
 for(const [id,g] of groups){
  const item=document.createElement('label'),input=document.createElement('input');
  input.type='checkbox';input.value=id;input.checked=styles[id]?.print??(useCurrent?id===current:visible?.length?visible.includes(id):g.visible!==false);
  checks.push(input);item.append(input,document.createTextNode(g.name||id));box.querySelector('div').append(item)
 }
 if(checks.length&&(configured||useCurrent||checks.some(c=>!c.checked)))sel.value='layers';
 else if(hasPlots)sel.value='drawing';
 survey.checked=!!hasPlots&&(!useCurrent||window.__mauzaAreas?.some(p=>page.bm.pens?.['draw/'+p.id]?.group===current&&!page.bm.pens['draw/'+p.id].reference)||page.bm.pens?.['cut/'+window.__mauzaBatwara?.id]?.group===current&&!!current);
 const sheets=(live?.()?.sheets||[]).filter(s=>s.visible&&s.opacity!==0&&s.kind!=='tiles');
 const mapBox=document.createElement('fieldset'),mapChecks=[];
 mapBox.hidden=true;
 if(sheets.length||groups.length){
  sel.add(new Option('Visible map · layers + sheets','map'),0);
  if(sheets.length&&!useCurrent)sel.value='map';
  mapBox.innerHTML='<legend>Visible map</legend><div class="layer-choices"></div><small>Uses sheet position, rotation, opacity and manual vector colours. Scans keep their original colours. Fade and eraser masks are excluded. Content outside the base page is clipped. Check Preview PDF.</small>';
  box.after(mapBox);
  function choice(label,value){
   const row=document.createElement('label'),input=document.createElement('input');
   input.type='checkbox';input.checked=true;
   row.append(input);
   if(value.sheet?.kind==='pdf'&&/^#[0-9a-f]{6}$/i.test(value.sheet.color)){
    const swatch=document.createElement('span');
    swatch.title=value.sheet.color;
    swatch.style.cssText='display:inline-block;width:12px;height:12px;border:1px solid #888;border-radius:50%;background:'+value.sheet.color;
    row.append(swatch)
   }
   row.append(document.createTextNode(label));mapBox.querySelector('div').append(row);
   mapChecks.push({input,...value})
  }
  for(const [id,g] of groups)if(visible?visible.includes(id):g.visible!==false)choice('Base · '+(g.name||id),{id});
  if(!groups.length)choice('Base PDF',{base:true});
  sheets.forEach((s,i)=>choice('Sheet '+(i+1)+' · '+s.name+(s.layer?' (copied layer)':''),{sheet:s}))
 }
 const allSheets=live?.()?.sheets||[];
 const {presets,mapChoices,filename,surveyPDF}=await import('./survey-export.js');
 const originals=[],cached=detectedSources.get(page);
 if(groups.length&&!cached){
  // Read source colours even if a layer has been restyled in the editor.
  const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');
  const viewport=page.getViewport({scale:Math.min(1,900/Math.max(v.width,v.height))});
  canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);
  ctx.bmEdits=renderer({},originals);
  try{await page.render({canvas,canvasContext:ctx,viewport,intent:'print',bmEditor:true}).promise}
  catch{originals.length=0}finally{canvas.width=1}
 }
 const items=mapChoices(groups,allSheets,originals);
 if(cached){
  for(const s of items)if(s.ids&&cached.has(s.key))s.role=cached.get(s.key)
 }else if(originals.length)detectedSources.set(page,new Map(items.filter(s=>s.ids).map(s=>[s.key,s.role])));
 originals.length=0;
 const custom=document.createElement('optgroup');custom.label='Advanced export';
 for(const o of [...sel.options])if(o.value!=='map')custom.append(o);
 sel.replaceChildren(...Object.entries(presets).map(([id,[label]])=>new Option(label,id)),new Option('Current Map View · layers and sheets','map'),custom);
 sel.value='khanapuri';
 const card=document.createElement('section');card.className='survey-print';
 card.innerHTML='<div></div><small></small><label hidden><input type="checkbox"> Dashed Kistwar boundaries</label><details><summary>Map sources</summary></details>';
 sel.parentElement.after(card);
 const info=card.querySelector('div'),warning=card.querySelector('small'),details=card.querySelector('details'),dash=card.querySelector('input');
 const selectors={},key=page.bm.key+':survey-sources';
 let saved={};
 try{saved=JSON.parse(localStorage.getItem(key))||{}}catch{}
 for(const role of ['rs','ss','work']){
  const lbl=document.createElement('label'),pick=document.createElement('select');
  lbl.append({rs:'Original RS',ss:'Original SS',work:'Worked SS'}[role],pick);details.append(lbl);
  pick.add(new Option('Choose a map…',''));
  for(const s of items)pick.add(new Option(s.name,s.key));
  const found=items.filter(s=>s.role===(role==='work'?'ss':role));
  pick.value=saved[role]||(found.length===1?found[0].key:'');
  if(!pick.value)pick.value='';
  selectors[role]=pick;
  pick.onchange=()=>{
   if(role==='ss'&&!selectors.work.value)selectors.work.value=pick.value;
   sync()
  }
 }
 let pending=false;
 const sync=()=>{
  const preset=presets[sel.value],roles=preset?.[3]||[];
  card.hidden=!preset;
  for(const label of dialog.querySelectorAll('.paper-options input[type=checkbox]'))label.parentElement.hidden=!!preset;
  for(const p of dialog.querySelectorAll(':scope > p'))p.hidden=!!preset;
  if(!preset)return;
  const copied=roles.includes('work')&&selectors.work.value.startsWith('sheet:');
  info.textContent=preset[1]+(copied?' The copied sheet uses its own PDF. Edits to the base map stay separate.':'');
  dash.parentElement.hidden=sel.value!=='compareSS';
  for(const [r,s] of Object.entries(selectors))s.parentElement.hidden=!roles.includes(r);
  const missing=roles.some(r=>!selectors[r].value);
  if(missing)details.open=true;
  warning.textContent=missing?'Choose the source below once for this PDF.':roles.includes('work')&&pending?'Unfinished Excel proposals are excluded. Only changes applied to the map will print.':'';
 };
 const getSources=()=>{
  const sources={};
  for(const r of presets[sel.value][3]){
   const s=items.find(s=>s.key===selectors[r].value);
   if(!s)throw Error('Choose the map source first.');
   sources[r]=s
  }
  if(sources.rs&&sources.rs===sources.work)throw Error('Choose different maps for RS and worked SS.');
  return sources
 };
 import('./rakba-save.js').then(async({database})=>{
  const db=await database();
  const req=db.transaction('projects').objectStore('projects').get('excel-session/1/'+page.bm.key+'/progress');
  req.onsuccess=()=>{pending=!!(req.result?.pending||req.result?.drafts?.size);sync()};
  db.close()
 }).catch(()=>{});
 const controls=printControls(dialog,mm,save,exportPdf,{page,live,ring});
 const toggle=()=>{
  sync();
  mapBox.hidden=sel.value!=='map';
  box.hidden=sel.value!=='layers';
  lines.parentElement.hidden=!(['plots','drawing'].includes(sel.value)||!box.hidden&&survey.checked);
  dialog.querySelector('#printGuides').parentElement.hidden=lines.parentElement.hidden||!window.__mauzaMeasure?.guides?.length;
  const n=checks.filter(c=>c.checked).length;
  save.disabled=!box.hidden&&!n;
  box.querySelector('legend').textContent='Print '+n+' of '+checks.length+' PDF layers';controls.update();
 };
 sel.onchange=box.onchange=mapBox.onchange=toggle;toggle();
 cancel.onclick=()=>dialog.close();dialog.onclose=()=>dialog.remove();
 save.onclick=()=>exportPdf(false);
 async function exportPdf(preview){
  const selected=sel.value,preset=presets[selected];
  sel.disabled=true;controls.preview.disabled=true;
  for(const pick of Object.values(selectors))pick.disabled=true;
  save.disabled=true;msg.textContent='Preparing page…';
  try{
   const options=controls.read(),sources=preset?getSources():null,plan=options.plan;
   if(plan.multi)options.rawPlan={...plan,boundary:null,border:false,clipBoundaries:[],clipPage:false,tiles:null,change:false};
   const {write}=await import('./vector.js'),objects=[];
   if(sel.value==='map'&&mapChecks.every(x=>!x.input.checked))throw Error('Choose a layer or sheet.');
   if((!preset||sources.work&&!sources.work.sheet)&&Object.keys(changes).some(k=>k!=='labels')){
    const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d'),vp=page.getViewport({scale:page.bm.scale});
    canvas.width=Math.ceil(vp.width);canvas.height=Math.ceil(vp.height);ctx.bmEdits=renderer(changes,objects);
    await page.render({canvas,canvasContext:ctx,viewport:vp,intent:'print',bmEditor:true}).promise;canvas.width=1
   }
   const plots=surveyLines(window.__mauzaAreas||[],window.__mauzaBatwara,page.bm);
   const marks=window.__mauzaMeasure;
   const measures=!lines.parentElement.hidden&&lines.checked?(marks?.measures||[]).map((v,i)=>({...v,label:marks.labels[i]})):[];
   const guides=dialog.querySelector('#printGuides');
   if(!guides.parentElement.hidden&&guides.checked){
    const frame=page.getViewport({scale:page.bm.scale});
    for(const {p,d} of marks?.guides||[]){
     let lo=-Infinity,hi=Infinity;
     for(const [axis,max] of [['x',frame.width],['y',frame.height]]){
      if(Math.abs(d[axis])<1e-10){if(p[axis]<0||p[axis]>max)hi=-Infinity;continue}
      const a=-p[axis]/d[axis],b=(max-p[axis])/d[axis];
      lo=Math.max(lo,Math.min(a,b));hi=Math.min(hi,Math.max(a,b))
     }
     if(Number.isFinite(lo+hi)&&lo<hi)measures.push({pts:[lo,hi].map(v=>({x:p.x+v*d.x,y:p.y+v*d.y}))})
    }
   }
   let mode=sel.value,pickedMap=[];
   if(mode==='map'){
    const picked=mapChecks.filter(x=>x.input.checked);
    if(!picked.length)throw Error('Choose a visible layer or sheet.');
    pickedMap=picked;
    options.sheets=picked.filter(x=>x.sheet).map(x=>x.sheet);
    const layers=picked.filter(x=>x.id).map(x=>x.id);
    options.blankBase=!layers.length&&!picked.some(x=>x.base);
    options.map=true;
    mode=layers.length?{layers}:'all'
   }
   if(plan.multi&&plan.furniture.legend){
    const item=(label,color='#454b62')=>({label,color});
    if(preset){
     const entries={khanapuri:[item('Khanapuri SS','#000000')],rsMap:[item('Original RS','#d3202c')],kistwar:[item('Original Kistwar SS','#005cd6')],compareSS:[item('Original Kistwar SS','#005cd6'),item('Worked Khanapuri SS','#000000')],compareRS:[item('Original RS','#d3202c'),item('Worked Khanapuri SS','#000000')]};
     plan.furniture.legendItems=entries[selected]||[]
    }else if(selected==='red'||selected==='blue')plan.furniture.legendItems=[item(selected==='red'?'Red source lines and text':'Blue source lines and text',selected==='red'?'#d3202c':'#005cd6')];
    else if(selected==='drawing'||selected==='plots')plan.furniture.legendItems=[item(selected==='drawing'?'Survey drawings and plots':'Survey plots','#13755b')];
    else if(selected==='map')plan.furniture.legendItems=pickedMap.map(x=>item(x.sheet?'Sheet · '+x.sheet.name:'Base · '+(groups.find(([id])=>id===x.id)?.[1]?.name||'Map layer'),x.sheet?.color||page.bm.styles?.[x.id]?.ink||'#454b62'));
    else{
     const ids=selected==='layers'?checks.filter(c=>c.checked).map(c=>c.value):groups.map(([id])=>id);
     plan.furniture.legendItems=ids.map(id=>item(groups.find(([key])=>key===id)?.[1]?.name||id,page.bm.styles?.[id]?.ink||'#454b62'))
    }
   }
   const pdf=await doc.getData(),rawOptions=plan.multi?{...options,plan:options.rawPlan}:options;
   const raw=preset?await surveyPDF({data:pdf,page,key:selected,sources,changes,objects,plots,plan:plan.multi?options.rawPlan:plan,dashed:dash.checked}):await write(pdf,page,sel.value==='layers'?{layers:checks.filter(c=>c.checked).map(c=>c.value),survey:survey.checked}:mode,changes,objects,plots,window.studioErase||[],measures,undefined,rawOptions);
   const data=plan.multi?await tilePdf(raw,page,plan):raw;
   if(preset){
    for(const [r,s] of Object.entries(sources)){
     if(s.sheet)delete saved[r];else saved[r]=s.key
    }
    try{localStorage.setItem(key,JSON.stringify(saved))}catch{}
   }
   if(preview){await previewPage(data);msg.textContent='';return}
   const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([data],{type:'application/pdf'}));a.download=preset?filename(live?.()?.fileName,page.pageNumber,selected,plan):'BhuMitra-'+page.pageNumber+'-'+(plan.multi?'Tiled-'+plan.tiles.length+'-sheets-':'')+(plan.boundary?'detail-':'')+(plan.target?'1-'+plan.target+'-':'')+(sel.value==='layers'?checks.filter(c=>c.checked).map(c=>c.parentElement.textContent).join('-').slice(0,80):sel.selectedOptions[0].text).replace(/[^a-z0-9ऀ-ॿ]+/gi,'-')+'.pdf';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000);dialog.close()
  }catch(err){msg.textContent=err.message+' No image conversion was performed.'}finally{sel.disabled=false;for(const pick of Object.values(selectors))pick.disabled=false;toggle()}
 };
 if(window.studioErase?.length)msg.textContent='Eraser boxes on the base sheet are visual masks. Underlying content can still be recovered.';
 dialog.showModal()
}
