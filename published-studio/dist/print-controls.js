import {chooseBoundary,boundaryInfo,bounds,rectangle} from './print-boundary.js';
import {layout} from './print-layout.js';
export function printControls(dialog,mm,save,exportPdf,{page,live,ring}){
 dialog.classList.add('print-panel');
 const el=document.createElement('section');el.className='paper-options';
 el.innerHTML=`<div><label>Paper<select><option>Original</option><option>A0</option><option>A1</option><option>A2</option><option>A3</option><option>A4</option><option>Custom</option></select></label>
 <label>Orientation<select><option>Auto</option><option>Portrait</option><option>Landscape</option></select></label>
 <label>Margin mm<input type="number" min="0" max="100" value="0"></label></div>
 <div hidden><label>Width mm<input type="number" value="841"></label><label>Height mm<input type="number" value="1189"></label></div>
 <label>Output<select><option value="single">Single page</option><option value="tiles">Tiled pages · same scale</option></select></label>
 <label>Scale<select><option value="original">Actual size · 100%</option><option value="1000">1:1000 · 1 cm = 10 m</option><option value="4000">1:4000 · 1 cm = 40 m</option><option value="custom">Custom scale…</option><option value="fit">Fit to paper · changes map scale</option></select></label>
 <strong></strong><label><input type="checkbox"> Black lines and text</label><label><input type="checkbox"> Use original layer styles</label>`;
 dialog.querySelector('output').before(el);
 const selects=el.querySelectorAll('select'),inputs=el.querySelectorAll('input'),[paper,orientation,output,fit]=selects,[margin,width,height,mono,original]=inputs,info=el.querySelector('strong');
 const preview=document.createElement('button');preview.textContent='Preview PDF';save.before(preview);
 const map=live?.(),preferred=ring||map?.activePlot?.points;
 const detail=document.createElement('div');detail.className='detail-print';
 detail.innerHTML=`<div><b>Print area</b><button>Rectangle</button><button>Polygon</button><button>Selected plot</button><button>Full sheet</button></div>
 <p></p><label hidden><input type="checkbox"> Print boundary line · 0.25 mm</label>
 <section hidden><label>Original map scale 1:<input type="number" min="0.001" step="any" placeholder="e.g. 4000"></label><small></small></section>
 <section class="tile-options" hidden><label>Overlap mm<input class="tile-overlap" type="number" min="0" max="100" step="0.5" value="5"></label>
 <label>Title<input class="tile-title" type="text" maxlength="100" placeholder="Optional sheet title"></label>
 <div class="tile-furniture"><label><input data-furniture="legend" type="checkbox"> Layer legend</label><label><input data-furniture="northArrow" type="checkbox"> North arrow</label><label><input data-furniture="scaleBar" type="checkbox"> Scale bar</label><label><input data-furniture="pageNumbers" type="checkbox" checked> Page and tile numbers</label><label><input data-furniture="guides" type="checkbox"> Crop marks / joining guides</label></div>
 <small>Keep at least 12 mm margin when adding labels. Tiles use one scale and overlap only by the amount above.</small>
 <b class="tile-summary">Layout preview</b><div class="tile-grid" aria-label="Tiled page layout"></div></section>`;
 const [rect,poly,plot,reset]=detail.querySelectorAll(':scope>div button'),border=detail.querySelector(':scope>label input'),summary=detail.querySelector(':scope>p'),origin=detail.querySelector(':scope>section:not(.tile-options)'),source=detail.querySelector(':scope>section:not(.tile-options) input'),tileOptions=detail.querySelector('.tile-options'),overlap=detail.querySelector('.tile-overlap'),title=detail.querySelector('.tile-title'),grid=detail.querySelector('.tile-grid'),tileSummary=detail.querySelector('.tile-summary');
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
 function tileLayout(plan){
  const vp=page.getViewport({scale:page.bm.scale}),area=points||rectangle({x:0,y:0},{x:vp.width,y:vp.height}),box=bounds(area),mmPerPixel=25.4/(72*page.bm.scale);
  const contentW=plan.size[0]-2*margin.valueAsNumber,contentH=plan.size[1]-2*margin.valueAsNumber;
  if(!(contentW>0&&contentH>0&&plan.factor>0&&mmPerPixel>0))throw Error('Margin or scale leaves no printable map area.');
  const tileW=contentW/(mmPerPixel*plan.factor),tileH=contentH/(mmPerPixel*plan.factor),overlapMm=Number(overlap.valueAsNumber||0),overlapPx=overlapMm/(mmPerPixel*plan.factor);
  if(!Number.isFinite(overlapMm)||overlapMm<0||overlapPx>=Math.min(tileW,tileH))throw Error('Overlap must be smaller than the printable width and height.');
  const stepX=tileW-overlapPx,stepY=tileH-overlapPx,nx=Math.max(1,Math.ceil((box.width-overlapPx)/stepX)),ny=Math.max(1,Math.ceil((box.height-overlapPx)/stepY));
  if(nx*ny>400)throw Error('This layout needs '+(nx*ny)+' pages. Choose a larger sheet, smaller scale denominator, or smaller print area (maximum 400 pages).');
  const startX=nx===1?box.x-(tileW-box.width)/2:box.x,startY=ny===1?box.y-(tileH-box.height)/2:box.y;
  const clipBoundary=points?boundaryInfo(points,page):null,tiles=[];
  for(let row=0;row<ny;row++)for(let column=0;column<nx;column++){
   const x=startX+column*stepX,y=startY+row*stepY;
   tiles.push({boundary:boundaryInfo(rectangle({x,y},{x:x+tileW,y:y+tileH}),page,true),clipBoundary,row,column})
  }
  return {tiles,nx,ny,tileW,tileH,overlapMm,mmPerPixel}
 }
 const furniture=()=>({title:title.value.trim(),legend:tileOptions.querySelector('[data-furniture="legend"]').checked,northArrow:tileOptions.querySelector('[data-furniture="northArrow"]').checked,scaleBar:tileOptions.querySelector('[data-furniture="scaleBar"]').checked,pageNumbers:tileOptions.querySelector('[data-furniture="pageNumbers"]').checked,guides:tileOptions.querySelector('[data-furniture="guides"]').checked});
 const read=()=>{
  const multi=output.value==='tiles',plan=layout(mm,{paper:paper.value,margin:margin.valueAsNumber,target:target(),source:source.valueAsNumber,border:border.checked,boundary:points?boundaryInfo(points,page):null,fit:fit.value==='fit',custom:[width.valueAsNumber,height.valueAsNumber],orientation:orientation.value,multi});
  plan.source=source.valueAsNumber;
  if(multi){const tiled=tileLayout(plan);Object.assign(plan,tiled,{multi:true,furniture:furniture()})}
  return {mono:mono.checked,original:original.checked,plan}
 };
 const update=()=>{
  el.children[1].hidden=paper.value!=='Custom';orientation.disabled=['Custom','Original'].includes(paper.value);
  custom.hidden=fit.value!=='custom';
  origin.hidden=!target();tileOptions.hidden=output.value!=='tiles';border.parentElement.hidden=reset.hidden=!points;border.parentElement.lastChild.textContent=output.value==='tiles'?' Print tile edge · 0.25 mm':' Print boundary line · 0.25 mm';
  summary.textContent=points?kind+' · '+describe(points)+' · Outside content is clipped, not redacted.':'Full sheet · Choose a boundary for a detailed map.';
  let valid=true;
  try{
   if(!custom.hidden&&!(target()>=1))throw Error('Enter a positive print scale denominator.');
   const {plan}=read(),k=plan.factor,changed=Math.abs(k-1)>1e-7;
   const f=plan.furniture||{},decorated=!!(f.title||f.legend||f.northArrow||f.scaleBar||f.pageNumbers||f.guides),tightMargin=plan.multi&&decorated&&margin.valueAsNumber<12;
   info.classList.toggle('warn',changed&&!target()||tightMargin);
   info.textContent=plan.size.map(v=>+v.toFixed(2)).join(' × ')+' mm · '+(k*100).toFixed(3)+'% · '+(target()?'Print scale 1:'+target()+' · '+plan.size.map(x=>+((x-2*margin.valueAsNumber)*target()/1000).toFixed(1)).join(' × ')+' m capacity':changed?'Scale changes. Divide the original scale denominator by '+k.toFixed(6)+'.':'Map scale preserved.')+(output.value==='tiles'&&!plan.source?' · Original scale unavailable; physical PDF size is preserved.':'')+(tightMargin?' · Increase margin to 12 mm to keep sheet labels clear.':'');
   if(output.value==='tiles'){
    const ground=plan.source>0?' · '+(plan.tileW*plan.mmPerPixel*plan.source/1000).toFixed(1)+' × '+(plan.tileH*plan.mmPerPixel*plan.source/1000).toFixed(1)+' m coverage per sheet':'';
    const orient=plan.size[0]>plan.size[1]?'Landscape':'Portrait';
    tileSummary.textContent='Layout preview · '+plan.nx+' columns × '+plan.ny+' rows · '+plan.tiles.length+' pages · '+paper.value+' '+orient+' · '+(plan.target?'1:'+plan.target:'actual size')+' · '+plan.overlapMm+' mm overlap · numbered top to bottom, left to right'+ground;
    grid.style.setProperty('--tile-columns',plan.nx);
    grid.innerHTML=plan.tiles.map((tile,i)=>'<span title="Row '+(tile.row+1)+', column '+(tile.column+1)+'">'+(i+1)+'</span>').join('');
   }else{tileSummary.textContent='Layout preview';grid.replaceChildren()}
  }catch(e){valid=false;info.classList.add('warn');info.textContent=e.message;tileSummary.textContent='Layout preview unavailable';grid.replaceChildren()}
  const field=dialog.querySelector('fieldset:not([hidden])');
  save.disabled=preview.disabled=!valid||(!!field&&!field.querySelector('.layer-choices input:checked'))
 };
 el.oninput=detail.oninput=update;el.onchange=detail.onchange=update;preview.onclick=()=>exportPdf(true);
 return {read,update,preview}
}
export async function previewPage(data){
 const {getDocument}=await import('./_next/static/chunks/pdf-D_emt0Ul.js');
 const task=getDocument({data}),d=document.createElement('dialog');
 d.className='studio-dialog paper-proof';
 d.innerHTML='<h2>Print preview</h2><p></p><div><canvas></canvas></div><footer><button>Previous</button><button>Next</button><button>Zoom</button><button class="primary">Back</button></footer>';
 const [previous,next,zoom,back]=d.querySelectorAll('button'),canvas=d.querySelector('canvas'),note=d.querySelector('p');
 let doc,current=1,large=false,rendering=false;
 back.onclick=()=>d.close();previous.onclick=()=>show(current-1);next.onclick=()=>show(current+1);
 d.onclose=()=>{task.destroy();d.remove()};
 async function show(number){
  if(!doc||rendering)return;current=Math.max(1,Math.min(doc.numPages,number));rendering=true;previous.disabled=next.disabled=true;zoom.disabled=true;
  try{
   const p=await doc.getPage(current),v=p.getViewport({scale:1}),z=large?Math.min(4200/Math.max(v.width,v.height),Math.sqrt(11000000/(v.width*v.height))):Math.min((Math.min(850,innerWidth*.9)-72)/v.width,innerHeight*.60/v.height),viewport=p.getViewport({scale:Math.max(z,0.001)});
   canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);canvas.classList.toggle('large',large);
   await p.render({canvas,canvasContext:canvas.getContext('2d'),viewport,intent:'print'}).promise;
   note.textContent='Page '+current+' of '+doc.numPages+' · Print at Actual size (100%).';zoom.textContent=large?'Fit page':'Zoom';
  }catch{note.textContent='Unable to render this page. Return to print settings.'}
  finally{rendering=false;previous.disabled=current<=1;next.disabled=current>=doc.numPages;zoom.disabled=false}
 }
 zoom.onclick=()=>{large=!large;show(current)};
 try{doc=await task.promise;await show(1);document.body.append(d);d.showModal()}
 catch(e){task.destroy();throw e}
}
