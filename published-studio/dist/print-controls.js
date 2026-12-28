import {chooseBoundary,boundaryInfo} from './print-boundary.js';
import {layout} from './print-layout.js';
export function printControls(dialog,mm,save,exportPdf,{page,live,ring}){
 dialog.classList.add('print-panel');
 const el=document.createElement('section');el.className='paper-options';
 el.innerHTML=`<div><label>Paper<select><option>Original</option><option>A0</option><option>A1</option><option>A2</option><option>A3</option><option>A4</option><option>Custom</option></select></label>
 <label>Orientation<select><option>Auto</option><option>Portrait</option><option>Landscape</option></select></label>
 <label>Margin mm<input type="number" min="0" max="100" value="0"></label></div>
 <div hidden><label>Width mm<input type="number" value="841"></label><label>Height mm<input type="number" value="1189"></label></div>
 <label>Scale<select><option value="original">Actual size · 100%</option><option value="1000">1:1000 · 1 cm = 10 m</option><option value="4000">1:4000 · 1 cm = 40 m</option><option value="custom">Custom scale…</option><option value="fit">Fit to paper · changes map scale</option></select></label>
 <strong></strong><label><input type="checkbox"> Black lines and text</label><label><input type="checkbox"> Use original layer styles</label>`;
 dialog.querySelector('output').before(el);
 const [paper,orientation,fit]=el.querySelectorAll('select'),[margin,width,height,mono,original]=el.querySelectorAll('input'),info=el.querySelector('strong');
 const preview=document.createElement('button');preview.textContent='Preview PDF';save.before(preview);
 const map=live?.(),preferred=ring||map?.activePlot?.points;
 const detail=document.createElement('div');detail.className='detail-print';
 detail.innerHTML=`<div><b>Print area</b><button>Rectangle</button><button>Polygon</button><button>Selected plot</button><button>Full sheet</button></div>
 <p></p><label hidden><input type="checkbox"> Print boundary line · 0.25 mm</label>
 <section hidden><label>Original map scale 1:<input type="number" min="0.001" step="any" placeholder="e.g. 4000"></label><small></small></section>`;
 const [rect,poly,plot,reset]=detail.querySelectorAll('button'),[border,source]=detail.querySelectorAll('input'),summary=detail.querySelector('p'),origin=detail.querySelector('section');
 plot.hidden=!preferred?.length;rect.disabled=poly.disabled=!map?.viewport?.();
 source.value=map?.sourceRatio>0?Number(map.sourceRatio.toFixed(8)):'';
 origin.querySelector('small').textContent=(map?.unverified?'Estimated. Verify the sheet legend. ':'')+(map?.sourceName||'Check the original map scale.')+' · Changes here affect this export only.';
 if(map?.unverified)origin.classList.add('verify');
 fit.parentElement.after(detail);
 let points=null,kind='';
 const custom=document.createElement('label');
 custom.innerHTML='Print scale 1:<input type="number" min="1" step="any" placeholder="e.g. 2000">';
 fit.parentElement.after(custom);
 const target=()=>fit.value==='custom'?custom.firstElementChild.valueAsNumber:Number(fit.value)||0;
 const describe=ps=>{
  try{
   const {mm:span}=boundaryInfo(ps,page),r=source.valueAsNumber,t=target();
   const ground=r>0?span.map(x=>+(x*r/1000).toFixed(2)).join(' × ')+' m on ground':'';
   const paperSize=t&&r>0?' · '+span.map(x=>+(x*r/t).toFixed(1)).join(' × ')+' mm at 1:'+t:'';
   return (ground||'Selection')+paperSize
  }catch(e){return e.message}
 };
 function choose(polygon){
  const type=polygon?'Polygon':'Rectangle';
  dialog.classList.add('picking-area');
  chooseBoundary({page,live,polygon,previous:kind===type?(polygon?points:[points[0],points[2]]):null,describe,done:result=>{
   dialog.classList.remove('picking-area');
   if(result){points=result;kind=type}
   update()
  }})
 }
 rect.onclick=()=>choose(false);poly.onclick=()=>choose(true);
 plot.onclick=()=>{kind='Selected plot';points=preferred;update()};
 reset.onclick=()=>{points=null;kind='';update()};
 const read=()=>({mono:mono.checked,original:original.checked,plan:layout(mm,{paper:paper.value,margin:margin.valueAsNumber,target:target(),source:source.valueAsNumber,border:border.checked,boundary:points?boundaryInfo(points,page):null,fit:fit.value==="fit",custom:[width.valueAsNumber,height.valueAsNumber],orientation:orientation.value})});
 const update=()=>{
  el.children[1].hidden=paper.value!=='Custom';orientation.disabled=['Custom','Original'].includes(paper.value);
  custom.hidden=fit.value!=='custom';
  origin.hidden=!target();border.parentElement.hidden=reset.hidden=!points;
  summary.textContent=points?kind+' · '+describe(points)+' · Outside content is clipped, not redacted.':'Full sheet · Choose a boundary for a detailed map.';
  let valid=true;
  try{
   if(!custom.hidden&&!(target()>=1))throw Error('Enter a positive print scale denominator.');
   const {plan}=read(),k=plan.factor,changed=Math.abs(k-1)>1e-7;
   info.classList.toggle('warn',changed&&!target());
   info.textContent=plan.size.map(v=>+v.toFixed(2)).join(' × ')+' mm · '+(k*100).toFixed(3)+'% · '+(target()?'Print scale 1:'+target()+' · '+plan.size.map(x=>+((x-2*margin.valueAsNumber)*target()/1000).toFixed(1)).join(' × ')+' m capacity':changed?'Scale changes. Divide the original scale denominator by '+k.toFixed(6)+'.':'Map scale preserved.')
  }catch(e){valid=false;info.classList.add('warn');info.textContent=e.message}
  const field=dialog.querySelector('fieldset:not([hidden])');
  save.disabled=preview.disabled=!valid||(!!field&&!field.querySelector('.layer-choices input:checked'))
 };
 el.oninput=update;el.onchange=update;preview.onclick=()=>exportPdf(true);
 return {read,update,preview,setPreset(on){mono.parentElement.hidden=original.parentElement.hidden=on}}
}
export async function previewPage(data){
 const {getDocument}=await import('./_next/static/chunks/pdf-D_emt0Ul.js');
 const task=getDocument({data}),d=document.createElement('dialog');
 d.className='studio-dialog paper-proof';
 d.innerHTML='<h2>Print preview</h2><p>Page 1 · Print the downloaded file at Actual size (100%).</p><div><canvas></canvas></div><footer><button>Zoom</button><button class="primary">Back</button></footer>';
 const [zoom,back]=d.querySelectorAll('button'),canvas=d.querySelector('canvas');
 back.onclick=()=>d.close();
 d.onclose=()=>{task.destroy();d.remove()};
 try{
  const doc=await task.promise,p=await doc.getPage(1),v=p.getViewport({scale:1});
  const render=async(large)=>{
   const z=large?Math.min(4200/Math.max(v.width,v.height),Math.sqrt(11000000/(v.width*v.height))):Math.min((Math.min(850,innerWidth*.9)-72)/v.width,innerHeight*.60/v.height);
   const viewport=p.getViewport({scale:Math.max(z,0.001)});
   canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);
   canvas.classList.toggle('large',large);
   await p.render({canvas,canvasContext:canvas.getContext('2d'),viewport,intent:'print'}).promise;
   zoom.textContent=large?'Fit page':'Zoom'
  };
  zoom.onclick=async()=>{
   zoom.disabled=true;
   try{await render(!canvas.classList.contains('large'))}
   catch{if(d.open)d.querySelector('p').textContent='Unable to render this preview. Return to print settings.'}
   finally{zoom.disabled=false}
  };
  await render(false);document.body.append(d);d.showModal()
 }catch(e){task.destroy();throw e}
}
