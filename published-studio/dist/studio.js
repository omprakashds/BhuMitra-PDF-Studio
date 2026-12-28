import {surveyLines} from './line-style.js';
import {printControls,previewPage} from './print-controls.js';
import {renderer} from './pdf-objects.js';
import {presets,layerChoices,suggestedLayer,surveyExport,pendingDraftCount} from './survey-export.js';
export async function showPrint(page,changes=page.bm.changes,current,live,ring){
 const doc=page.bm.doc,v=page.getViewport({scale:1}),mm=[v.width,v.height].map(n=>n*25.4/72);
 const groups=[...await doc.getOptionalContentConfig()];
 if(groups.length&&(changes.copies?.some(c=>c.draw?.group==="base")||Object.values(page.bm.pens||{}).some(p=>p.group==="base"))&&!groups.some(([k])=>k==="base"))groups.push(["base",{name:"Page content",visible:true}]);
 const dialog=document.createElement('dialog');dialog.className='studio-dialog';
 dialog.innerHTML='<h2>Print &amp; export vector PDF</h2><strong>Page '+page.pageNumber+' · '+mm.map(n=>n.toFixed(1)).join(' × ')+' mm'+(Math.abs(Math.min(...mm)-841)<2&&Math.abs(Math.max(...mm)-1189)<2?' · A0':'')+'</strong><label>Map type<select><option value="all">Full page · all source layers</option><option value="drawing">Full page + survey plots and Batwara</option><option value="plots">Survey plots and Batwara only</option><option value="layers">Choose PDF layers</option><optgroup label="Separate solid vector colours"><option value="red">Red only</option><option value="blue">Blue only</option></optgroup></select></label><fieldset hidden><legend>Layers to print</legend><div class="layer-choices"></div><label><input type="checkbox" id="survey"> Include survey plots and Batwara</label></fieldset><p>Print the saved PDF at Actual size (100%). Colour separation uses source colours and excludes images. Layer styles affect vector strokes and text. Scans retain their resolution.</p><label><input type="checkbox" id="lines"> Include measurement lines with survey plots</label><output role="status"></output><footer><button>Cancel</button><button class="primary">Download PDF</button></footer>';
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
  sel.add(new Option('Current Map View · visible layers + sheets','map'),0);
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
 // Survey presets are intentionally independent of visibility and manual
 // styles. Ambiguous layer names require a choice, not a guessed export.
 const choices=layerChoices(groups,live?.()?.sourceLayers),presetOptions=document.createElement('optgroup');
 presetOptions.label='Survey map downloads';
 for(const [id,preset] of Object.entries(presets))presetOptions.append(new Option(preset.title,id));
 const mapOption=sel.querySelector('[value=map]');if(mapOption)presetOptions.append(mapOption);
 sel.prepend(presetOptions);
 const advanced=document.createElement('optgroup');advanced.label='Advanced / manual export';
 for(const opt of [...sel.children])if(opt.tagName==='OPTION')advanced.append(opt);
 const colorOptions=[...sel.children].find(el=>el.tagName==='OPTGROUP'&&el!==presetOptions);
 if(colorOptions){for(const opt of [...colorOptions.children])advanced.append(opt);colorOptions.remove()}
 sel.append(advanced);
 const sourcePanel=document.createElement('section');sourcePanel.className='layer-choices';
 sourcePanel.innerHTML='<p>Original maps use the uploaded PDF, regardless of edits or visibility. Khanapuri uses saved Blue work only.</p><label>RS source layer <select data-role="rs"><option value="">Choose original RS…</option></select></label><label>SS source layer <select data-role="ss"><option value="">Choose original SS…</option></select></label><label><input type="checkbox"> Include placed copies from this same PDF page</label><small data-draft></small><small data-mapping role="status"></small>';
 box.before(sourcePanel);
 const sourceSelects={rs:sourcePanel.querySelector('[data-role=rs]'),ss:sourcePanel.querySelector('[data-role=ss]')};
 for(const role of ['rs','ss']){
  const input=sourceSelects[role];
  for(const c of choices)input.add(new Option(c.name,c.ids[0]));
  input.value=suggestedLayer(choices,role)
 }
 const includeCopies=sourcePanel.querySelector('input'),draftNote=sourcePanel.querySelector('[data-draft]');
 includeCopies.parentElement.hidden=!sheets.some(s=>s.kind==='pdf'&&s.layer);
 draftNote.textContent='Unapproved Excel proposals are not included.';
 pendingDraftCount(page.bm.key).then(n=>{if(n>0)draftNote.textContent=n+' unfinished Excel review group(s) are excluded. Download the currently approved work.'}).catch(()=>{});
 if(choices.length)sel.value='khanapuri';
 const controls=printControls(dialog,mm,save,exportPdf,{page,live,ring});

 const toggle=()=>{
  const preset=presets[sel.value];sourcePanel.hidden=!preset;
  for(const role of ['rs','ss'])sourceSelects[role].parentElement.hidden=!preset?.versions.some(v=>v.role===role);
  controls.setPreset(!!preset);
  mapBox.hidden=sel.value!=='map';
  box.hidden=sel.value!=='layers';
  lines.parentElement.hidden=!(['plots','drawing'].includes(sel.value)||!box.hidden&&survey.checked);
  const n=checks.filter(c=>c.checked).length;
  save.disabled=!box.hidden&&!n;
  box.querySelector('legend').textContent='Print '+n+' of '+checks.length+' PDF layers';controls.update();
  if(preset){
   const needed=[...new Set(preset.versions.map(v=>v.role))],missing=needed.filter(role=>!sourceSelects[role].value);
   const duplicate=needed.length>1&&sourceSelects.rs.value===sourceSelects.ss.value;
   sourcePanel.querySelector('[data-mapping]').textContent=missing.length?(choices.length?'Choose the original '+missing.map(role=>role.toUpperCase()).join(' and ')+' layer before downloading.':'This PDF has no named source layers. Use Advanced Export for a colour-only or full-page PDF.'):duplicate?'RS and SS must be distinct source layers.':'';
   if(missing.length||duplicate)save.disabled=controls.preview.disabled=true
  }
 };
 sel.onchange=box.onchange=mapBox.onchange=sourcePanel.onchange=toggle;toggle();
 cancel.onclick=()=>dialog.close();dialog.onclose=()=>dialog.remove();
 save.onclick=()=>exportPdf(false);
 async function exportPdf(preview){
  controls.preview.disabled=true;
  save.disabled=true;msg.textContent='Preparing page…';
  try{
   const options=controls.read();
   const {write}=await import('./vector.js'),objects=[],preset=presets[sel.value];
   if(sel.value==='map'&&mapChecks.every(x=>!x.input.checked))throw Error('Choose a layer or sheet.');
   if((!preset||preset.versions.some(v=>v.worked))&&Object.keys(changes).some(k=>k!=='labels')){
    const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d'),vp=page.getViewport({scale:page.bm.scale});
    canvas.width=Math.ceil(vp.width);canvas.height=Math.ceil(vp.height);ctx.bmEdits=renderer(changes,objects);
    const config=preset?await doc.getOptionalContentConfig({intent:'print'}):null;
    if(config)for(const [id] of groups)try{config.setVisibility(id,true)}catch{}
    try{await page.render({canvas,canvasContext:ctx,viewport:vp,intent:'print',bmEditor:true,...(config?{optionalContentConfigPromise:Promise.resolve(config)}:{})}).promise}finally{canvas.width=1}
   }
   const plots=surveyLines(window.__mauzaAreas||[],window.__mauzaBatwara,page.bm);
   const marks=window.__mauzaMeasure;
   const measures=dialog.querySelector('#lines').checked?(marks?.measures||[]).map((v,i)=>({...v,label:marks.labels[i]})):[];
   let mode=sel.value;
   if(mode==='map'){
    const picked=mapChecks.filter(x=>x.input.checked);
    if(!picked.length)throw Error('Choose a visible layer or sheet.');
    options.sheets=picked.filter(x=>x.sheet).map(x=>x.sheet);
    const layers=picked.filter(x=>x.id).map(x=>x.id);
    options.blankBase=!layers.length&&!picked.some(x=>x.base);
    options.map=true;
    mode=layers.length?{layers}:'all'
   }
   const source=await doc.getData();
   const data=preset?await surveyExport({data:source,page,preset:sel.value,choices,selection:Object.fromEntries(Object.entries(sourceSelects).map(([role,input])=>[role,input.value])),changes,objects,plots,sheets,includeCopies:includeCopies.checked,plan:options.plan}):await write(source,page,sel.value==='layers'?{layers:checks.filter(c=>c.checked).map(c=>c.value),survey:survey.checked}:mode,changes,objects,plots,window.studioErase||[],measures,undefined,options);
   if(preview){await previewPage(data);msg.textContent='';return}
   const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([data],{type:'application/pdf'}));a.download=(preset?(String(live?.()?.fileName||'BhuMitra').replace(/\.[^.]+$/,'').replace(/[^a-z0-9ऀ-ॿ_-]+/gi,'_')||'BhuMitra')+'_'+preset.title.replace(/[^a-z0-9]+/gi,'_').replace(/_$/,'')+'.pdf':'BhuMitra-'+page.pageNumber+'-'+(options.plan.boundary?'detail-':'')+(options.plan.target?'1-'+options.plan.target+'-':'')+(sel.value==='layers'?checks.filter(c=>c.checked).map(c=>c.parentElement.textContent).join('-').slice(0,80):sel.selectedOptions[0].text).replace(/[^a-z0-9ऀ-ॿ]+/gi,'-')+'.pdf');a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000);dialog.close()
  }catch(err){msg.textContent=err.message+' No image conversion was performed.'}finally{toggle()}
 };
 if(window.studioErase?.length)msg.textContent='Eraser boxes on the base sheet are visual masks. Underlying content can still be recovered.';
 dialog.showModal()
}
