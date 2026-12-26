import {surveyLines} from './line-style.js';
import {printControls,previewPage} from './print-controls.js';
import {renderer} from './pdf-objects.js';
export async function showPrint(page,changes=page.bm.changes,current,live,ring){
 const doc=page.bm.doc,v=page.getViewport({scale:1}),mm=[v.width,v.height].map(n=>n*25.4/72);
 const groups=[...await doc.getOptionalContentConfig()];
 if(groups.length&&(changes.copies?.some(c=>c.draw?.group==="base")||Object.values(page.bm.pens||{}).some(p=>p.group==="base"))&&!groups.some(([k])=>k==="base"))groups.push(["base",{name:"Page content",visible:true}]);
 const dialog=document.createElement('dialog');dialog.className='studio-dialog';
 dialog.innerHTML='<h2>Print &amp; export vector PDF</h2><strong>Page '+page.pageNumber+' · '+mm.map(n=>n.toFixed(1)).join(' × ')+' mm'+(Math.abs(Math.min(...mm)-841)<2&&Math.abs(Math.max(...mm)-1189)<2?' · A0':'')+'</strong><label>Print content<select><option value="all">Full page · all source layers</option><option value="drawing">Full page + survey plots and Batwara</option><option value="plots">Survey plots and Batwara only</option><option value="layers">Choose PDF layers</option><optgroup label="Separate solid vector colours"><option value="red">Red only</option><option value="blue">Blue only</option></optgroup></select></label><fieldset hidden><legend>Layers to print</legend><div class="layer-choices"></div><label><input type="checkbox" id="survey"> Include survey plots and Batwara</label></fieldset><p>Print the saved PDF at Actual size (100%). Colour separation uses source colours and excludes images. Layer styles affect vector strokes and text. Scans retain their resolution.</p><label><input type="checkbox" id="lines"> Include measurement lines with survey plots</label><output role="status"></output><footer><button>Cancel</button><button class="primary">Download PDF</button></footer>';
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
 const controls=printControls(dialog,mm,save,exportPdf,{page,live,ring});
 const toggle=()=>{
  box.hidden=sel.value!=='layers';
  lines.parentElement.hidden=!(['plots','drawing'].includes(sel.value)||!box.hidden&&survey.checked);
  const n=checks.filter(c=>c.checked).length;
  save.disabled=!box.hidden&&!n;
  box.querySelector('legend').textContent='Print '+n+' of '+checks.length+' PDF layers';controls.update();
 };
 sel.onchange=box.onchange=toggle;toggle();
 cancel.onclick=()=>dialog.close();dialog.onclose=()=>dialog.remove();
 save.onclick=()=>exportPdf(false);
 async function exportPdf(preview){
  controls.preview.disabled=true;
  save.disabled=true;msg.textContent='Preparing page…';
  try{
   const options=controls.read();
   const {write}=await import('./vector.js'),objects=[];
   if(Object.keys(changes).some(k=>k!=='labels')){
    const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d'),vp=page.getViewport({scale:page.bm.scale});
    canvas.width=Math.ceil(vp.width);canvas.height=Math.ceil(vp.height);ctx.bmEdits=renderer(changes,objects);
    await page.render({canvas,canvasContext:ctx,viewport:vp,intent:'print',bmEditor:true}).promise;canvas.width=1
   }
   const plots=surveyLines(window.__mauzaAreas||[],window.__mauzaBatwara,page.bm);
   const marks=window.__mauzaMeasure;
   const measures=dialog.querySelector('#lines').checked?(marks?.measures||[]).map((v,i)=>({...v,label:marks.labels[i]})):[];
   const data=await write(await doc.getData(),page,sel.value==='layers'?{layers:checks.filter(c=>c.checked).map(c=>c.value),survey:survey.checked}:sel.value,changes,objects,plots,window.studioErase||[],measures,undefined,options);
   if(preview){await previewPage(data);msg.textContent='';return}
   const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([data],{type:'application/pdf'}));a.download='BhuMitra-'+page.pageNumber+'-'+(options.plan.boundary?'detail-':'')+(options.plan.target?'1-'+options.plan.target+'-':'')+(sel.value==='layers'?checks.filter(c=>c.checked).map(c=>c.parentElement.textContent).join('-').slice(0,80):sel.selectedOptions[0].text).replace(/[^a-z0-9ऀ-ॿ]+/gi,'-')+'.pdf';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000);dialog.close()
  }catch(err){msg.textContent=err.message+' No image conversion was performed.'}finally{toggle()}
 };
 if(window.studioErase?.length)msg.textContent='Eraser boxes on the base sheet are visual masks. Underlying content can still be recovered.';
 dialog.showModal()
}
