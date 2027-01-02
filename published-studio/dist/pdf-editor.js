import {impactPlan,measuredRows,impactText,verifyImpact,anchorJunctions} from './boundary-impact.js';
import {smallParts,previewJoin,reviewSmall} from './small-parts.js';
import {smartPicks,parcelPicker} from './smart-pick.js';
import {bounds as selectionBounds} from './print-boundary.js';
const retentionPages=new WeakSet();
import {desktopGuidance} from './desktop-guidance.js';
import {plotInspector,trimReading,makeMeter,measurement,changeText,surveyArea,splitAreas,cutContext,previewCut,fitCut} from './live-area.js';
import {neighbourRing,detachedTips} from './neighbours.js';
import {snapshotPage} from './edit-recovery.js';
import {touchesHeld,restore as restoreLand} from './plot-studio.js';
import {applySide} from './shared-side.js';
import {readLabels,layerKey} from './parcel-align.js';
import {outlines} from './mauja.js';
import {reviewPlots} from './parcel-review.js';
import {layerPen} from './line-style.js';
import {motion,splitMotion} from "./point-motion.js";
import {segments,nearby,redPoint,pointTargets,nudgePoint,viableMatches,nearestLine,candidates as redMatches,aligned} from './align.js';
import {newStroke} from './drawn-line.js';
import {checkPath,sharedRemoval,grips,cornerAt,gripAt,splitAt,bendGroup,bend,span,connected,offsetPath,nearestSide,deletion} from './path-edit.js';
import * as gis from "./gis.js";
import {editingTasks,manageLayers,lockedChange,protectReferences} from './layers.js';
import {makeLabels,labelBar} from './label-tools.js';
import {labelObject} from './map-labels.js';
import {trimPreview,applyTrim,plan,replacePaths} from './linework.js';
import {modify} from './modify.js';
import {magnifier,drawPin,navigation,dragThreshold} from './precision.js';
import {constrain,targets,setCad} from './cad.js';
import {sheetDistance,closestEdge,sideOf,inside,createOffset} from './pdf-offset.js';
import {validLoop,renderer,commitText,commitVertex,length,area,nodeId,ringFor,pick,projectPoint,edges} from './pdf-objects.js';
export async function editPdf({page,layers,live,startOffset=false,startExcelScale=false,startLayers=false,conversion=null}){
 const prior=document.querySelector('.pdf-dock');
 if(prior){if(conversion)return prior.convertWorked(conversion);if(startExcelScale)prior.openExcelScale?.();else if(startLayers)prior.manageLayers?.();else prior.resume(startOffset);return}
 const stage=document.querySelector('.map-stage'),body=stage?.closest('.map-body');
 if(!page?.bm||!body)return;
 const dialog=document.createElement('div');
 dialog.className='pdf-dock compact-dock';
 dialog.setAttribute('role','region');dialog.setAttribute('aria-label','Edit PDF layer');
 dialog.innerHTML=`
 <section><button data-id="select" title="Auto Select">Auto Select</button><button data-id="drawLine" aria-pressed="false" title="Draw line">Draw line</button><button data-id="newLabel" aria-label="Add text" aria-pressed="false">+ Text</button>
 <button data-id="reset">Reset object</button></section>
 <section><button data-id="rsSS" class="apply">RS → SS</button><button data-id="studio">Plot Studio</button><button data-id="xlsMap">Excel Mapping</button><button data-id="align" aria-label="Align to red" aria-pressed="false">Align to red</button><button data-id="straight" hidden>Straighten</button><button data-id="drop" title="Remove the selected vertex and connect its neighbours">Delete point</button><button data-id="add" class="apply" disabled>Add to Plots</button><div class="layer-picker" role="group" aria-label="PDF layers"><button type="button" data-id="manage" aria-haspopup="dialog" title="Manage PDF layers">Layers</button><label class="layer-choice"><i aria-hidden="true"></i><select data-id="task" aria-label="Editing task"></select><select hidden data-id="layer" aria-label="Editing layer"></select></label></div><button data-id="more" aria-label="More" aria-expanded="false" aria-controls="pdf-more" title="Line tools and advanced settings">More ▾</button><button data-id="save" title="Close editor" aria-label="Close editor">×</button><strong data-id="area">Reading PDF…</strong></section>
 <section data-id="drawBar" hidden><b data-id="lineLayer"></b><button class="apply" data-id="finishLine">Finish line</button><button class="apply" data-id="closeLine">Close boundary</button><button data-id="cancelLine">Cancel</button></section>
 <section data-id="penBar" hidden><b data-id="penTool">Draw</b><select data-id="penMode" aria-label="Line style"><option value="match">Match layer</option><option value="own">Independent</option></select><label>Ink <input type="color" data-id="lineInk"></label><label>Width <input type="number" min="0.01" max="10" step="any" data-id="lineWidth"> mm</label><small data-id="fallback" hidden>Default width · no stroke sampled</small></section>
 <section data-id="alignBar" hidden><label class="auto-red" title="Snap blue corners and edges during PDF drags and suggest matches in Align to red."><input data-id="autoRed" type="checkbox" checked> Auto-align</label><b data-id="alignStep" aria-live="polite"></b><button data-id="applyRed" class="apply" title="Apply and pick the next blue line (Enter)">Apply &amp; next</button><button data-id="nextRed" title="Preview the next nearby red line">Next match</button><button data-id="pickBlue">Change blue</button><button data-id="cancelRed">Done</button></section>
 <section data-id="work" hidden>
 <label data-id="manual"><input type="checkbox" data-id="guide"> Pick cutting boundary</label>
 <span data-id="batch" hidden><label>East <input data-id="dx" type="number" step="any" value="0"></label><label>North <input data-id="dy" type="number" step="any" value="0"></label><small data-id="shiftUnit">ft</small><button>Move</button><button>Copy</button><button>Delete</button></span><button data-id="again">Reselect</button>
 <button data-id="apply" class="apply">Apply</button><button data-id="exit">Done</button>
 </section>
 <section data-id="offsetBar" hidden>
 <select data-id="kind" aria-label="Offset object"><option value="full">Connected path</option><option value="line">One edge</option><option value="ring">Closed plot</option></select>
 <label>Distance <input data-id="distance" inputmode="decimal" value="10" size="6"></label>
 <select data-id="unit" aria-label="Distance unit"><option value="0.3048">ft</option><option value="1">m</option><option value="0.0254">in</option><option value="0.9144">gaj</option><option value="0.201168">kadi</option></select>
 <button data-id="flip">Flip side</button><button data-id="repick">Reselect</button>
 <label><input type="checkbox" data-id="repeat">Repeat</label><button class="apply" data-id="copy">Create copy</button><button data-id="done">Done</button></section>
 ${labelBar}
 <section data-id="entry" hidden><label>Text <input maxlength="300" data-id="text"></label><button class="apply" data-id="replace">Update text</button></section>
 <section class="cad-tools" id="pdf-more" data-id="extras" hidden><label>Pick <select data-id="mode"><option value="any">Lines & text</option><option value="line">Lines</option><option value="text">Text</option><option value="pan">Pan</option></select></label><button data-id="plots">Plots</button><select data-id="workTool" aria-label="Line tools"><option value="">Line tools</option><option data-id="cad" disabled>Modify</option><option>Trim</option><option>Extend</option><option>Break</option><option>Join</option><option value="Repair gaps">Repair gaps &amp; overlaps</option><option>Explode</option><option>Window</option><option>Delete</option></select><button data-id="offset" aria-pressed="false">Offset</button><details class="precision"><summary>Advanced · CAD</summary><div><button data-id="ortho" aria-pressed="false" title="Horizontal or vertical on the sheet">Ortho</button><label>CAD snap <select data-id="snap"><option>Off</option><option value="Smart">Smart snap</option><option>Endpoint</option><option>Midpoint</option><option value="Both">End + mid</option><option>Intersection</option><option>Nearest</option><option>Perpendicular</option><option>Extension</option><option>Polar 15°</option><option>Polar 30°</option><option>Polar 45°</option><option>Polar 60°</option></select></label>
 <label>Length <input data-id="length" aria-label="Exact length" placeholder="Free" inputmode="decimal" size="6"></label>
 <select data-id="units" aria-label="Exact length unit"><option value="0.3048">ft</option><option value="1">m</option><option value="0.0254">in</option><option value="0.9144">gaj</option><option value="0.201168">kadi</option></select>
 <button data-id="free">Clear</button><button data-id="focus">Zoom to selection</button><button data-id="fit">Fit sheet</button></div></details></section>
 <div class="pdf-meter" data-id="readout" hidden><div aria-live="polite"></div><button type="button">Set scale</button><button type="button" data-id="boundaryLock" hidden>Lock plot</button>
 <section data-id="cutSummary" hidden><span></span><input type="number" step="any" min="0" placeholder="Target (dec)" aria-label="Target Rakba in decimal"><button type="button">Fit target</button><output aria-live="polite"></output></section></div>
 <div class="point-tools" data-id="fineBar" role="group" aria-label="Adjust corner" hidden>
 <select data-id="fineStep" aria-label="Point step"></select>
 <button data-step="-1,0" aria-label="Move left">←</button><button data-step="0,-1" aria-label="Move up">↑</button><button data-step="0,1" aria-label="Move down">↓</button><button data-step="1,0" aria-label="Move right">→</button>
 <button data-id="fineRed">Snap to red</button><output data-id="fineInfo" aria-live="polite"></output><button data-id="fineApply" class="apply">Apply</button><button data-id="fineCancel">Cancel</button></div>
 <button type="button" hidden data-id="detached" style="color:#a33122;background:#fff1ec"></button><button type="button" hidden data-id="nextPick"></button><span data-id="hint" role="status"></span>`;
 desktopGuidance(dialog,'Vertex editing, snapping and checking PDF objects need room and a precise pointer. On a phone, zoom in and review each change before applying it.','कोनों को संपादित करना, स्नैप करना और PDF ऑब्जेक्ट जाँचना सटीक पॉइंटर और अधिक जगह माँगता है। फोन पर ज़ूम करके हर बदलाव लागू करने से पहले जाँचें।');
 const drawer=document.createElement('div');
 drawer.className='bm-pdf-drawer';
 drawer.setAttribute('role','region');drawer.setAttribute('aria-label','PDF tool details');
 for(const id of ['drawBar','penBar','alignBar','work','offsetBar','labels','entry']){
  const sec=dialog.querySelector('[data-id="'+id+'"]');if(sec)drawer.append(sec)
 }
 const view=document.createElement('canvas');view.className='studio-selection';
 const bar=document.querySelector('.map-toolbar .pdf-history');
 bar.innerHTML='<strong>PDF</strong><button type="button" disabled data-id="undo">↶</button><button type="button" disabled data-id="redo">↷</button>';
 let actionPanel=null;
 const ctx=view.getContext('2d'),$=id=>id==='undo'||id==='redo'?bar.querySelector('[data-id="'+id+'"]'):dialog.querySelector('[data-id="'+id+'"]')||drawer.querySelector('[data-id="'+id+'"]')||actionPanel?.querySelector('[data-id="'+id+'"]');
 let closed=false,scale=live().scale,raf=0,last='',native=live().mode==='pan'&&!live().batwara,ortho=false,railBtns=[];
 let sketch=null,pdfTargets=[],plotTargets=[],priorPlots=null,marker=null,renderedConfig=live().config;
 let pieces=[],cutLines=[],chosen=0,surveyToken=null;
 const meter=makeMeter(dialog,live,i=>{
  if(busy||drag)return;
  if(sketch){sketch.chosen=i;draw();return}
  if(!native){chosen=i;surveyToken=null;return}
  if(!pieces[i])return;
  chosen=i;ring=pieces[i].points;controls();draw()
 },value=>{
  if(!sketch||busy||drag||sketch.studio||locked())return;
  const next=fitCut(sketch.points,sketch.parts,sketch.chosen||0,live().scale,value,sketch.group,visible);
  checkPath(next.points,false);
  if(!gis.allow(bm,next.points,false))throw Error('Check the locked boundary.');
  sketch.points=next.points;sketch.chosen=next.chosen;sketch.future=[];sketch.hover=null;
  draw();hint('Preview only. Finish line to save or Cancel to discard.')
 });
 function reviewFragments(){
  if(busy||drag||fine||!native||!pieces.length)return;
  const source=selection,parts=pieces,previous=changes,unit=live().scale;
  const flags=smallParts(parts,unit);
  if(!flags.length)return;
  const canEdit=()=>!closed&&!busy&&!locked()&&!protectedRing&&native&&selection===source&&parts===pieces&&previous===changes&&live().scale===unit;
  reviewSmall(parts,flags,unit,measurement,i=>canEdit()&&previewJoin(parts,i,source,cutLines),plan=>{
   if(!canEdit())return false;
   // Only cut the selected line. Adjacent outlines stay byte-for-byte unchanged.
   return commit(replacePaths(previous,[source],plan.trim.paths))
  })
 }
 const cadModes=['draw','cut','piece','measure'];
 dialog.onMode=value=>{dialog.inspector?.setMode(value);live().setPdfTools(value)};
 dialog.panMode=()=>{
  if(busy||drag||sketch||labels.active()||offset||tool()||aligning||division)return;
  dialog.pickActive=false;resume()
 };
 let measuring=false;
 dialog.startMeasure=()=>{
  if(busy||drag||sketch||labels.active()||offset||tool()||aligning||division){
   hint('Finish or cancel the current tool before measuring.');return false
  }
  measuring=true;survey();return true
 };
 dialog.plotMode=()=>{
  if(division){hint('Finish or cancel the Blue division first.');return}
  if(measuring){measuring=false;live().pan();updateMode();return}
  if(busy||drag||sketch||labels.active()||offset||tool()||aligning){
   hint('Finish or cancel the current PDF tool before switching to plots.');return
  }
  survey();live().pan()
 };
 function updateMode(){
  dialog.onMode?.(native||measuring||!!dialog.pdfDivision);
  bar.parentElement.classList.toggle('pdf-active',native);
  dialog.classList.toggle('survey-active',!native);
  body.classList.toggle('pdf-picking',native);
  $('select').setAttribute('aria-pressed',String(native&&!!dialog.pickActive));
  if(typeof syncRail==='function')syncRail();
  if(!native){
   $('area').textContent='';
   hint(measuring?'Measure on the map. Choose Pan to finish.':dialog.pdfDivision?'Preview the division before applying it to Blue.':'Use the map tools. Choose Edit PDF to work on the source layer again.')
  }
 }
 function survey(){
  showExtras(false);
  stopLine();
  stopAlign();

  labels.stop();
  if(!native)return;
  if(selection?.type==='text'&&!selection.added&&$('text').value!==selection.text)updateText();
  clearWork(true);dialog.pickActive=false;native=false;drag=marker=null;
  if(offset)toggleOffset(false);
  select(null);updateMode()
 }
 function resume(off=false){
  measuring=false;
  showExtras(false);
  stopLine();
  stopAlign();
  labels.stop();
  clearWork(true);live().pan();native=true;marker=null;updateMode();
  if(off&&locked()){hint('Unlock this layer to offset.');return}
  if(off!==offset)toggleOffset(off);else select(null);
 }
 function showExtras(open){
  $('extras').hidden=!open;
  $('more').setAttribute('aria-expanded',String(open));
  $('more').textContent=open?'More ▴':'More ▾'
 }
 $('more').onclick=()=>showExtras($('extras').hidden);
 dialog.addEventListener('click',e=>{
  if(e.target.closest('button[data-id]')?.matches('[data-id=drawLine],[data-id=newLabel],[data-id=studio],[data-id=rsSS],[data-id=xlsMap],[data-id=plots]'))showExtras(false)
 });
 dialog.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&!$('extras').hidden){e.stopPropagation();showExtras(false);$('more').focus()}
 });
 dialog.resume=resume;
 $('select').onclick=()=>{
  const enable=!native||!dialog.pickActive||!!sketch||!!tool()||aligning||offset;
  dialog.pickActive=enable;
  if($('mode').value==='pan'){$('mode').value='any';filter()}
  resume();
  hint(enable?'Pick a PDF line, label or boundary. Tap Auto Select again to pan.':'Pan only. Choose Auto Select before editing.')
 };
 $('ortho').onclick=()=>{ortho=!ortho;$('ortho').setAttribute('aria-pressed',String(ortho));hint(ortho?'Ortho on · Draw along the horizontal or vertical sheet axis.':'Ortho off')};
 $('free').onclick=()=>{$('length').value='';marker=null;draw();hint('Free length')};
 $('length').oninput=()=>{hint('Draw or measure from a first point, then click in the required direction. Clear restores free length.')};
 $('snap').onchange=()=>{marker=null;draw();hint('Snap uses the chosen PDF layer and visible plots.')};
 function target(raw,base,mode,touch,previewOnly=false){
  const a=live();
  if(!cadModes.includes(mode)||(!ortho&&!$('length').value.trim()&&$('snap').value==='Off'))return base;
  if(priorPlots!==a.visible){
   priorPlots=a.visible;plotTargets=targets(a.visible.map(p=>({...p,type:'line',closed:p.id!==a.open})))
  }
  try{
   const {x,y,kind}=constrain(raw,base,{anchor:a.anchor,ortho,value:$('length').value,unit:+$('units').value,scale:a.scale,snap:$('snap').value,lists:[pdfTargets,plotTargets],radius:(touch?16:10)/a.viewport().scale});
   if((mode==='draw'||mode==='piece')&&(x<0||y<0||x>vp.width||y>vp.height))throw Error('Target is outside the PDF. Change direction or length.');
   marker=previewOnly?{x,y,kind,anchor:a.anchor}:null;
   if(!previewOnly){
    hint((kind?kind+' · ':'')+(a.anchor&&a.scale?(length(a.anchor,{x,y})*a.scale/+$('units').value).toFixed(4)+' '+$('units').selectedOptions[0].text:'Point placed'));
    draw()
   }
   return {x,y}
  }catch(err){marker=null;hint(err.message);return null}
 }
 setCad(target);updateMode();

 const format=a=>live().format(a);
 body.before(dialog);body.after(drawer);stage.append(view);body.classList.add('editing-pdf');
 const strip=body.querySelector('.tool-strip');
 const railDefs=[
  {id:'select',slot:'move',label:'Auto Select',title:'Auto Select PDF lines, labels or boundaries',svg:'<path d="m5 3 13 8-6 1.5L9.5 19Z"/>'},
  {id:'drawLine',slot:'move',label:'Draw line',title:'Draw line (opens options below)',svg:'<path d="M4 20 20 4"/><circle cx="4" cy="20" r="2.1"/><circle cx="20" cy="4" r="2.1"/>'},
  {id:'align',slot:'batwara',label:'Align to red',title:'Align blue lines to red (opens options below)',svg:'<path d="M4 6h10M4 18h10M16 4v16M10 12h6m-2.5-2.5L16 12l-2.5 2.5"/>'},
  {id:'newLabel',slot:'batwara',label:'Text',title:'Add text label (opens options below)',svg:'<path d="M5 6h14M12 6v13M8.5 19h7"/>'},
  {id:'studio',slot:'batwara',label:'Plot Studio',title:'Open Plot Studio',svg:'<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M12 4v16M3 12h18"/>'},
  {id:'xlsMap',slot:'batwara',label:'Excel Mapping',title:'Open Excel Mapping',svg:'<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18M9 10v10M15 10v10"/>'}
 ];
 railBtns=railDefs.map(def=>{
  const b=document.createElement('button');
  b.type='button';b.className='bm-pdf-rail-btn';b.dataset.pdfRail=def.id;b.title=def.title;
  b.setAttribute('aria-label',def.label);
  b.innerHTML='<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+def.svg+'</svg><span>'+def.label+'</span>';
  b.onclick=()=>{
   showExtras(false);
   const src=$(def.id);
   if(src&&!src.disabled)src.click()
  };
  return {def,b}
 });
 let placingRail=false;
 function syncRail(){
  const active=!closed&&(native||measuring);
  for(const {def,b} of railBtns){
   const src=$(def.id);
   const pressed=src?.getAttribute('aria-pressed')==='true';
   b.hidden=!active;
   b.disabled=!active||!!src?.disabled;
   b.setAttribute('aria-pressed',String(pressed));
   b.classList.toggle('selected',pressed)
  }
 }
 function placeRail(){
  if(!strip||placingRail||closed)return;
  placingRail=true;
  try{
   const moveAnchor=strip.querySelector('.tool-move');
   const batAnchor=strip.querySelector('[data-tour="tool-batwara"]');
   let afterMove=moveAnchor,afterBat=batAnchor;
   for(const {def,b} of railBtns){
    const anchor=def.slot==='move'?afterMove:afterBat;
    if(anchor){
     if(anchor.nextSibling!==b)anchor.after(b);
     if(def.slot==='move')afterMove=b;else afterBat=b
    }else if(!b.isConnected)strip.append(b)
   }
   syncRail()
  }finally{placingRail=false}
 }
 const railObs=new MutationObserver(syncRail);
 for(const {def} of railBtns){
  const src=$(def.id);
  if(src)railObs.observe(src,{attributes:true,attributeFilter:['aria-pressed','disabled']})
 }
 railObs.observe(dialog,{attributes:true,attributeFilter:['class']});
 const stripObs=strip?new MutationObserver(()=>placeRail()):null;
 if(strip&&stripObs)stripObs.observe(strip,{childList:true});
 placeRail();
 dialog.finish=()=>close();
 const events=new AbortController();
 const inspector=dialog.inspector=plotInspector(body.closest('.workbench')?.querySelector('.result-panel'),events.signal,draw,native);
 let inspectRing,inspectParts,inspectImpact;
 const watch=(node,event,fn)=>node.addEventListener(event,fn,{capture:true,signal:events.signal});
 const bm=page.bm,vp=page.getViewport({scale:bm.scale}),base=document.createElement('canvas');
 base.width=Math.round(vp.width);base.height=Math.round(vp.height);
 const names=new Map();
 for(const layer of layers)for(const id of layer.ids)names.set(id,layer.name);
 try{
  const config=await bm.doc.getOptionalContentConfig();
  protectReferences(bm,config,layers);
  for(const [id,item] of config)if(item.name)names.set(id,item.name)
 }catch{protectReferences(bm,names,layers)}
 let refs={red:[],blue:[],types:new Map()},aligning=false,blueEdge=null,choice=null;
 let guardObjects=[],objects=[],visible=[],selection=null,ring=null,drag=null,zoom=1,history=bm.undo??=[],redo=bm.redo??=[],changes=bm.changes,busy=true;
 const project=()=>{const v=live().viewport();return new DOMMatrix().translate(v.tx,v.ty).rotate(v.rotation*180/Math.PI).scale(v.scale)};
 const world=p=>project().inverse().transformPoint(p);
 function tick(){
  if(closed)return;
  const a=live(),v=a.viewport();
  if(a.page!==page||!v||!stage.isConnected){close();return}
  if(division&&a.batwara)division.started=true;
  if(division?.started&&!a.batwara&&!division.loading){dialog.cancelDivision();if(a.mode==='pan')resume()}
  if(measuring&&a.mode!=='measure'){measuring=false;if(a.mode==='pan'&&!a.batwara)resume();else updateMode()}
  if(a.mode!=='pan'||a.batwara)survey();
  if(!busy&&a.config!==renderedConfig){stopLine();labels.stop();selection=ring=null;render()}
  syncPen(a);
  if(!cadModes.includes(a.mode)&&marker){marker=null;draw()}
  if(native&&ring&&lockPlots!==a.plots){syncBoundaryLock();draw()}
  const token=[v.tx,v.ty,v.scale,v.rotation,stage.clientWidth,stage.clientHeight,a.scale,a.plots.length].join('/');
  scale=a.scale;
  if(!native){
   const key=[a.scale,a.plots,a.open,a.activePlot,a.batwara,a.pieces,a.excelEstimate];
   if(!surveyToken||key.some((x,i)=>x!==surveyToken[i])){surveyToken=key;
    const parts=surveyArea(a);
    if(a.batwara&&parts.length>1){
     chosen=Math.min(chosen,parts.length-1);
     meter(parts,chosen,'',{parts,selected:chosen,key:'batwara:'+a.activePlot?.id})
    }else meter(parts);inspect()}
  }else surveyToken=null;
  if(token!==last){last=token;draw();$('plots').textContent='Plots ('+a.plots.length+')'}
  raf=requestAnimationFrame(tick)
 }

 let vertex=-1,pin=null;
 const lens=magnifier(stage,page,vp,base,()=>({v:live().viewport(),config:live().config,changes}));
 let guide=null,proposal=null,box=null,batch=[];
 $('units').onchange=()=>{$('shiftUnit').textContent=$('units').selectedOptions[0].text};
 const tool=()=>$('workTool').value;
 const info=()=>{
  const t=tool();
  if(t==='Window')return batch.length?batch.length+' lines selected. Drag a new window or choose an action.':'Drag a box around the lines to select. Only fully enclosed paths are included.';
  if(t==='Join')return guide?'Pick the other open line to join.':'Pick the first open line.';
  if(['Trim','Extend'].includes(t)&&$('guide').checked&&!guide)return 'Pick the cutting boundary first.';
  return {Trim:'Click the portion to remove between crossings.',Extend:'Click near the endpoint to extend.',Break:'Click where the open line should split.',Explode:'Pick a path to separate into individual edges.',Delete:'Pick the line or boundary to delete.'}[t]
 };
 function clearWork(exit=false){
  guide=proposal=box=null;batch=[];
  if(exit)$('workTool').value='';
  $('again').textContent=tool()?tool()+' · Reselect':'Reselect';
  $('work').hidden=!tool();
  $('manual').hidden=!['Trim','Extend'].includes(tool());
  $('batch').hidden=tool()!=='Window';
  $('apply').hidden=tool()==='Window';
  $('apply').disabled=true
 }
 function startWork(){
  showExtras(false);
  stopAlign();

  labels.stop();
  if(offset)toggleOffset(false);
  clearWork();$('mode').value=tool()?'line':'any';filter();select(null)
 }
 let repairDraft;
 $('workTool').onchange=async()=>{
  const action=tool();
  if(action&&!useGeometry()){$('workTool').value='';return}
  $('workTool').value=action;
  if(tool()==='Modify'){
   $('workTool').value='';
   if(!locked()&&!busy){showExtras(false);modifySelection()}
   return
  }
  if(tool()!=='Repair gaps')return startWork();
  $('workTool').value='';
  if(busy||closed||drag||sketch||labels.active()||!native){clearWork(true);hint('Finish the active tool and choose Auto Select first.');return}
  if(selection?.type==='text'&&!selection.added&&$('text').value!==selection.text){hint('Apply the pending text edit first.');return}
  startWork();
  try{
   const {repairDialog}=await import('./repair-gaps.js');
   if(closed||busy)return;
   const saved=changes;
   const draft=repairDraft?.objects===objects?repairDraft:null;
   repairDraft=null;
   repairDialog({group:draft?.group||$('layer').value,objects,refs,bm,page,vp,scale,names,changes,draft,
    focus:(points,state)=>{
     repairDraft={objects,...state};
     live().focusObject(points);
     hint('Open Line tools → Repair gaps & overlaps to resume your selection. Editing the sheet starts a fresh scan.')
    },
    apply:(next,count,group)=>{
     if(closed||busy||bm.changes!==saved||live().page!==page)throw Error('The PDF changed. Reopen Repair gaps.');
     if(!commit(next,true))throw Error('Could not save repairs. Check layer locks and device storage.');
     $('layer').value=group;
     pendingRender.then(()=>{if(!closed&&!busy){filter();select(null);hint('Added '+count+' blue connections. PDF Undo reverses this batch.')}});
     return true
    }})
  }catch(e){hint(e.message)}
 };
 $('guide').onchange=$('again').onclick=startWork;
 $('exit').onclick=()=>{clearWork(true);$('mode').value='any';filter();select(null)};
 function workPick(e,p,r){
  proposal=null;
  if(tool()==='Window'){batch=[];box={p,q:p,id:e.pointerId};stage.setPointerCapture(e.pointerId);draw();return}
  const o=pick(visible,p,r);
  if(!o){draw();hint('Pick a visible stroke on the active layer.');return}
  if((tool()==='Join'||(['Trim','Extend'].includes(tool())&&$('guide').checked))&&!guide){
   guide=o;draw();return
  }
  try{
   const removed=tool()==='Join'?[guide,o]:[o];
   if(removed.some(x=>x.filled))throw Error('This path also contains a fill. Choose a stroke-only boundary.');
   if(guide===o)throw Error('Choose a different target line.');
   if(tool()==='Trim'){
    // A tenth of a millimetre on the printed sheet, regardless of zoom.
    const trim=trimPreview(o,p,visible,guide,.1*72/25.4*bm.scale*(page.userUnit||1));
    let reading='Check nearby boundaries.';
    try{reading=trimReading(o,trim,visible,vp,live().scale)}catch{}
    proposal={removed,paths:trim.paths,trim,reading};draw();return
   }
   const paths=plan(tool(),o,p,visible,guide,Math.min(r,0.5));
   if(paths.some(path=>path.points.some(q=>q.x<0||q.y<0||q.x>vp.width||q.y>vp.height)))throw Error('Edited line would leave the page.');
   proposal={removed,paths};draw()
  }catch(err){draw();hint(err.message)}
 }
 function renderWork(){
  const stroke=(o,color,width)=>{
   ctx.beginPath();o.points.forEach(({x,y},i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));
   if(o.closed)ctx.closePath();ctx.strokeStyle=color;ctx.lineWidth=width/zoom;ctx.stroke()
  };
  ctx.save();if(guide)stroke(guide,'#5342cb',4);
  if(box){ctx.fillStyle='#5445bf22';ctx.strokeStyle='#5342cb';ctx.lineWidth=1.5/zoom;const {p,q}=box;ctx.fillRect(p.x,p.y,q.x-p.x,q.y-p.y);ctx.strokeRect(p.x,p.y,q.x-p.x,q.y-p.y)}
  for(const o of batch)stroke(o,'#5342cb',3);
  if(proposal){
   if(proposal.trim){
    const t=proposal.trim;
    stroke(t.cut,'#e24932',5);
    for(const path of t.paths)stroke(path,'#00866a',3);
    for(const {line,path} of t.edits)if(!line.closed){
     for(const i of [0,-1])stroke({points:[line.points.at(i),path.points.at(i)]},'#00866a',3)
    }
    for(const p of t.joints){
     ctx.beginPath();ctx.arc(p.x,p.y,5/zoom,0,Math.PI*2);ctx.fillStyle='#00866a';ctx.fill();
     ctx.strokeStyle='white';ctx.lineWidth=1.5/zoom;ctx.stroke()
    }
   }else{
    for(const o of proposal.removed)stroke(o,'#e24932',4);
    for(const o of proposal.paths){
     stroke(o,'#00866a',4);
     if(!o.closed)for(const p of [o.points[0],o.points.at(-1)]){ctx.beginPath();ctx.arc(p.x,p.y,4/zoom,0,Math.PI*2);ctx.fillStyle='#00866a';ctx.fill()}
    }
   }
  }
  ctx.restore();
  $('area').textContent=tool()+(proposal?' · Preview':'');
  $('apply').disabled=busy||!proposal;
  for(const b of $('batch').querySelectorAll('button'))b.disabled=busy||!batch.length;
  if(proposal?.trim){hint(proposal.reading+(proposal.trim.healed?' · Small gap joined.':'')+' Apply removes the highlighted red section.');return}
  hint(proposal?'Red will be removed. Green will remain. Apply to confirm or pick again.':info())
 }
 $('apply').onclick=()=>{
  if(!proposal||busy)return;
  try{const next=proposal.trim?applyTrim(changes,proposal.removed[0],proposal.trim):replacePaths(changes,proposal.removed,proposal.paths);
   clearWork();commit(next)
  }catch(err){hint(err.message)}
 };
 function windowMove(e,finish){
  if(!box||e.pointerId!==box.id)return false;
  e.stopImmediatePropagation();box.q=world(coords(e));
  if(finish){
   const {p,q}=box;
   batch=visible.filter(o=>!o.filled&&o.points.every(v=>(v.x-p.x)*(v.x-q.x)<=0&&(v.y-p.y)*(v.y-q.y)<=0));
   box=null
  }
  draw();return true
 }
 for(const b of $('batch').querySelectorAll('button'))b.onclick=()=>{
  if(!batch.length||busy)return;
  const op=b.textContent;
  try{
   let next=changes;
   if(op==='Delete'){
    if(!window.confirm('Delete '+batch.length+' selected paths?'))return;
    next=replacePaths(changes,batch,[])
   }else{
    const dx=Number($('dx').value)*+$('units').value/live().scale,dy=-Number($('dy').value)*+$('units').value/live().scale;
    if(!Number.isFinite(dx+dy)||(!dx&&!dy))throw Error('Enter a shift in the selected length unit.');
    for(const o of batch){
     const pts=o.points.map(p=>({x:p.x+dx,y:p.y+dy}));
     if(pts.some(p=>p.x<0||p.x>vp.width||p.y<0||p.y>vp.height))throw Error('The selection would leave the page.');
     if(op==='Move'){next={...next};pts.forEach((p,i)=>commitVertex(next,o,i,p))}
     else {next=createOffset(next,o,pts,o.closed,'copy/'+crypto.randomUUID());next.copies.at(-1).inherit=true}
    }
   }
   clearWork();commit(next)
  }catch(err){hint(err.message)}
 };
 const labelScale=bm.scale*(page.userUnit||1);
 const labels=makeLabels({$,vp,scale:labelScale,hint:t=>hint(t),draw,
  add(l,repeat){
   if(busy)return false;
   const list=changes.labels||[],saved=list.some(x=>x.key===l.key);
   const next={...changes,labels:saved?list.map(x=>x.key===l.key?l:x):[...list,l]};
   selection=null;
   return commit(next)
  },
  remove(key){selection=null;commit({...changes,labels:changes.labels.filter(x=>x.key!==key)})}
 });
 $('newLabel').onclick=()=>{
  const boundary=ring;
  if(task&&['Boundaries','Objects'].includes(task.kind)){
   const t=tasks.find(t=>t.role===task.role&&t.kind==='Text'&&t.family===task.family)||tasks.find(t=>t.role===task.role&&t.kind==='Text');
   if(t&&!switchTask(t))return
  }
  if(!native)resume();
  if(offset)toggleOffset(false);
  clearWork(true);$('mode').value='any';filter();select(null);
  labels.start(null,boundary);if(task?.role==='SS')$('ink').value='#1757cc';draw();$('caption').focus();$('caption').select()
 };
 $('stopLabel').onclick=()=>{labels.stop();select(null)};
 const beginPan=navigation(stage,live,()=>native,()=>{box=drag=null;if(sketch)sketch.hover=null;draw()},watch);
 $('focus').onclick=()=>selection&&live().focusObject(selection.points);
 $('fit').onclick=()=>live().focusObject();
 dialog.gis=()=>({lines:busy?null:objects.filter(o=>o.type==='line'),group:$('layer').value,ring:native&&ring&&validLoop(ring)?ring:null,polys:objects.filter(o=>o.group===$('layer').value&&o.type==='line'&&o.closed).map(o=>o.points)});
 dialog.reference=()=>native&&ring&&validLoop(ring)?{pixels:area(ring),plotName:'PDF · '+$('layer').selectedOptions[0]?.textContent+' · selected boundary'}:null;
 function modifySelection(){
  if(!selection||selection.type!=='line'||busy)return;
  const source=selection;
  modify(source,objects,edgeIndex,vertex,live().scale,$('units'),vp,format,({paths,copies})=>{
   let next={...changes};
   if(copies){
    for(const path of paths){
     const key='copy/'+crypto.randomUUID();
     next=createOffset(next,source,path,source.closed,key);selection={key,index:0}
    }
   }else paths[0].forEach((p,i)=>commitVertex(next,source,i,p));
   vertex=-1;commit(next)
  })
 };
 function linkedLines(o){
  return visible.filter(q=>q===o||((!q.source||q.linked)&&(!o.source||o.linked)&&
   !(refs.types.get(o)==='blue'&&refs.types.get(q)==='red')))
 }
 function reshape(removed,path,index=0,shared=false,split=null){
  if(locked()||busy)return;
  if(removed.some(o=>o.filled))throw Error('Choose a stroke-only line to preserve the PDF fill.');
  if(path.points.some(p=>p.x<0||p.y<0||p.x>vp.width||p.y>vp.height))throw Error('Keep the line inside the PDF page.');
  const group=Array.isArray(shared)?shared:shared?bendGroup(removed[0],index,path,linkedLines(removed[0])):[[removed[0],path]];
  let next=split?applySide(changes,split.others,split.moves):changes,copy;
  for(const [line,shape] of group){
   if(line.filled)throw Error('This edge also belongs to a filled object.');
   next=replacePaths(next,shared?[line]:removed,[shape]);
   const item=next.copies.at(-1);item.bends=shape.bends||[];item.linked=!line.source||!!line.linked;copy??=item
  }
  selection={key:copy.key,index:0};vertex=-1;pin=null;
  edgeIndex=Math.min(index,path.points.length-(path.closed?1:2));
  commit(next)
 }
 $('straight').onclick=()=>{
  try{
   const {start,end}=span(selection,edgeIndex);
   if(end>start+1)reshape([selection],bend(selection,edgeIndex,null),start,true)
  }catch(err){hint(err.message)}
 };
 $('drop').onclick=()=>{
  try{
   const lines=linkedLines(selection),group=sharedRemoval(selection,vertex,lines);
   if(group){reshape([selection],group[0][1],Math.max(0,vertex-1),group);return}
   const {removed,path}=deletion(selection,vertex,visible);
   reshape(removed,path,Math.max(0,vertex-1))
  }catch(err){hint(err.message)}
 };
 let offset=false,edgeIndex=0,sign=1,preview=null;
 const currentEdge=()=>[selection.points[edgeIndex],selection.points[(edgeIndex+1)%selection.points.length]];
 function toggleOffset(active){
  stopAlign();
  labels.stop();
  if(active){clearWork(true)}offset=active;preview=null;sign=1;
  $('offsetBar').hidden=!offset;$('offset').setAttribute('aria-pressed',String(offset));
  $('mode').value=offset?'line':'any';
  filter();select(selection?.type==='line'?selection:null)
 }
 function offsetSource(){
  const kind=$('kind').value;
  if(kind==='full')return connected(selection,visible);
  if(kind==='ring')return {points:ring,closed:true,bends:selection.closed?selection.bends:undefined};
  return {points:currentEdge(),closed:false}
 }
 function drawOffset(path){
  preview=null;$('copy').disabled=true;
  const source=selection&&offsetSource(),closed=source?.closed;
  $('flip').textContent=closed?(sign===1?'Switch to outward':'Switch to inward'):'Flip side';
  if(!selection){
   hint(visible.length?'Select a source edge on this layer.':'Choose a layer with straight vector lines.');
   return
  }
  if(closed&&!source.points){hint('No closed plot at this edge. Select another edge or use One edge.');return}
  ctx.save();path(source.points,closed);ctx.strokeStyle='#4e32d2';ctx.lineWidth=4/zoom;ctx.stroke();ctx.restore();
  try{
   const d=sheetDistance($('distance').value,Number($('unit').value),scale);
   const bends=[],pts=offsetPath(source,d,sign,bends);
   if(pts.some(p=>p.x<0||p.y<0||p.x>vp.width||p.y>vp.height))throw Error('Copy extends past the PDF page. Flip side or reduce distance.');
   ctx.save();path(pts,closed);ctx.setLineDash([7/zoom,4/zoom]);ctx.lineWidth=3/zoom;ctx.strokeStyle='#008465';ctx.stroke();
   if(closed){ctx.fillStyle='rgba(0,155,122,.12)';ctx.fill()}
   else for(const p of [pts[0],pts.at(-1)]){ctx.beginPath();ctx.arc(p.x,p.y,4/zoom,0,2*Math.PI);ctx.fillStyle='#007962';ctx.fill()}
   ctx.restore();
   const label=$('distance').value+' '+$('unit').selectedOptions[0].textContent;
   $('area').textContent=closed?((sign===1?'Inward':'Outward')+' '+label+' · '+format(area(pts)*scale*scale)):
    'Offset '+label+' · Length '+(pts.slice(1).reduce((sum,p,i)=>sum+length(pts[i],p),0)*scale).toFixed(3)+' m';
   hint('Tap the desired side or flip the preview. Create copy keeps the original.');
   preview={pts,closed,bends};$('copy').disabled=busy
  }catch(err){hint(err.message)}
 }
 $('offset').onclick=()=>{if(!useGeometry())return;showExtras(false);toggleOffset(!offset)};
 $('done').onclick=()=>toggleOffset(false);
 $('repick').onclick=()=>select(null);
 $('kind').onchange=()=>{sign=1;draw()};
 $('distance').oninput=$('unit').onchange=()=>draw();
 $('flip').onclick=()=>{sign=-sign;draw()};
 $('copy').onclick=()=>{
  if(!preview||busy)return;
  const key='copy/'+crypto.randomUUID();
  const next=createOffset(changes,selection,preview.pts,preview.closed,key);
  next.copies.at(-1).bends=preview.bends;
  selection={key,index:0};edgeIndex=0;vertex=-1;preview=null;
  if($('repeat').checked){commit(next);return}
  offset=false;
  $('offsetBar').hidden=true;$('offset').setAttribute('aria-pressed','false');
  commit(next)
 };
 const same=(a,b)=>a&&b&&a.key===b.key&&a.index===b.index;
 const hint=t=>{
  const status=$('hint');
  status.classList.toggle('bm-grip-tip',t.startsWith('Drag a green diamond'));
  // The active tool already shows these instructions.
  status.textContent=/^(Pan only|Select a PDF object|Use the map tools|Pick a PDF line|Tap a blue edge\. Drag anywhere)/.test(t)?'':t;
 };
 const locked=()=>!!bm.styles?.[$('layer').value]?.lock;
 dialog.manageLayers=()=>{
  const rows=new Map(names);
  if(objects.some(o=>o.group==='base')||!rows.size)rows.set('base','Page content');
  for(const o of objects)if(!rows.has(o.group))rows.set(o.group,o.group);
  manageLayers({bm,names:rows,layers,hidden:live().hidden||[],active:$('layer').value,apply:keys=>{
   labels.stop();clearWork(true);if(offset)toggleOffset(false);select(null);live().showLayers(keys);live().refreshPens();
   render()
  }})
 };
 $('manage').onclick=()=>{showExtras(false);dialog.manageLayers()};
 const autoKey='bhumitra:align-red:auto';
 try{$('autoRed').checked=localStorage.getItem(autoKey)!=='off'}catch{}
 let suggestions=[],which=0,hoverEdge=null,previousMode='any';
 function clearMatch(){
  suggestions=[];which=0;blueEdge=choice=hoverEdge=null
 }
 function stopAlign(){
  if(aligning){$('mode').value=previousMode;filter()}
  aligning=false;clearMatch();
  $('alignBar').hidden=true;$('align').setAttribute('aria-pressed','false')
 }
 function waiting(message=''){
  clearMatch();
  hint(!refs.blue.length||!refs.red.length?'Show both layers in Layers. Check the red and blue stroke colours.':
   message+'Tap a blue edge. Drag anywhere to pan.');
  draw()
 }
 function setBlue(edge){
  if(!edge){hint('Tap a blue edge. Zoom in to separate close lines.');return}
  if(bm.styles?.[edge.o.group]?.lock){hint('Unlock the blue source layer in Layers. Red can stay locked.');return}
  clearMatch();blueEdge=edge;
  if($('layer').value!==edge.o.group){$('layer').value=edge.o.group;filter()}
  edgeIndex=edge.i;vertex=-1;
  if($('autoRed').checked){
   const radius=Math.max(72/zoom,Math.min(length(edge.a,edge.b)*.25,240/zoom));
   const hits=redMatches([edge.a,edge.b],refs.red,radius);
   if(hits[0]?.max<1e-6){hint('Already aligned. Tap a different red edge or choose another blue line.');draw();return}
   if(hits.length){showMatches(hits);return}
   hint('No nearby match. Tap a parallel red edge to preview it.')
  }else hint('Tap the red edge to use as your reference.');
  draw()
 }
 function alignment(edge,hit){
  const out=aligned(changes,objects,refs.types,edge,hit.points,vp,refs.adjacent);
  if(!gis.permitPdf(bm,changes,out.next,guardObjects))throw Error('Move blocked by a locked boundary. Try another red edge.');
  return {...hit,...out}
 }
 function showMatches(hits){
  const {options,reason}=viableMatches(hits,h=>alignment(blueEdge,h));
  suggestions=options;which=0;choice=null;
  if(options.length)previewRed(options[0]);
  else{hint(reason||'Choose another red edge.');draw()}
 }
 function previewRed(hit){
  choice=null;hoverEdge=null;
  try{
   choice=hit.preview||alignment(blueEdge,hit);
   const delta=choice.shapes.filter(s=>s.closed).map(s=>(s.delta>=0?'+':'')+(s.delta*scale*scale).toFixed(2)).slice(0,3);
   hint('Green preview · '+choice.shapes.length+' blue path'+(choice.shapes.length===1?'':'s')+'.'+(delta.length&&scale>0?' Area change '+delta.join(', ')+' m².':'')+' Apply & next to save, or tap another red edge.')
  }catch(err){hint(err.message)}
  draw()
 }
 function chooseAlign(p,r){
  const blue=nearestLine(refs.blue,p,r,$('layer').value);
  if(!blueEdge){setBlue(blue);return}
  const options=redMatches([blueEdge.a,blueEdge.b],refs.red,48/zoom,{p,r});
  if(options.length){
   showMatches(options);return
  }
  if(blue&&blue!==blueEdge){setBlue(blue);return}
  hint('Choose a red edge in the same direction, or select another blue edge.')
 }
 function paintAlign(){
  const source=aligning?blueEdge:drag?.snap?.source;
  const hit=aligning?choice:drag?.snap;
  if(aligning){
   $('applyRed').disabled=!choice||busy;
   $('pickBlue').disabled=!source||busy;
   $('nextRed').hidden=suggestions.length<2;
   $('alignStep').textContent=!source?'1  Pick blue':suggestions.length?'Match '+(which+1)+' of '+suggestions.length:'2  Pick red';
   $('alignStep').style.color=source?'#aa313e':'#2344ae';
   $('area').textContent=hit?'Max move · '+(scale>0?(hit.max*scale).toFixed(3)+' m':hit.max.toFixed(2)+' px'):source?'Select red reference':'Select blue edge'
  }
  if(!source&&!hoverEdge)return;
  ctx.save();ctx.lineCap='round';
  const stroke=(ps,color,w,dash=[])=>{
   ctx.beginPath();ps.forEach(({x,y},i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));
   ctx.setLineDash(dash.map(n=>n/zoom));ctx.lineWidth=w/zoom;ctx.strokeStyle=color;ctx.stroke()
  };
  if(aligning&&hoverEdge)stroke([hoverEdge.a,hoverEdge.b],source?'#f2394888':'#205cf4aa',7);
  if(!source){ctx.restore();return}
  stroke([source.a,source.b],'#2255ec',4);
  if(!hit&&aligning&&suggestions[which]){
   const t=suggestions[which].target;
   stroke([t.a,t.b],'#e33c42',4,[6,4])
  }
  if(hit){
   stroke([hit.target.a,hit.target.b],'#e33c42',6);
   for(const item of hit.shapes)stroke(item.closed?[...item.points,item.points[0]]:item.points,'#00805faa',2,[5,4]);
   for(const [i,v] of [source.a,source.b].entries())stroke([v,hit.points[i]],'#343270',1.6,[4,3]);
   stroke(hit.points,'#008464',3);
   for(const p of hit.points){
    ctx.beginPath();ctx.arc(p.x,p.y,5/zoom,0,Math.PI*2);ctx.fillStyle='white';ctx.fill();ctx.stroke()
   }
  }
  ctx.restore()
 }
 let mapping;
 dialog.openExcelScale=async()=>{
  if(busy||closed||drag||sketch||tool()||offset||aligning||labels.active()){hint('Finish the active tool before estimating scale.');return}
  try{
   const {excelScale}=await import('./excel-scale.js');
   const indexed=objects;
   if(!busy&&!closed)excelScale({objects,refs,names,bm,vp,page,live,fresh:()=>!closed&&!busy&&indexed===objects&&changes===bm.changes})
  }catch(e){hint(e.message)}
 };
 let retentionTip;
 function remindRetention(){
  if(retentionTip||!refs.red.length||!refs.blue.length||retentionPages.has(page))return;
  retentionPages.add(page);
  const tip=retentionTip=document.createElement('aside');
  tip.setAttribute('aria-label','Plot retention reminder');
  tip.style.cssText='position:fixed;right:12px;bottom:calc(16px + env(safe-area-inset-bottom));z-index:1200;width:min(340px,calc(100vw - 24px));box-sizing:border-box;padding:14px;background:white;color:#242554;font:14px/1.45 system-ui;border:1px solid #b8d7cf;border-radius:14px;box-shadow:0 6px 26px #151c4330';
  tip.innerHTML='<strong>Keep government plots unchanged</strong><p style="margin:5px 0 10px">Before editing, retain the RS and SS plots that must stay unchanged. Enter numbers or upload Excel.</p><button style="background:#007d6b;color:white;border-radius:8px;padding:8px 12px">Open Plot Studio</button> <button style="padding:8px">Later</button>';
  tip.querySelector('button').onclick=()=>openStudio({focusRetention:true});
  tip.lastElementChild.onclick=()=>tip.remove();
  document.body.append(tip)
 }
 dialog.convertWorked=async({items,refresh})=>{
  if(closed||busy||sketch||drag||fine?.next||division||proposal||choice||labels.active()||selection?.type==='text'&&!selection.added&&$('text').value!==selection.text){
   hint('Finish the current edit before converting plots.');return
  }
  if(!refs.blue.length){hint('Show a Blue SS boundary layer in Layers first.');return}
  const valid=()=>!live().open&&live().page===page&&items.every(p=>live().plots.some(q=>q.id===p.id&&!q.locked&&q.name===p.name&&JSON.stringify(q.points)===JSON.stringify(p.points)));
  if(!valid()){hint('Selection changed. Reopen Worked Plots.');return}
  resume();
  await openStudio({worked:items,valid,refresh})
 };
 async function openStudio(extra={}){
  if(closed||busy||sketch||drag){hint('Finish drawing first.');return}
  retentionTip?.remove();
  const saved=changes;
  try{
   const {studio}=await import('./plot-studio-ui.js');
   if(closed||busy||saved!==changes)return;
   await studio({objects,refs,names,bm,page,vp,changes,scale:live().scale,blueGroup:boundaryTask('SS')?.group||$('layer').value,redGroup:boundaryTask('RS')?.group||boundaryTask('CS')?.group||$('layer').value,...extra,
    draw:group=>{$('layer').value=group;filter();$('drawLine').click();if(sketch){sketch.studio=true;hint('Trace the boundary and close it to preview trimming and numbers.')}} ,
    apply:async next=>{
     if(saved!==changes||busy||closed||bm.changes!==changes||extra.valid&&!extra.valid())throw Error('Map changed. Reopen Plot Studio.');
     if(!commit(next,true,true))throw Error('Check layer locks, Mauja boundary and available storage.');
     await pendingRender;
     select(null);hint('Plot Studio saved. Use PDF Undo to restore the previous working map.');
     await extra.refresh?.()
    }
   })
  }catch(e){hint(e.message)}
 }
 $('studio').onclick=()=>{
  if(!refs.red.some(e=>e.o.group===$('layer').value))return openStudio();
  const labels=ring?objects.filter(o=>o.type==='text'&&o.group===$('layer').value&&/^[०-९0-9]+(?:[/.][०-९0-9]+)?$/.test(o.text.trim())&&inside(ring,{x:(o.points[0].x+o.points[2].x)/2,y:(o.points[0].y+o.points[2].y)/2})):[];
  openStudio({ids:selection?.type==='text'?selection.text:labels.length===1?labels[0].text:''})
 };
 $('xlsMap').onclick=async()=>{
  if(busy||closed||drag||sketch||tool()||offset||aligning||labels.active()){hint('Finish the active tool first.');return}
  if(selection?.type==='text'&&!selection.added&&$('text').value.trim()!==selection.text){hint('Apply or cancel the text change first.');return}
  try{
   if(mapping?.resume())return;
   mapping?.dispose();
   const {excelMapping}=await import('./rakba-ui.js');
   if(!busy&&!closed)mapping=excelMapping({initialSS:boundaryTask('SS')?.group,initialRS:boundaryTask('RS')?.group||boundaryTask('CS')?.group,openStudio,page,bm,vp,names,scale,live,button:$('xlsMap'),get objects(){return objects},get refs(){return refs},get changes(){return changes},
    applyBlue:async(next,group)=>{
     if(busy||closed||changes!==bm.changes)throw Error('Wait for the PDF editor to finish updating.');
     if(!commit(next,true))throw Error('Blue edit could not be saved. Check locks and device storage.');
     await pendingRender;
     if(!closed&&!busy){$('layer').value=group;filter();select(null);hint('Blue boundaries updated. PDF Undo reverses this edit.')}
    },
    showMap:points=>{live().focusObject(points)}
   })
  }catch(e){hint(e.message)}
 };
 $('rsSS').onclick=async()=>{
  if(busy||closed||!native||sketch||drag||tool()||offset||aligning||labels.active()){hint('Finish the active tool and choose Auto Select first.');return}
  if(selection?.type==='text'&&!selection.added&&$('text').value!==selection.text){hint('Apply or cancel the text change first.');return}
  try{
   const {reconcileUI}=await import('./reconcile-ui.js');
   if(closed||busy)return;
   const {guidedReview}=await import('./guide.js');
   guidedReview({objects,refs,names,bm,vp,scale,changes,page,
    allowed:next=>!touchesHeld(changes,next,objects,guardObjects)&&!lockedChange(changes,next,bm.styles||{})&&gis.permitPdf(bm,changes,next,guardObjects),
    focus:r=>live().focusObject(r.red||[r.label])
   },reconcileUI)
  }catch(err){hint(err.message)}
 };
 dialog.reviewRed=(query,source,normalSearch)=>{
  if(!query.trim()||busy||closed||!native||sketch||drag||tool()||offset||aligning||labels.active())return false;
  if(selection?.type==='text'&&!selection.added&&$('text').value!==selection.text)return false;
  const ids=source?.ids||[$('layer').value];
  const keys=new Set(ids.map(id=>layerKey(names.get(id))).filter(Boolean));
  const candidates=[...new Set(refs.red.filter(e=>ids.includes(e.o.group)||keys.has(layerKey(names.get(e.o.group)))).map(e=>e.o.group))];
  if(!candidates.length)return false;
  const group=candidates.includes($('layer').value)?$('layer').value:candidates[0];
  const before=changes,baseObjects=objects;
  reviewPlots({query,objects,refs,names,bm,vp,group,scale,changes,search:normalSearch,
   allowed:next=>!touchesHeld(changes,next,objects,guardObjects)&&!lockedChange(changes,next,bm.styles)&&gis.permitPdf(bm,changes,next,guardObjects),
   focus(row){
    const p=row.label,ps=row.red||[{x:p.x-30,y:p.y-30},{x:p.x+30,y:p.y+30}];
    live().focusObject(ps);hint('Red plot '+row.id+' · '+row.status)
   },
   apply(next,rows){
    if(closed||busy||changes!==before||objects!==baseObjects)throw Error('The map changed. Run the search again.');
    if(lockedChange(changes,next,bm.styles))throw Error('Unlock the blue layer first.');
    if(!gis.permitPdf(bm,changes,next,guardObjects))throw Error('A locked boundary blocks this batch. Review fewer plots.');
    if(!commit(next,true))throw Error('Could not save the changes. Check device storage.');
    live().focusObject(rows.flatMap(r=>r.red));
    batchNotice='Aligned '+rows.length+' plot(s) to red. PDF Undo reverses this batch.'
   }
  });
  return true
 };
 $('align').onclick=()=>{
  if(aligning){stopAlign();select(null);return}
  if(selection?.type==='text'&&!selection.added&&$('text').value!==selection.text){hint('Update the text before aligning lines.');return}
  if(task&&boundaryTask('SS')&&task!==boundaryTask('SS')&&!switchTask(boundaryTask('SS')))return;
  const current=selection&&refs.blue.find(l=>l.o===selection&&l.i===edgeIndex);
  labels.stop();clearWork(true);if(offset)toggleOffset(false);
  previousMode=$('mode').value;$('mode').value='line';filter();select(null);
  showExtras(false);aligning=true;$('alignBar').hidden=false;$('align').setAttribute('aria-pressed','true');
  if(current&&!bm.styles?.[current.o.group]?.lock){setBlue(current);return}
  waiting()
 };
 $('autoRed').onchange=()=>{
  try{localStorage.setItem(autoKey,$('autoRed').checked?'on':'off')}catch{}
  if(aligning&&blueEdge)setBlue(blueEdge);
  else if(aligning)waiting();
  else hint($('autoRed').checked?'Auto-align on. Drag blue corners or edges near red to snap.':'Auto-align off. Choose Align to red and pick both lines manually.')
 };
 $('nextRed').onclick=()=>{
  if(!suggestions.length)return;
  which=(which+1)%suggestions.length;previewRed(suggestions[which]);$('nextRed').blur()
 };
 $('pickBlue').onclick=()=>waiting();
 $('cancelRed').onclick=()=>{
  stopAlign();select(null);
  hint($('autoRed').checked?'Auto-align on · Blue corners and edges snap to red.':'Auto-align off · Drag freely.')
 };
 $('applyRed').onclick=()=>{
  if(!choice||!blueEdge||busy)return;
  const {next}=choice;
  finishImpact(choice,()=>{if(commit(next))clearMatch()})
 };
 const faceSources=new WeakMap();
 let lockPlots,protectedRing=false;
 function syncBoundaryLock(){
  const b=$('boundaryLock');
  lockPlots=live().plots;
  b.hidden=!native||!ring||offset||!!sketch||!!tool()||!validLoop(ring);
  const plot=!b.hidden&&workedBoundary(ring);
  protectedRing=!!plot?.locked;
  b.disabled=busy||!!live().open;
  b.textContent=protectedRing?'Unlock plot':plot?'Lock plot':'Add & lock';
  b.title=protectedRing?'Allow boundary edits':'Protect this boundary in Worked Plots';
  b.setAttribute('aria-pressed',String(protectedRing));
  if(protectedRing){pin=null;vertex=-1}
 }
 $('boundaryLock').onclick=()=>{
  if(busy||drag||!ring||live().open)return;
  const plot=workedBoundary(ring);
  if(!plot){if(useBoundary(false,true))hint('Locked in Worked Plots. Select the plot to unlock.');return}
  if(live().setBoundaryLock(plot.id,!plot.locked))hint(plot.locked?'Plot unlocked.':'Plot locked. Shared edges are protected.')
 };
 const controls=()=>{
  for(const b of [...dialog.querySelectorAll('button,select,input'),...drawer.querySelectorAll('button,select,input'),...(actionPanel?actionPanel.querySelectorAll('button,select,input'):[])])b.disabled=busy;
  syncHistory();
  $('reset').textContent=selection?.draw?'Delete line':selection?.source?'Remove copy':'Reset object';
  $('reset').disabled=busy||faceSources.has(ring)||!selection||(!selection.source&&!changes[selection.key]);
  $('task').disabled=busy||!!sketch||!!drag;
  $('mode').disabled=busy||offset||!!tool();
  $('offset').disabled=busy||!objects.some(o=>o.type==='line');
  $('repick').disabled=busy||!selection;
  $('flip').disabled=busy||!selection;
  $('save').disabled=false;$('plots').disabled=false;
  $('focus').disabled=busy||!selection;
  $('cad').disabled=busy||selection?.type!=='line'||offset;
  $('layer').classList.toggle('protected',locked());
  if(locked()){
   for(const id of ['drawLine','offset','cad','reset','workTool','newLabel','replace','text','submitLabel','removeLabel'])$(id).disabled=true;syncRail();
   hint(bm.referenceIds?.has($('layer').value)?'🔒 Reference Layer – Locked. Search or measure RS here. Select Blue to edit.':'Layer locked. Open Layers and clear Lock to edit. You can still select, measure or copy a boundary to Plots.')
  }
  $('add').disabled=busy||!ring||!validLoop(ring)||offset;
  syncBoundaryLock();
  live().setPdfBoundary(native&&!$('add').disabled);
 };
 // Search follows a new edit layer. Keep a manual search override across
 // selection, redraw and undo until the operator changes editing layer.
 let tasks=[],task=null,advanced=false;
 const boundaryTask=(role,from=task)=>tasks.find(t=>t.kind==='Boundaries'&&t.role===role&&t.family===from?.family)
  ||tasks.find(t=>t.kind==='Boundaries'&&t.role===role);
 function activate(t){
  task=t;
  $('task').hidden=advanced;$('layer').hidden=!advanced;
  $('mode').parentElement.hidden=!advanced;
  if(t){
   $('task').value=t.key;$('layer').value=t.group;
   $('task').title=t.title+' · '+(names.get(t.group)||'Page content');
  }
 }
 function refreshTasks(){
  const last=task,menu=$('task');
  tasks=editingTasks(objects,names,bm);
  for(const t of tasks){
   if(t.kind!=='Plot numbers')continue;
   // ArcGIS often emits a separate glyph per digit. Treat a contiguous
   // text run as one editable number while retaining every PDF key.
   const parts=new Map(t.items.map(o=>[o.key,o]));
   const consumed=new Set(),joined=[];
   for(const l of readLabels(t.items,names,t.group,t.role==='SS'?'blue':'red',new Set())){
    if(l.keys.length<2)continue;
    const run=l.keys.map(k=>parts.get(k)),first=run[0],end=run.at(-1);
    run.forEach(o=>consumed.add(o));
    joined.push({...first,run,text:run.map(o=>o.text).join(''),points:[first.points[0],end.points[1],end.points[2],first.points[3]]})
   }
   t.items=[...t.items.filter(o=>!consumed.has(o)),...joined]
  }
  menu.replaceChildren();
  for(const t of tasks){
   const name=names.get(t.group)||'';
   if(['CS','RS'].includes(t.role)&&/^(?:cs|rs)(?:$|[ _-])/i.test(name)&&bm.styles[t.group]?.lock==null)
    bm.styles[t.group]={...bm.styles[t.group],lock:true};
   const option=new Option((bm.styles[t.group]?.lock?'🔒 ':'')+t.title,t.key);
   option.title=name+' · '+t.items.length;
   menu.add(option)
  }
  menu.add(new Option('Individual PDF layers…','raw'));
  if(tasks.length)$('layer').add(new Option('← Editing tasks','tasks'));
  const initial=tasks.find(t=>t.key===last?.key)||boundaryTask('SS',null)||tasks[0];
  if(!initial)advanced=true;
  activate(advanced?null:initial)
 }
 function switchTask(next){
  if(sketch||drag||busy||selection?.type==='text'&&!selection.added&&$('text').value!==selection.text){
   if(task)$('task').value=task.key;
   hint('Finish the current edit before switching tasks.');return false
  }
  stopAlign();labels.stop();clearWork(true);if(offset)toggleOffset(false);
  advanced=!next;activate(next);$('mode').value='any';reference=null;
  filter();select(null);return true
 }
 $('task').onchange=()=>{
  const t=tasks.find(t=>t.key===$('task').value);
  if(!switchTask(t))return;
  if(!t){$('layer').focus();hint('Select an individual layer, or choose Editing tasks to go back.');return}
  if(!native)resume();
  dialog.pickActive=true;updateMode();hint(locked()?'Reference locked. Use Layers to review permissions.':'Tap '+t.title+' to select.')
 };
 function useGeometry(){
  if(!task||task.kind==='Boundaries'||task.kind==='Objects')return true;
  const t=boundaryTask('SS')||boundaryTask(task.role)||tasks.find(t=>t.kind==='Objects');
  if(t)return switchTask(t);
  hint('Show a boundary layer in Layers first.');return false
 }
 function writeText(next,o,p,text){
  const taskKeys=o.run?.map(part=>part.key)||next[o.key]?.taskKeys;
  commitText(next,o,p,text);
  if(taskKeys)next[o.key].taskKeys=taskKeys;
  for(const part of o.run?.slice(1)||[])commitText(next,part,part.points[0],'')
 }
 function showPick(state){
  const item=state.items[state.index],hit=item?.line;
  select(hit||null);
  if(hit?.type==="line")edgeIndex=closestEdge(hit,state.p);
  if(item?.points){
   if(item.sources)faceSources.set(item.points,faceHandles(item.sources));
   pieces=[];cutLines=[];ring=item.points;controls();draw();
    hint('Blue plot · Tap a side to edit its line.')
  }else if(hit?.type==='line'&&!pieces.length){
   const adjacent=neighbourRing(changes,visible,hit,state.p);
   if(adjacent||hit.closed&&ring!==hit.points){ring=adjacent||hit.points;controls();draw()}
  }
  if(protectedRing)hint('Plot locked. Tap Unlock plot to edit.');
  if(state.items.length>1&&!labels.active()){
   cycle=state;
   const button=$('nextPick');
   button.textContent='Next object · '+(state.index+1)+'/'+state.items.length;
   button.hidden=false
  }
 }
 $('nextPick').onclick=()=>{
  if(!cycle||busy||drag||fine||cycle.list!==visible||!dialog.pickActive||!native)return;
  if(selection?.type==='text'&&$('text').value!==selection.text){hint('Update text before selecting another object.');return}
  cycle.index=(cycle.index+1)%cycle.items.length;
  showPick(cycle)
 };
 let lastSearchGroup;
 let cycle;
 function resetCycle(){
  if(cycle)$('nextPick').hidden=true;
  cycle=null
 }
 function filter(){
  resetCycle();
  const layer=$('layer'),group=layer.value;
  if(task&&group!==task.group){
   const match=tasks.find(t=>t.group===group&&t.kind==='Boundaries')||tasks.find(t=>t.group===group);
   if(match)activate(match);else{advanced=true;activate(null)}
  }
  const searchGroup=task&&boundaryTask(task.role)?.group||group;
  if(group&&lastSearchGroup!==searchGroup){
   lastSearchGroup=searchGroup;
   if(layers.length>1)live().followLayer(searchGroup)
  }
  const {ink}=layerPen(bm,group,names.get(group)||'',objects);
  layer.parentElement.style.setProperty('--active-ink',ink);
  layer.title=layer.selectedOptions[0]?.textContent||'Editing layer';
  layer.parentElement.classList.toggle('is-locked',locked());
  pdfTargets=targets(objects.filter(o=>o.group===$('layer').value));
  visible=(task?task.items:objects).filter(o=>o.group===$('layer').value&&($('mode').value==='any'||$('mode').value===o.type))
 }
 function select(o){
  resetCycle();
  clearFine();
  if(o?.type==='line'&&edgeIndex>=o.points.length-(o.closed?0:1))edgeIndex=0;
  if(!same(selection,o)||!o){edgeIndex=0;vertex=-1;pin=null}
  if(o?.type==='line'&&!o.draw)reference=o;
  if(!same(selection,o))chosen=0;
  selection=o;pieces=[];cutLines=[];
  // Prepare the face index after the selection is visible, outside the first drag.
  if(o?.type==='line'&&native&&!locked()&&visible.length>=100&&typeof requestIdleCallback==='function'){
   const list=visible;
   requestIdleCallback(()=>{
    if(!closed&&!busy&&!drag&&selection===o&&visible===list){
     try{impactPlan(list,o,refs.types,new Map())}catch{ /* Checked on release. */ }
    }
   })
  }
  if(o?.type==='line'&&!o.closed&&!offset&&!tool()){
   try{
    pieces=splitAreas(o,visible);
    if(pieces.length)cutLines=cutContext(pieces,o,visible)
   }catch{pieces=[]}
  }
  chosen=Math.min(chosen,Math.max(0,pieces.length-1));
  ring=pieces[chosen]?.points??(o?.type==='line'?ringFor(o,visible):null);
  if(labels.editing()&&!o?.added)labels.stop();
  $('entry').hidden=locked()||o?.type!=='text'||!!o.added;
  if(o?.type==='text')$('text').value=o.text;
  hint(!objects.length?'No editable strokes or text on this page. For a scan, trace a plot with Draw.':!o?
   (visible.length?(dialog.pickActive?'Select a PDF object, then drag its handles to edit.':'Pan only. Choose Auto Select to edit a boundary or text.'):$('mode').value==='pan'?'Drag to pan. Choose Lines or Text to edit.':'No matching objects on this layer.'):
   o.type==='text'?'Drag the label or type a replacement. Edited text uses a substitute font.':
   'Drag a green diamond to add a corner. Drag a white point to move it.');
  if(o?.added&&!locked())labels.start(o,null);
  else if(labels.active())hint('Tap the next label position. Choose Place to save.');
  controls();draw()
 }
 let batchNotice='',penKey='',penBase=null,reference=null;
 function penValue(){
  return $('penMode').value==='match'?penBase:{group:penBase.group,independent:true,ink:$('lineInk').value,width:+$('lineWidth').value}
 }
 function setPenControls(p){
  $('penMode').value=p.independent?'own':'match';
  $('lineInk').value=p.ink;$('lineWidth').value=+p.width.toFixed(4);
  $('lineInk').disabled=$('lineWidth').disabled=!p.independent;
  $('fallback').hidden=!p.fallback;
 }
 function storePen(){
  if(!penKey||!penBase)return;
  const p=penValue();
  if(p.independent&&!(p.width>=.01&&p.width<=10)){hint('Enter a width between 0.01 and 10 mm.');return}
  if(sketch){draw();return}
  bm.pens[penKey]=p;
  try{localStorage.setItem(bm.key+':pens',JSON.stringify(bm.pens))}catch{hint('Line settings could not be saved on this device.')}
  live().refreshPens()
 }
 function openPen(key,sample,reset=false){
  const group=$('layer').value,name=names.get(group)||'Page content';
  penBase=layerPen(bm,group,name,objects,sample);
  const prior=bm.pens[key];
  penKey=key;$('penBar').hidden=false;
  $('penTool').textContent=key.startsWith('cut/')?'Batwara':'Draw';
  const saved=!reset&&prior&&prior.group===group?prior:null;
  if(saved&&!saved.independent)penBase={...saved,ink:bm.styles[group]?.ink||saved.ink,width:bm.styles[group]?.width||saved.width};
  setPenControls(saved?.independent?saved:penBase);
  if(!saved)storePen()
 }
 function syncPen(a){
  if(sketch||busy)return;
  const key=!native&&a.open&&a.mode==='draw'?'draw/'+a.open:
   !native&&a.activePlot&&(a.batwara||a.mode==='piece'||a.mode==='cut')?'cut/'+a.activePlot.id:'';
  if(key===penKey)return;
  if(!key){penKey='';$('penBar').hidden=true;return}
  const old=bm.pens[key]||bm.pens['draw/'+a.activePlot?.id];
  if(old&&[...$('layer').options].some(o=>o.value===old.group)){$('layer').value=old.group;filter()}
  openPen(key,reference)
 }
 $('penMode').onchange=()=>{
  if($('penMode').value==='match')setPenControls(penBase);
  else setPenControls({...penBase,independent:true,fallback:false,width:Math.min(10,Math.max(.01,penBase.width))});
  storePen()
 };
 $('lineInk').oninput=storePen;
 $('lineWidth').oninput=storePen;
 function stopLine(){
  if(!sketch)return;
  penKey='';$('penBar').hidden=true;sketch=null;syncHistory();dialog.classList.remove('drawing-line');$('drawBar').hidden=true;
  $('drawLine').setAttribute('aria-pressed','false')
 }
 $('cancelLine').onclick=()=>{stopLine();select(null)};
 $('drawLine').onclick=()=>{
  if(sketch||!useGeometry())return;
  if(busy||locked()){hint('Unlock the layer before drawing.');return}
  if(selection?.type==='text'&&!selection.added&&$('text').value!==selection.text){hint('Update text before drawing.');return}
  if(!native)resume();
  labels.stop();stopAlign();clearWork(true);if(offset)toggleOffset(false);
  $('mode').value='line';filter();select(null);
  const group=$('layer').value,name=names.get(group)||'Page content';
  const a=live();
  priorPlots=a.visible;plotTargets=targets(a.visible.map(p=>({...p,type:'line',closed:p.id!==a.open})));
  sketch={points:[],future:[],group};$('lineLayer').textContent=name;
  openPen('line',reference);
  $('drawBar').hidden=false;$('drawLine').setAttribute('aria-pressed','true');dialog.classList.add('drawing-line');
  hint('Tap the start, then tap or drag to place points. Pan with two fingers or the middle button.');draw();positionCard()
 };
 // Seed a normal, cancellable sketch. Never commit while transferring.
 dialog.fromReading=points=>{
  if(sketch||busy||closed||division||!native){hint('Finish the current tool before drawing.');return}
  const blue=boundaryTask('SS');
  if(!blue||bm.styles[blue.group]?.lock){hint('Show an unlocked SS boundary layer first.');return}
  if(task!==blue&&!switchTask(blue))return;
  if(!gis.allow(bm,points))return;
  $('drawLine').click();
  if(!sketch)return;
  sketch.points=points.map(({x,y})=>({x,y}));
  draw();hint('Measured segment · Finish line to save, or Cancel to discard.')
 };
 function aim(raw,touch){
  const ps=sketch.points,radius=(touch?16:10)/zoom;
  if(ps.length>=3&&length(raw,ps[0])<=radius)return {...ps[0],close:true};
  const guide=live().guideHit?.(raw,radius);
  return constrain(raw,guide?.point||raw,{anchor:ps.at(-1),ortho,value:$('length').value,unit:+$('units').value,scale:live().scale,snap:$('snap').value,lists:[pdfTargets,plotTargets],radius})
 }
 function placeLine(raw,touch){
  try{
   const ps=sketch.points,q=aim(raw,touch);
   if(q.close)return finishLine(true);
   if(q.x<0||q.y<0||q.x>vp.width||q.y>vp.height)throw Error('Place the point inside the page.');
   const next=[...ps,{x:q.x,y:q.y}];
   if(ps.length)checkPath(next,false);
   if(!gis.allow(bm,next))return;
   sketch.future.length=0;sketch.points=next;sketch.hover=null;draw();
   hint(next.length===1?'Tap or drag to place the next point. Pan with two fingers or the middle button.':'Finish line to save, or tap the first point to close. Undo removes the last point.')
  }catch(err){hint(err.message)}
 }
 function finishLine(close){
  if(!sketch||busy)return;
  try{
   const {points,group}=sketch;
   checkPath(points,close);
   if(!gis.allow(bm,points,close))return;
   if(sketch.studio&&!close)throw Error('Close the outline to review the plot.');
   if(sketch.studio||close&&refs.blue.some(e=>e.o.group===group)&&objects.some(o=>o.type==='text'&&o.group===group&&/[0-9०-९]/.test(o.text)&&inside(points,{x:(o.points[0].x+o.points[2].x)/2,y:(o.points[0].y+o.points[2].y)/2}))){
    stopLine();select(null);openStudio({ring:points,blueGroup:group});return
   }
   const pen=penValue();
   if(pen.independent&&pen.width<.01)throw Error('Enter a width between 0.01 and 10 mm.');
   const next=newStroke(changes,points,close,group,pen.ink,pen.width,undefined,!!pen.independent);
   if(commit(next)){chosen=sketch.chosen||0;stopLine();selection={key:next.copies.at(-1).key,index:0};edgeIndex=0;vertex=-1;pin=null;dialog.pickActive=true;updateMode()}
  }catch(err){hint(err.message)}
 }
 $('finishLine').onclick=()=>finishLine(false);
 $('closeLine').onclick=()=>finishLine(true);
 function syncHistory(){
  const mode=sketch?'Line':'PDF';
  if(bar.firstChild.textContent!==mode)bar.firstChild.textContent=mode;
  $('undo').disabled=busy||!(sketch?sketch.points:history).length;
  $('redo').disabled=busy||!(sketch?sketch.future:redo).length;
  for(const action of ['undo','redo']){
   const button=$(action),title=(action==='undo'?'Undo':'Redo')+(sketch?' line point':' PDF edit');
   if(button.title!==title){button.title=title;button.setAttribute('aria-label',title)}
  }
 }
 function moveHistory(forward){
  if(busy||drag)return;
  if(fine?.next){$('fineCancel').click();return}
  if(!sketch)return forward?step(redo,history):step(history,redo);
  const {points,future}=sketch,from=forward?future:points;
  if(!from.length)return;
  (forward?points:future).push(from.pop());
  sketch.hover=null;draw();hint('Tap to place the next point.')
 }

 function paintLine(){
  const {points:ps,hover:q}=sketch,n=ps.length;
  syncHistory();$('finishLine').disabled=n<2;$('closeLine').disabled=n<3;
  ctx.save();ctx.lineWidth=Math.max(1/zoom,penValue().width*72/25.4*bm.scale);ctx.strokeStyle=$('lineInk').value;
  ctx.beginPath();let sum=0;
  ps.forEach((p,i)=>{if(i){ctx.lineTo(p.x,p.y);sum+=length(ps[i-1],p)}else ctx.moveTo(p.x,p.y)});
  ctx.stroke();
  if(q&&n){
   ctx.beginPath();ctx.moveTo(ps.at(-1).x,ps.at(-1).y);ctx.lineTo(q.x,q.y);
   ctx.setLineDash([6/zoom,4/zoom]);ctx.stroke();ctx.setLineDash([]);sum+=length(ps.at(-1),q)
  }
  ctx.lineWidth=2/zoom;
  const pts=q&&!q.close?[...ps,q]:ps;
  pts.forEach((p,i)=>{
   ctx.fillStyle=!i?'#008363':p===q&&q.kind?'#523ab9':'white';ctx.beginPath();ctx.arc(p.x,p.y,(i?4:6)/zoom,0,2*Math.PI);ctx.fill();ctx.stroke()
  });
  ctx.restore();
  const unit=$('units'),distance=n+(n===1?' point · ':' points · ')+(scale>0?(sum*scale/+unit.value).toFixed(2)+' '+unit.selectedOptions[0].text:sum.toFixed(1)+' px');
  // The sketch readout floats above the map. Never resize the stage on hover.
  if(sketch.lastPoints!==ps||sketch.lastCount!==n){
   sketch.lastPoints=ps;sketch.lastCount=n;sketch.parts=[];
   if(!sketch.studio&&n>=2)try{sketch.parts=previewCut(ps,sketch.group,visible)}catch{hint('Could not measure this cut. Check the outline.')}
  }
  const parts=sketch.parts;
  if(parts.length>1){
   const selected=sketch.chosen=Math.min(sketch.chosen||0,parts.length-1);
   ctx.save();ctx.font='bold '+14/zoom+'px system-ui';ctx.textAlign='center';ctx.textBaseline='middle';
   parts.forEach((part,i)=>{
    ctx.beginPath();part.points.forEach(p=>ctx.lineTo(p.x,p.y));ctx.closePath();
    ctx.fillStyle=i===selected?'#00836338':'#46469414';ctx.fill();
    ctx.fillStyle=i===selected?'#00634f':'#34316f';ctx.strokeStyle='white';ctx.lineWidth=3/zoom;
    ctx.strokeText(String(i+1),part.at.x,part.at.y);ctx.fillText(String(i+1),part.at.x,part.at.y)
   });
   ctx.restore();
   meter(parts.map((f,i)=>({name:'Part '+(i+1),pixels:f.pixels})),selected,'',{parts,selected,key:sketch,canFit:n===2&&parts.length===2&&parts[0].parent===parts[1].parent});
   return
  }
  if(pts.length<3)meter([{name:distance}]);
  else meter(validLoop(pts)?[{name:'If closed',pixels:area(pts)}]:[{name:'Check boundary'}],-1,distance);
 }
 let fine=null;
 const fineBar=$('fineBar');
 function clearFine(){
  if(fine){
   $('boundaryLock').disabled=busy||!!live().open;
   $('add').disabled=busy||!ring||!validLoop(ring)||offset;
  }
  fine=null;fineBar.hidden=true
 }
 function startFine(){
  clearFine();
  if(!native||busy||locked()||protectedRing||selection?.type!=='line'||selection.filled||vertex<0||selection.bends?.some(([a,b])=>a<=vertex&&vertex<=b||b===selection.points.length&&vertex===0))return;
  const origin=selection.points[vertex];
  if(!origin)return;
  const blue=refs.types.get(selection)==='blue';
  const hits=blue?pointTargets(origin,refs.red,56/zoom):[];
  fine={origin,position:origin,hits,cursor:-1,object:selection,index:vertex};
  $('fineRed').hidden=!blue;
  $('fineRed').textContent='Snap to red';
  $('fineApply').disabled=true;
  $('fineInfo').textContent='Point '+(vertex+1);
  const steps=$('fineStep'),units=scale>0?'m':'px';
  if(steps.dataset.unit!==units){
   steps.dataset.unit=units;steps.replaceChildren();
   for(const [label,v] of scale>0?[['1 cm',.01],['5 cm',.05],['10 cm',.1],['0.5 m',.5],['1 m',1]]:[['0.1 px',.1],['1 px',1],['5 px',5]])steps.add(new Option(label,v));
   steps.selectedIndex=1
  }
  fineBar.hidden=false;
  hint('Use the arrows to adjust this point. Apply saves the preview.')
 }
 function previewPoint(q,hit=null){
  if(!fine||busy||drag||locked()||protectedRing)return;
  const f=fine;
  try{
   f.motion??=motion({selection,visible,types:refs.types,pts:[f.origin],ring,bm,vp});
   const trial=f.motion.fit(new Map([[nodeId(f.origin),q]]),true);
   if(trial.limited)throw Error('This position would cross or collapse an edge.');
   const next=trial.moves&&applySide(changes,f.motion.lines,trial.moves);
   if(next){
    if(touchesHeld(changes,next,objects,guardObjects))throw Error('This point belongs to a retained plot.');
    if(gis.lockedPlotConflict(live().plots,changes,next,guardObjects))throw Error('A locked plot shares this boundary.');
    if(!gis.permitPdf(bm,changes,next,guardObjects))throw Error('Outside the locked boundary.')
   }
   f.position=q;f.moves=trial.moves;f.redPoint=hit;f.next=next;
   const distance=length(f.origin,q);
   $('fineInfo').textContent=(hit?hit.kind+' '+(f.cursor+1)+'/'+f.hits.length:'Move')+' · '+(scale>0?(distance*scale).toFixed(3)+' m':distance.toFixed(2)+' px');
   hint('Preview only. Apply saves this point and its connected edges.');
   draw()
  }catch(error){
   f.position=f.origin;f.moves=f.redPoint=f.next=null;
   $('fineInfo').textContent='No change';
   draw();hint(error.message)
  }
 }
 $('fineRed').onclick=()=>{
  if(!fine)return;
  if(!fine.hits.length){hint('No other Red target nearby. Show Red or zoom out and reselect this corner.');return}
  fine.cursor=(fine.cursor+1)%fine.hits.length;
  const hit=fine.hits[fine.cursor];
  $('fineRed').textContent=fine.hits.length>1?'Next red':'Snap to red';
  previewPoint(hit.point,hit)
 };
 for(const b of fineBar.querySelectorAll('[data-step]'))b.onclick=()=>{
  if(!fine)return;
  const [dx,dy]=b.dataset.step.split(',').map(Number);
  previewPoint(nudgePoint(fine.position,dx,dy,+$('fineStep').value/(scale||1),live().viewport().rotation||0))
 };
 $('fineCancel').onclick=()=>{clearFine();vertex=-1;pin=null;draw();hint('Point preview cancelled.')};
 $('fineApply').onclick=()=>{
  if(!fine?.next||busy||drag||locked()||protectedRing||fine.object!==selection||fine.index!==vertex)return;
  finishImpact(fine,()=>{const next=fine.next;clearFine();vertex=-1;pin=null;if(!commit(next))draw()})
 };
 const impactBadge=document.createElement('div');
 impactBadge.className='bm-impact-live';impactBadge.hidden=true;stage.append(impactBadge);
 function readImpact(step){
  const source=step===choice?blueEdge?.o:selection;
  const moves=step?.junction?.moves||step?.moves;
  if(!source||source.type!=='line'||!moves)return;
  const lines=step.junction?.others||step.snap?.lines||step.motion?.lines||step.lines;
  if(!lines)return;
  const midpoint=step.junction?step.mid:null;
  const key=[...moves.keys()].join('|');
  if(step.planKey!==key||step.planSource!==source){
   const survey=tasks.find(t=>t.kind==='Boundaries'&&t.items.includes(source))||task;
   const labels=survey?tasks.filter(t=>t.role===survey.role&&t.kind==='Plot numbers'&&t.family===survey.family).flatMap(t=>t.items):[];
   step.impact=impactPlan(visible,source,refs.types,moves,midpoint,labels,midpoint?[...lines,source]:lines);
   step.planKey=key;step.planSource=source
  }
  const rows=step.impact?.read(moves)||[];
  if(rows.length<2&&lines.length+(midpoint?1:0)<2)return;
  const replacements=new Map();
  for(const line of lines)replacements.set(line.carrier||line,line.points.map(p=>moves.get(nodeId(p))||p));
  if(step.junction)replacements.set(source,step.shape.points);
  return {rows:measuredRows(rows,replacements),faces:rows,replacements,graph:step.impact?.graph}
 }
 function inspect(){
  if(!inspector.active)return;
  const a=live(),unit=a.scale;
  const dist=n=>unit>0?(n*unit).toFixed(3)+' m':n.toFixed(1)+' px';
  const size=n=>measurement(n,unit);
  const layer=task?.title||$('layer').selectedOptions[0]?.textContent||'PDF';
  const rows=[];
  let title='Auto Select',hero,note='';
  const parts=(list,i)=>{
   if(!list?.length)return;
   hero=['Part '+(i+1),size(list[i]?.pixels)];
   rows.push(['Total',size(list.reduce((n,f)=>n+f.pixels,0))]);
   list.forEach((f,j)=>rows.push([f.name||'Part '+(j+1),size(f.pixels)]))
  };
  if(!native){
   title=a.batwara?'Batwara':measuring?'Measure':'Map tools';
   if(a.batwara)parts(surveyArea(a),chosen);
   else note=measuring?'Use the Measure panel to check distances and angles.':'Choose Auto Select to inspect a PDF boundary.'
  }else if(sketch){
   title='Draw line';
   const ps=sketch.points,q=sketch.hover;
   let total=0,segment=0;
   for(let i=1;i<ps.length;i++)total+=segment=length(ps[i-1],ps[i]);
   if(q&&ps.length)total+=segment=length(ps.at(-1),q);
   hero=['Total length',dist(total)];
   rows.push(['Points',ps.length],['Last segment',dist(segment)]);
   if(sketch.parts?.length>1)parts(sketch.parts,sketch.chosen||0);
   else if(ps.length>=3&&validLoop(ps))rows.push(['If closed',size(area(ps))])
  }else if(aligning){
   title='Align to Red';
   if(choice){hero=['Maximum move',dist(choice.max)];rows.push(['Blue paths',choice.shapes.length])}
   else note=blueEdge?'Select a red reference line.':'Select a blue edge.'
  }else if(offset||tool()){
   title=offset?'Offset':$('workTool').selectedOptions[0]?.textContent;
   note=$('area').textContent
  }else if(selection?.type==='text'||labels.active()){
   title='Plot text';
   if(selection?.type==='text')hero=['Selected text',selection.text]
  }else if(selection){
   title=!caption.hidden&&caption.textContent||'Selected boundary';
   const step=drag||fine;
   if(inspectParts?.length>1)parts(inspectParts,Math.min(chosen,inspectParts.length-1));
   else if(inspectRing){
    const ps=inspectRing,current=area(ps),before=area(ring);
    hero=['Current Rakba',size(current)];
    if(step?.shape||step?.moves)rows.push(['Before edit',size(before)],['Change',changeText(current,before,unit)||'0']);
    rows.push(['Perimeter',dist(ps.reduce((n,p,i)=>n+length(p,ps[(i+1)%ps.length]),0))],['Corners',ps.length],['Boundary','Closed'])
   }else if(ring)note='Check the outline for gaps or crossings.';
   else{
    title='Selected line';
    const ps=step?.shape?.points||selection.points.map(point);
    hero=['Length',dist(edges(selection,ps).reduce((n,[u,v])=>n+length(u,v),0))];
    rows.push(['Points',ps.length],['Boundary','Open'])
   }
   if(vertex>=0&&selection.points[vertex]){
    const origin=selection.points[vertex];
    rows.push(['Point',vertex+1],['Movement',dist(length(origin,point(origin)))])
   }
   if(locked()||protectedRing)rows.push(['Protection','Locked'])
  }else{
   title=dialog.pickActive?'Auto Select':'Pan';
   note='Select a plot to see its area and perimeter. Select a line or label to inspect it.'
  }
  if(hero&&title!=='Plot text'&&(!unit||a.excelEstimate))note=unit?'Approximate scale from Excel.':'Set the map scale to see Rakba in decimal and lengths in metres.';
  inspector.show(title,layer,hero,rows,inspectImpact,note)
 }
 function liveImpact(step){
  impactBadge.hidden=true;
  if(!step)return;
  try{
   const info=readImpact(step);
   if(!info||info.rows.length<2)return;
   const {items,unit,total}=inspectImpact=impactText(info.rows,live().scale);
   const text=items.slice(0,3).map(([name,,after,delta])=>name+' · '+after+' ('+delta+')').join('  /  ')+(items.length>3?' +'+(items.length-3)+' more':'')+'\n'+unit+' · Net change '+total[3];
   if(impactBadge.textContent!==text)impactBadge.textContent=text;
   impactBadge.hidden=false
  }catch{ /* Recheck at release before writing. */ }
 }
 function finishImpact(step,save){
  if(closed||busy||bm.changes!==changes)return;
  impactBadge.hidden=true;
  // Drag release and the existing Apply buttons are the only commit points.
  let valid;
  try{
   const info=readImpact(step);
   valid=!info?.rows.length||verifyImpact(info.graph,info.faces,info.replacements);
   if(!valid&&step.motion&&!step.snap&&step.moves){
    // Preserve the exact pointer target. Materialize implicit intersections
    // only if the ordinary edit failed and the rebuilt neighbours all close.
    const pinned=anchorJunctions(step.motion.lines,step.moves,info.faces);
    if(pinned){
     const repaired=readImpact({...step,motion:{...step.motion,lines:pinned}});
     if(repaired&&verifyImpact(info.graph,info.faces,repaired.replacements)){
      if(step===fine)step.next=applySide(changes,pinned,step.moves);
      step.motion={...step.motion,lines:pinned};
      valid=true
     }
    }
   }
  }catch{valid=null}
  if(!valid){
   if(step===choice)clearMatch();
   if(step===fine)clearFine();
    draw();hint(valid===null?'Could not check the shared boundary. Reselect the edge.':'Edit not saved: the shared boundary could not be verified. Try a smaller move or move its junction.');
    return
  }
  try{save()}catch(err){draw();hint(err.message)}
 }
 const point=p=>(drag||fine)?.moves?.get(nodeId(p))||p;

 // Keep the selection UI out of document flow. Resizing the stage
 // here would recenter the PDF between hit testing and painting its handles.
  const card=document.createElement('div'),caption=document.createElement('b'),mobileCaption=document.createElement('b');
  card.className='bm-selection-card';card.hidden=true;
  caption.className='bm-selected-number';
  mobileCaption.className='bm-selected-number bm-mobile-caption';mobileCaption.hidden=true;
  const leftPanel=body.closest('.workbench')?.querySelector('.control-panel');
  actionPanel=document.createElement('section');
  actionPanel.className='pdf-selection-actions';actionPanel.hidden=true;
  actionPanel.append(caption);
  if(leftPanel)leftPanel.prepend(actionPanel);
  else dialog.append(actionPanel);
  dialog.append(card);
  const actionHomes=['add','boundaryLock'].map(id=>{
   const node=$(id),home=document.createComment(id);
   node.before(home);return {node,home}
  });
  const homes=['fineBar','readout','area','nextPick','reset','drop','straight','hint','detached'].map(id=>{
   const node=$(id),home=document.createComment(id);
   node.before(home);return {node,home}
  });
 let cardTop=false,cardRing,cardTasks,cardGroup;
 function positionCard(){
  if(card.hidden&&!sketch)return;
  const box=stage.getBoundingClientRect();
  if(!box.height||!box.width)return;
  const pad=5;
  if(sketch){
   const meterStyle=$('readout').style;
   meterStyle.setProperty('--draw-left',(box.left+pad)+'px');
   meterStyle.setProperty('--draw-top',(box.top+pad)+'px');
   meterStyle.setProperty('--draw-width',Math.max(0,box.width-2*pad)+'px');
   meterStyle.setProperty('--draw-height',Math.max(44,box.height*.35)+'px');
   return
  }
  card.style.left=(box.left+pad)+'px';
  card.style.width=(box.width-2*pad)+'px';
  card.style.top=(cardTop?box.top+pad:box.bottom-pad)+'px';
  card.style.transform=cardTop?'none':'translateY(-100%)'
 }
 function selectionCard(){
   const active=native&&dialog.pickActive&&!sketch&&!offset&&!aligning&&!tool()&&!labels.active()&&selection?.type!=='text';
   dialog.classList.toggle('selection-actions-active',active);
   actionPanel.hidden=!active;
   if(active===card.hidden){
    card.hidden=!active;
    if(active){
      for(const {node} of homes)card.append(node);
      $('readout').prepend(mobileCaption);
      if(leftPanel)actionPanel.append($('add'),$('boundaryLock'));
      else card.append($('add'),$('boundaryLock'));
      positionCard()
    }else{
      mobileCaption.remove();
      for(const {node,home} of homes)home.after(node);
      for(const {node,home} of actionHomes)home.after(node);
      cardRing=cardTasks=cardGroup=null
    }
   }
   if(!active)return
  const group=$('layer').value;
  if(cardRing===ring&&cardTasks===tasks&&cardGroup===group)return;
  cardRing=ring;cardTasks=tasks;cardGroup=group;
   caption.hidden=false;caption.textContent=task&&['RS','SS','CS'].includes(task.role)?'Selected '+task.role+' boundary':'Selected boundary';
   mobileCaption.hidden=true;mobileCaption.textContent='';
   if(!ring||!task||!['RS','SS','CS'].includes(task.role))return;
  const box=selectionBounds(ring);
  const sources=tasks.filter(t=>t.role===task.role&&t.kind==='Plot numbers'&&t.family===task.family);
  let label='';
  for(const source of sources)for(const obj of source.items){
   const [a,,b]=obj.points;
   if(!b)continue;
   const x=(a.x+b.x)/2,y=(a.y+b.y)/2;
   if(x<box.x||x>box.x+box.width||y<box.y||y>box.y+box.height||!inside(ring,{x,y}))continue;
   if(label)return;
   label=obj.text.trim()
  }
   if(label){caption.textContent=task.role+' '+label;mobileCaption.textContent=task.role+' '+label;mobileCaption.hidden=false}
 }
 const cardResize=new ResizeObserver(positionCard);
 cardResize.observe(stage);
 window.addEventListener('resize',positionCard,{signal:events.signal});
 function draw(){
  if(cycle&&(!native||!dialog.pickActive||fine||sketch||offset||aligning||tool()||labels.active()||cycle.list!==visible||cycle.items[cycle.index].line!==selection))resetCycle();
  selectionCard();
  if(fine&&(fine.object!==selection||fine.index!==vertex||!native||busy||locked()||protectedRing||sketch||aligning||offset||tool()))clearFine();
  if(fine){
   $('fineApply').disabled=!fine.next;
   $('boundaryLock').disabled=!!fine.next||!!live().open;
   $('add').disabled=!!fine.next||!ring||!validLoop(ring)
  }
  inspectRing=inspectParts=inspectImpact=null;
  liveImpact(aligning?choice:drag||fine);
  paintSelection(drag||fine);
  inspect()
 }
 function paintSelection(drag){
  const w=view.clientWidth,h=view.clientHeight,dpr=Math.min(2,window.devicePixelRatio||1);
  if(!w||!h||selection&&!selection.points)return;
  if(view.width!==Math.round(w*dpr)||view.height!==Math.round(h*dpr)){view.width=Math.round(w*dpr);view.height=Math.round(h*dpr)}
  const m=project();zoom=live().viewport().scale;
  const focus=native&&!offset&&vertex>=0&&selection?.points[vertex]?point(selection.points[vertex]):null;
  pin=null;lens.show(focus,focus&&m.transformPoint(focus));
  ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,w,h);ctx.transform(m.a,m.b,m.c,m.d,m.e,m.f);
  if(!native){
   if(marker){
    ctx.save();ctx.strokeStyle='#6841c5';ctx.lineWidth=2/zoom;
    if(marker.anchor){ctx.beginPath();ctx.moveTo(marker.anchor.x,marker.anchor.y);ctx.lineTo(marker.x,marker.y);ctx.setLineDash([6/zoom,3/zoom]);ctx.stroke();ctx.setLineDash([])}
    const r=6/zoom;ctx.beginPath();
    if(marker.kind==='Midpoint'){ctx.moveTo(marker.x,marker.y-r);ctx.lineTo(marker.x+r,marker.y+r);ctx.lineTo(marker.x-r,marker.y+r);ctx.closePath()}
    else if(marker.kind)ctx.rect(marker.x-r,marker.y-r,2*r,2*r);
    else ctx.arc(marker.x,marker.y,r,0,Math.PI*2);
    ctx.fillStyle='#ffffffc0';ctx.fill();ctx.stroke();ctx.restore()
   }
   return
  }
  if(sketch){paintLine();return}
  if(!selection||!ring||offset||aligning||tool()||labels.active())meter();
  if(labels.active()&&!drag){labels.preview(ctx,zoom);return}
  if(aligning){paintAlign();return}
  if(tool()){renderWork();return}
  const o=selection;
  const usable=o?.type==='line'&&!busy&&!offset&&!locked()&&!protectedRing;
  $('drop').disabled=!usable||vertex<0||!!fine?.next;
  $('straight').hidden=!usable||!o.bends?.some(([a,b])=>a<=edgeIndex&&edgeIndex<b);
  if(!o){if(offset)drawOffset();$('area').textContent=objects.length?'':'No vector objects';return}
  const points=drag?.shape?.points||o.points.map(point);
  function path(pts,closed){
   ctx.beginPath();pts.forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));if(closed)ctx.closePath();
  }
  if((drag?.moves||drag?.junction)&&o.type==='line'){
   const nearby=drag.junction?.preview.map(([,shape])=>shape)||drag.snap?.shapes||drag.motion?.lines.filter(l=>l!==o).map(l=>({closed:l.closed,points:l.points.map(point)}))||[];
   ctx.save();ctx.strokeStyle='#008469';ctx.lineWidth=1.8/zoom;ctx.setLineDash([5/zoom,3/zoom]);
   for(const l of nearby){path(l.points,l.closed);ctx.stroke()}
   ctx.restore()
  }
  if(offset){$('area').textContent='Offset preview';drawOffset(path);return}
  if(ring){
   const moving=drag?.moves||drag?.shape;
   if(pieces.length){
    let parts=pieces;
    if(moving){
     const joined=new Map(drag.junction?.preview||[]);
     const moved=cutLines.map(l=>l===o?{...o,points}:{...l,points:joined.get(l)?.points||l.points.map(point)});
     try{parts=splitAreas(moved[cutLines.indexOf(o)],moved)}catch{parts=[]}
    }
    inspectParts=parts;
    if(parts.length===1)inspectRing=parts[0].points;
    for(const [i,f] of parts.entries()){
     path(f.points,true);ctx.fillStyle=i===chosen?'#00866932':'#313b9616';ctx.fill();
     ctx.strokeStyle=i===chosen?'#008469':'#383e87';ctx.lineWidth=(i===chosen?2:1)/zoom;ctx.stroke();
    }
    const occupied=[];
    for(const [i,f] of parts.entries()){
     const pos=m.transformPoint(f.at),text=(i+1)+' · '+measurement(f.pixels,scale);
     ctx.save();ctx.setTransform(dpr,0,0,dpr,0,0);ctx.font='600 12px system-ui';ctx.textAlign='center';ctx.textBaseline='middle';
     const half=ctx.measureText(text).width/2+6;
     if(pos.x>=half&&pos.x<=w-half&&pos.y>=12&&pos.y<=h-12&&!occupied.some(q=>Math.abs(q.x-pos.x)<q.half+half&&Math.abs(q.y-pos.y)<24)){
      occupied.push({x:pos.x,y:pos.y,half});ctx.fillStyle=i===chosen?'#006858':'#303669';ctx.fillRect(pos.x-half,pos.y-11,2*half,22);
      ctx.fillStyle='white';ctx.fillText(text,pos.x,pos.y)
     }
     ctx.restore()
    }
    if(parts.length===1)meter([{name:'Area',pixels:parts[0].pixels}]);
    else if(parts.length)meter(parts.map((f,i)=>({name:'Part '+(i+1),pixels:f.pixels})),moving?-1:chosen,'',{parts,selected:Math.min(chosen,parts.length-1),key:o.key+'/'+o.index,flags:moving||fine?[]:smallParts(parts,live().scale),review:reviewFragments});
    else meter([{name:'Divider open · reconnect the ends'}]);
   }else{
    const pts=drag?.shape?(o.closed?points:ringFor({...o,points},visible.map(x=>x===o?{...o,points}:x))):ring.map(point);
    const valid=pts&&validLoop(pts);
    if(pts){path(pts,true);ctx.fillStyle=valid?'rgba(0,165,134,.16)':'rgba(221,54,36,.2)';ctx.fill();ctx.strokeStyle='#078b79';ctx.lineWidth=1.6/zoom;ctx.stroke()}
    if(valid){
     inspectRing=pts;
     const a=area(pts),original=area(ring),delta=moving&&changeText(a,original,scale);
     meter([{name:o.closed?'Area':'Adjacent area',pixels:a}],-1,delta?'Before '+measurement(original,scale)+' · '+delta:'')
    }else meter([{name:'Check the outline for gaps or crossings'}])
   }
  }else if(o.type==='line'){
   const n=edges(o,points).reduce((v,[a,b])=>v+length(a,b),0);
   $('area').textContent='Open line · '+(scale>0?(n*scale).toFixed(3)+' m':n.toFixed(1)+' px')+' · No closed area. Reach both boundaries to split.'
  }else $('area').textContent='Text · '+o.text;
  const handles=faceSources.get(ring);
  if(handles&&!offset){
   if(usable)for(const {pt} of handles){
    const v=point(pt);
    ctx.beginPath();ctx.arc(v.x,v.y,5/zoom,0,Math.PI*2);ctx.fillStyle='#fff';ctx.strokeStyle='#5045c5';ctx.fill();ctx.stroke()
   }
   return
  }
  path(points,o.closed||o.type==='text');ctx.strokeStyle='#5045c5';ctx.lineWidth=2.5/zoom;ctx.stroke();
  if(locked()){pin=null;return}
  if(o.type==='line'&&drag?.shape){
   const mid=drag.shape.corner||span(drag.shape,drag.start).mid;
   ctx.fillStyle='#008469';ctx.beginPath();ctx.arc(mid.x,mid.y,7/zoom,0,Math.PI*2);ctx.fill();return
  }
  if(usable&&!drag?.moves){
   for(const {mid} of grips(o,zoom)){
    ctx.save();ctx.translate(mid.x,mid.y);ctx.rotate(Math.PI/4);ctx.fillStyle='#008469';ctx.strokeStyle='white';ctx.lineWidth=1.5/zoom;
    ctx.fillRect(-5/zoom,-5/zoom,10/zoom,10/zoom);ctx.strokeRect(-5/zoom,-5/zoom,10/zoom,10/zoom);ctx.restore()
   }
  }
  if(o.type==='line')for(const [i,p] of points.entries()){
   if(o.bends?.some(([a,b])=>a<i&&i<b))continue;
   ctx.beginPath();ctx.arc(p.x,p.y,5/zoom,0,Math.PI*2);ctx.fillStyle='#fff';ctx.fill();ctx.stroke()
  }
  if(drag?.snap)paintAlign();
  if(drag?.redPoint){
   const {point:p,target:t,corner}=drag.redPoint;
   ctx.save();ctx.beginPath();ctx.moveTo(t.a.x,t.a.y);ctx.lineTo(t.b.x,t.b.y);
   ctx.lineWidth=3/zoom;ctx.strokeStyle='#cb263acc';ctx.stroke();
   ctx.beginPath();ctx.arc(p.x,p.y,(corner?9:7)/zoom,0,Math.PI*2);ctx.strokeStyle='#00785c';ctx.stroke();ctx.restore()
  }
  if(focus)pin=drawPin(ctx,m.transformPoint(focus),dpr,stage);
 }
 async function render(previousRefs){
  if(closed)return;
  repairDraft=null;clearMatch();busy=true;controls();const list=[],g=base.getContext('2d'),config=live().config;
  renderedConfig=config;g.bmEdits=renderer(changes,list);
  try{
   await page.render({canvas:base,canvasContext:g,viewport:vp,intent:'print',bmEditor:true,...config?{optionalContentConfigPromise:Promise.resolve(config)}:{}}).promise;
   if(closed)return;
   const added=(changes.labels||[]).filter(l=>l.group==='base'||config?.getGroup?.(l.group)?.visible!==false).map(l=>labelObject(l,labelScale));
   guardObjects=list;objects=[...added.reverse(),...list.filter(o=>!o.removed)];clearWork();
   // Optional-content membership paths can reference several layer IDs.
   for(const o of objects)if(o.group.includes(',')&&o.group.split(',').some(id=>bm.referenceIds?.has(id))){
    bm.referenceIds.add(o.group);
    bm.styles[o.group]={...bm.styles[o.group],lock:!bm.referenceUnlocked}
   }
   refs=segments(objects,names,bm.styles||{},bm.referenceIds);
   const alert=$('detached');
   alert.hidden=true;alert.onclick=null;
   if(previousRefs?.blue&&previousRefs!==refs){
    try{
     const tips=detachedTips(previousRefs,refs);
     if(tips.length){
      let i=0;alert.hidden=false;
      alert.textContent=tips.length+' open Blue end'+(tips.length===1?'':'s')+' · Show';
      alert.onclick=()=>{
       const p=tips[i];live().focusObject([p]);hint('Open Blue end '+(i+1)+' of '+tips.length+'. Check the join or undo the edit.');
       i=(i+1)%tips.length
      }
     }
    }catch{alert.hidden=false;alert.textContent='Check Blue connections';alert.onclick=()=>hint('Could not verify the edited edges. Inspect the area before export.')}
   }
   {
    const previous=$('layer').value;
    $('layer').replaceChildren();
    const groups=new Map();
    for(const o of objects)groups.set(o.group,(groups.get(o.group)||0)+1);
    for(const id of names.keys())if(!groups.has(id)&&config?.getGroup?.(id)?.visible!==false)groups.set(id,0);
    if(!groups.size)groups.set('base',0);
    for(const [id,count] of groups)$('layer').add(new Option((bm.styles?.[id]?.lock?'🔒 ':'')+(names.get(id)||(id==='base'?'Page content':id))+' · '+count,id));

    if(groups.has(previous))$('layer').value=previous;
    else{
     const blue=bm.referenceIds?.size?refs.blue.find(e=>groups.has(e.o.group)&&!bm.styles[e.o.group]?.lock):null;
     const initial=blue?.o.group||layers.find(l=>l.key===live().searchLayer)?.ids.find(id=>groups.has(id));
     if(initial)$('layer').value=initial
    }

   }
   refreshTasks();
   $('studio').textContent='Plot Studio';
   remindRetention();
   filter();busy=false;select(visible.find(o=>same(o,selection))||null);
   if(batchNotice){hint(batchNotice);batchNotice=''}
   if(aligning)waiting();
   if(penKey){setPenControls(penValue())}
   if(startOffset){startOffset=false;resume(true)}else if(!native)updateMode()
  }catch(err){$('area').textContent='Could not draw this PDF';hint(err.message);$('save').disabled=false}
 }
 function commit(next,checkAffected=false,studio=false){
  if(!studio&&touchesHeld(changes,next,objects,guardObjects)){hint('Keep the retained boundary and label in place. End the new line at its edge.');return false}
  if(busy)return;
  if(!checkAffected&&locked()){hint('Unlock this layer first.');return false}
  const prev=changes;
  if(!persist(next))return false;
  history.push(prev);if(history.length>50)history.shift();redo.length=0;return true
 }
 function updateText(){
  if(selection?.type!=='text'||$('text').value===selection.text)return;
  if(!$('text').value.trim()){hint('Enter a label first.');return}
  const next={...changes};writeText(next,selection,selection.points[0],$('text').value);commit(next)
 }
 $('replace').onclick=updateText;
 $('text').onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();updateText()}};
 function step(from,to){
  const next=from.at(-1);if(!next||busy)return;
  const prev=changes;
  if(persist(restoreLand(prev,next))){syncDivision(prev,next);to.push(prev);from.pop()}
 }
 $('undo').onclick=()=>moveHistory(false);
 $('redo').onclick=()=>moveHistory(true);
 $('reset').onclick=()=>{
  const next={...changes},o=selection;
  for(const key of next[o.key]?.taskKeys||[])delete next[key];
  for(const part of o.run||[])delete next[part.key];
  if(o.source){
   delete next[o.key];next.copies=next.copies.filter(c=>c.key!==o.key);
   if(!next.copies.length)delete next.copies
  }else if(o.type==='text')delete next[o.key];
  else{
   const restore=new Map(o.points.map((p,i)=>[nodeId(p),o.original[i]]));
   for(const item of visible)if(item.type==='line'&&next[item.key]){
    const patch={...next[item.key]};
    item.points.forEach((p,i)=>{
     const to=restore.get(nodeId(p));
     if(to&&length(to,item.original[i])<.001)delete patch[p.at]
    });
    if(Object.keys(patch).length)next[item.key]=patch;else delete next[item.key]
   }
  }
  commit(next)
 };
 $('layer').onchange=$('mode').onchange=()=>{
  if($('layer').value==='tasks'){switchTask(boundaryTask('SS')||tasks[0]);return}
  stopAlign();labels.stop();clearWork(true);if(offset)toggleOffset(false);filter();select(null);reference=null;if(penKey&&!sketch)openPen(penKey,null,true)};
 function coords(e){const box=view.getBoundingClientRect();return{x:e.clientX-box.left,y:e.clientY-box.top}}
 // A divided parcel can consist entirely of open vector strokes. Resolve
 // the tapped face from the live network, never from a saved preview.
 // Use the current visible paths while working in the editor, including
 // unexported changes. Build only on first use after an edit.
 let measuredList,measuredEdges;
 dialog.measureEdges=()=>{
  if(measuredList!==objects){
   const data=[];
   for(const line of objects){
    if(line.type!=='line'||line.filled||line.removed||bm.styles?.[line.group]?.opacity===0)continue;
    for(const [a,b] of edges(line))data.push(a.x,a.y,b.x,b.y,.5)
   }
   measuredEdges=data.length?Float32Array.from(data):null;measuredList=objects
  }
  return measuredEdges
 };
 let faceCache;
 // PDF renders replace the visible list. Keep the bounds local to that
 // list so switching layers, undoing and editing invalidate them together.
 let hitList,hitBounds;
 function pickObjects(p,radius){
  if(visible.length<100)return visible;
  if(hitList!==visible){
   hitBounds=visible.map(o=>o.type==='line'?selectionBounds(o.points):null);
   hitList=visible
  }
  return visible.filter((o,i)=>{
   const b=hitBounds[i];
   return !b||p.x>=b.x-radius&&p.x<=b.x+b.width+radius&&p.y>=b.y-radius&&p.y<=b.y+b.height+radius
  })
 }
 function dividedFace(p){
  if(faceCache?.visible!==visible){
   const lines=visible.filter(o=>o.type==='line'&&!o.filled&&!o.removed&&refs.types.get(o)==='blue');
   faceCache={visible,pick:null};
   if(lines.length>1)faceCache.pick=parcelPicker(lines,outlines(lines,vp.width,vp.height,true),vp.width*vp.height*.96)
  }
  return faceCache.pick?.(p)
 }
 function faceHandles(sources){
  const result=[],seen=new Set();
  for(const {line,a,b,u,v} of sources){
   for(const pt of [u,v]){
    if(seen.has(pt)||Math.min(length(pt,a),length(pt,b))>1e-5)continue;
    seen.add(pt);
    const i=line.points.indexOf(pt);
    if(i>=0&&!line.bends?.some(([l,r])=>l<i&&i<r))result.push({line,pt})
   }
  }
  return result
 }
 const down=e=>{
  if(!native||live().mode!=='pan'||busy||drag||e.button!==0||$('mode').value==='pan')return;
  if(selection?.type==='text'&&!selection.added&&$('text').value!==selection.text){hint('Update text before moving or selecting another object.');return}
  const at=coords(e),p=world(at),radius=(e.pointerType==='touch'?17:9)/zoom;
  if(e.target.closest('button,input,select,a'))return;
  if(fine?.next){
   e.preventDefault();e.stopImmediatePropagation();stage.setPointerCapture(e.pointerId);
   beginPan(e,at);hint('Apply or cancel the point preview before selecting another point.');return
  }
  if(fine)clearFine();
  if(aligning||sketch){
   e.preventDefault();e.stopImmediatePropagation();dialog.querySelector(':focus')?.blur();stage.setPointerCapture(e.pointerId);
   drag={id:e.pointerId,alignTap:true,lineTap:!!sketch,placing:!!sketch?.points.length&&!e.shiftKey,at,p,r:e.pointerType==='touch'?22/zoom:13/zoom,viewport:live().viewport()};
   return
  }
  if(labels.active()&&!labels.editing()){e.preventDefault();e.stopImmediatePropagation();labels.position(p);return}
  if(!dialog.pickActive&&!tool()&&!offset&&!labels.active()){
   e.preventDefault();e.stopImmediatePropagation();stage.setPointerCapture(e.pointerId);beginPan(e,at);return
  }
  // Commit a pick only after a stationary release. A pinch cancels this callback.
  const pickOnTap=()=>{
   const list=visible;
   e.preventDefault();e.stopImmediatePropagation();stage.setPointerCapture(e.pointerId);
   beginPan(e,at,()=>{
    if(!native||busy||visible!==list||!dialog.pickActive)return;
    if(!card.hidden){
     const top=at.y>stage.clientHeight*.62;
     if(top!==cardTop){cardTop=top;positionCard()}
    }
    const items=smartPicks(pickObjects(p,radius),p,radius,(e.pointerType==='touch'?4:3)/zoom,vp.width*vp.height*.96,()=>{
     try{return dividedFace(p)}catch{return null}
    });
    showPick({items,index:0,p,list});
    if(ring&&!card.hidden&&!cardTop){
     const m=project(),h=stage.clientHeight;
     let min=h,max=0;
     for(const pt of ring){
      const y=m.b*pt.x+m.d*pt.y+m.f;
      min=Math.min(min,y);max=Math.max(max,y)
     }
     if(max>h-76&&min>76){cardTop=true;positionCard()}
    }
   })
  };
  if(locked())return pickOnTap();
  if(tool()){e.preventDefault();e.stopImmediatePropagation();workPick(e,p,radius);return}
  if(!offset&&(!selection||protectedRing))return pickOnTap();
  if(!offset&&faceSources.has(ring)){
   const handle=faceSources.get(ring).filter(h=>length(h.pt,p)<=radius).sort((a,b)=>length(a.pt,p)-length(b.pt,p))[0];
   if(!handle)return pickOnTap();
   select(handle.line);
   if(protectedRing)return pickOnTap()
  }
  const nearest=selection?.type==='line'?cornerAt(selection,p,radius):-1;
  const byPin=pin&&length(pin,at)<19&&(nearest<0||length(pin,at)<length(selection.points[nearest],p)*zoom);
  if(!offset&&!byPin){
   const grip=selection?.type==='line'&&gripAt(selection,p,radius,zoom);
   const obj=grip&&(nearest<0||length(grip.mid,p)<length(selection.points[nearest],p))?selection:null;
   if(obj?.type==='line'){
    e.stopImmediatePropagation();e.preventDefault();
    if(obj.filled){hint('Select an unfilled boundary line.');return}
    if(!same(selection,obj))select(obj);
    edgeIndex=grip?grip.start:closestEdge(obj,p);
    const part=span(obj,edgeIndex);vertex=-1;pin=null;
    stage.setPointerCapture(e.pointerId);
    drag={id:e.pointerId,at,p,bending:true,split:true,start:part.start,mid:part.mid};
    draw();hint('Drag to place a new corner. Release to split the edge.');return
   }
  }
  const held=byPin?selection.points[vertex]:nearest>=0?selection.points[nearest]:null;
  let obj=held?selection:pick(pickObjects(p,radius),p,radius);
  if(!offset&&!same(selection,obj))return pickOnTap();
  e.stopImmediatePropagation();e.preventDefault();
  stage.setPointerCapture(e.pointerId);
  const start={id:e.pointerId,at,p};
  if(offset){
   if(!selection){
    if(!obj)return
    select(obj);edgeIndex=closestEdge(obj,p);draw();return
   }
   drag={...start,side:true};return
  }
  if(!obj)return
  if(obj.type==='line'){
   edgeIndex=closestEdge(obj,p);
   const index=byPin?vertex:nearest;
   vertex=index;if(index>=0)edgeIndex=Math.min(index,obj.points.length-(obj.closed?1:2));draw();
   if(index>=0){
    if(obj.bends?.some(([a,b])=>a===index||b%obj.points.length===index)){
     hint('Curve endpoint selected. Delete point joins its neighbours. Straighten before moving the endpoint.');return
    }
    drag={...start,pts:[obj.points[index]]};return
   }
  }
  if(obj.type==='text'){drag={...start,pts:obj.points};return}
  const edge=edges(obj).sort(([a,b],[c,d])=>length(p,projectPoint(p,a,b))-length(p,projectPoint(p,c,d)))[0];
  if(!held&&obj.bends?.some(([a,b])=>a<=edgeIndex+1&&edgeIndex<=b||b===obj.points.length&&edgeIndex===0)){beginPan(e,at);return}
  if(!held&&length(p,projectPoint(p,...edge))>radius){beginPan(e,at);return}
  edgeIndex=closestEdge(obj,p);drag={...start,pts:held?[held]:edge}
 };
 const move=e=>{
  if(!drag||drag.id!==e.pointerId)return;
  const here=coords(e);let q=world(here);
  if(drag.alignTap){
   if(drag.placing&&sketch){
    try{sketch.hover=aim(q,e.pointerType==='touch')}catch{sketch.hover=null}
    draw();return
   }
   if(length(here,drag.at)>=dragThreshold(e)||drag.panned){
    drag.panned=true;hoverEdge=null;
    const v=drag.viewport;
    live().setView({...v,tx:v.tx+here.x-drag.at.x,ty:v.ty+here.y-drag.at.y})
   }
   return
  }
  const cornerDrag=drag.pts?.length===1&&selection?.type==='line';
  const threshold=cornerDrag?(e.pointerType==='touch'?5:2):dragThreshold(e);
  if(!drag.started&&length(here,drag.at)<threshold)return;
  drag.lastClientX=e.clientX;drag.lastClientY=e.clientY;
  drag.started=true;
  if(drag.bending){
   drag.shape=drag.junction=null;
   if(length(here,drag.at)<2){draw();return}
   try{
    const shape=(drag.split?splitAt:bend)(selection,drag.start,{x:drag.mid.x+q.x-drag.p.x,y:drag.mid.y+q.y-drag.p.y});
    if(gis.allow(bm,shape.points,shape.closed)){
     if(drag.split&&!selection.bends?.length){
      drag.plan??=splitMotion(selection,splitAt(selection,drag.start,drag.mid),visible,refs.types,bm,vp);
      drag.junction=drag.plan(shape);
      shape.points=drag.junction.points;
      checkPath(shape.points,shape.closed);
      if(drag.junction.limited)hint('At the shared edge. Release here or drag back.');
      else if(drag.limited)hint('Drag to place the new corner.');
      drag.limited=drag.junction.limited;
     }
     drag.shape=shape;
    }
   }catch(err){drag.junction=null;hint(err.message)}
   draw();return
  }
  if(drag.pts?.length===1&&selection.type==='line'){
   q={x:drag.pts[0].x+q.x-drag.p.x,y:drag.pts[0].y+q.y-drag.p.y};
  }
  if(drag.pts?.length===1&&selection.type==='line'&&(ortho||$('length').value.trim()||$('snap').value!=='Off')){
   const i=selection.points.indexOf(drag.pts[0]),anchor=selection.points[i?i-1:1];
   try{
    const next=constrain(q,q,{anchor,ortho,value:$('length').value,unit:+$('units').value,scale:live().scale,snap:$('snap').value,lists:[pdfTargets,plotTargets],radius:(e.pointerType==='touch'?16:10)/zoom});
    q=next;hint((next.kind?next.kind+' · ':'')+'Edge '+(live().scale>0?(length(anchor,q)*live().scale/+$('units').value).toFixed(4)+' '+$('units').selectedOptions[0].text:length(anchor,q).toFixed(1)+' px'))
   }catch(error){drag.moves=null;hint(error.message);draw();return}
  }
  if(drag.pts&&(length(here,drag.at)>=2||drag.moves))drag.moves=new Map(drag.pts.map(p=>[nodeId(p),drag.pts.length===1&&selection.type==='line'?q:{x:p.x+q.x-drag.p.x,y:p.y+q.y-drag.p.y}]));
  const lastSnap=drag.snap,previous=drag.redPoint;
  drag.snap=drag.redPoint=null;
  // Align to red consumes its own gestures as taps or pans. Normal PDF
  // drags share the saved Auto-align preference without entering that tool.
  const snapBlue=drag.moves&&selection.type==='line'&&refs.types.get(selection)==='blue'&&$('autoRed').checked&&!e.altKey;
  if(drag.moves&&selection.type==='line'){
   try{drag.motion??=motion({selection,visible,types:refs.types,pts:drag.pts,ring,bm,vp,checkFaces:true})}
   catch(err){drag.moves=null;draw();hint(err.message);return}
  }
  if(snapBlue&&drag.pts?.length===2){
   const hit=nearby(drag.pts.map(point),refs.red,(e.pointerType==='touch'?18:12)/zoom,lastSnap);
   if(hit&&!hit.ambiguous){
    const [a,b]=drag.pts,source={o:selection,a,b};
    try{
     const match=alignment(source,hit);
     const goal=new Map(drag.pts.map(p=>[nodeId(p),match.moves.get(nodeId(p))]));
     if(drag.motion.fit(goal,true).limited)throw Error('Shared edge limit.');
     drag.snap={...match,source};
     drag.moves=drag.snap.moves;
     hint('Snapped to red. Release to save or hold Alt to bypass.')
    }catch(err){hint('Snap unavailable. Moving freely within the boundary.')}
   }else hint(hit?'Multiple red edges. Use Align to red to choose.':'Drag closer to a red line to snap.')
  }
  if(drag.moves&&selection.type==='line'&&!drag.snap){
   const exact=drag.pts.length===1&&!!$('length').value.trim();
   let step;
   if(drag.pts.length===1&&!exact&&!ortho&&$('snap').value==='Off'&&snapBlue){
    const hit=redPoint(q,refs.red,(e.pointerType==='touch'?16:10)/zoom,previous);
    if(hit&&!hit.ambiguous){
     const trial=drag.motion.fit(new Map([[nodeId(drag.pts[0]),hit.point]]),true);
     if(!trial.limited){
      step=trial;drag.redPoint=hit;
      hint('Snapped to red '+(hit.corner?'corner':'line')+'. Release to save or hold Alt to bypass.')
     }else hint('Snap blocked by the boundary. Drag to a different point.')
    }else if(hit)hint('Two red targets nearby. Drag closer to one.')
    else if(previous)hint('Free movement. Drag near a red line to snap.')
   }else if(previous||lastSnap)hint('Moving freely.');
   step??=drag.motion.fit(drag.moves,exact);
   drag.moves=step.moves;
   if(step.limited)hint(exact?'Exact length is outside the available space. Shorten it or clear Length.':
    step.moves?'At the boundary limit. Release here or drag back.':'This edge is fixed. Drag back inside the plot.');
   else if(drag.limited)hint('Drag to adjust the boundary.');
   drag.limited=step.limited;
  }else if(drag.moves&&selection.type==='text'&&!gis.allow(bm,selection.points.map(point),true)){
   drag.moves=null;hint('Stay inside the locked boundary.')
  }
  draw()
 };
 const up=e=>{
  if(drag?.id!==e.pointerId)return;
  if(drag.alignTap){
   const tap=drag;drag=null;
   if(tap.placing&&sketch&&!busy){
    sketch.hover=null;
    const here=coords(e);
    if(here.x<0||here.y<0||here.x>view.clientWidth||here.y>view.clientHeight){draw();return}
    placeLine(world(here),e.pointerType==='touch');draw();return
   }
   if(!tap.panned&&!busy&&length(coords(e),tap.at)<dragThreshold(e)){
    if(tap.lineTap&&sketch)placeLine(tap.p,e.pointerType==='touch');
    else if(aligning)chooseAlign(tap.p,tap.r)
   }
   return
  }
  // Fast releases may arrive without a final pointermove.
  if((drag.bending||drag.pts?.length===1&&selection?.type==='line')&&
     (drag.lastClientX!==e.clientX||drag.lastClientY!==e.clientY))move(e);
  if(drag.bending){
   const step=drag,{shape,start,junction}=step;drag=null;
   if(!shape){draw();return}
   try{finishImpact(step,()=>reshape([selection],shape,start,junction?[[selection,shape]]:true,junction))}catch(err){draw();hint(err.message)}
   return
  }
  if(drag.side&&length(coords(e),drag.at)<4){
   const source=offsetSource();sign=source.closed?(source.points&&inside(source.points,drag.p)?1:-1):(sideOf(nearestSide(source,drag.p),drag.p)||sign);
   drag=null;draw();return
  }
  if(!drag.started&&drag.pts?.length===1&&selection?.type==='line'&&length(coords(e),drag.at)<dragThreshold(e)){
   drag=null;startFine();draw();return
  }
  if(!drag.moves){const limited=drag.limited;drag=null;draw();if(limited&&!$('length').value.trim())hint('No movement available here. Check the locked outline or adjacent edges.');return}
  if(e.altKey&&(drag.snap||drag.redPoint))move(e);
  if(!drag.moves){drag=null;draw();return}
  if(drag.snap){const step=drag;drag=null;finishImpact(step,()=>{if(!commit(step.snap.next))draw()});return}
  if([...drag.moves.values()].some(p=>p.x<0||p.x>vp.width||p.y<0||p.y>vp.height)){
   drag=null;draw();hint('Keep points on the PDF page.');return
  }
  const next={...changes};
  if(selection.added){
   const a=selection.points[0],b=point(a);
   next.labels=changes.labels.map(l=>l.key===selection.key?{...l,x:l.x+b.x-a.x,y:l.y+b.y-a.y}:l)
  }else if(selection.type==='text')writeText(next,selection,point(selection.points[0]),selection.text);
  else{
   try{const step=drag;drag=null;finishImpact(step,()=>{if(!commit(applySide(changes,step.motion.lines,step.moves)))draw()})}
   catch(err){drag=null;draw();hint(err.message)}
   return
  }
  drag=null;commit(next)
 };
 let pendingRender;
 function persist(next){
  // Also guard shared vertices, batch tools, undo and redo, regardless of the active layer.
  if(lockedChange(changes,next,bm.styles)){
   hint('This change affects a locked layer. Review its lock in Layers.');return false
  }
  const conflict=gis.lockedPlotConflict(live().plots,changes,next,guardObjects);
  if(conflict){
   const msg=conflict.unknown?'Show the source layer to check locked plots.':(conflict.name||'Plot')+' is locked. Unlock it in Worked Plots before changing its boundary.';
   hint(msg);gis.tell(msg);draw();return false
  }
  if(!gis.permitPdf(bm,changes,next,guardObjects)){
   select(null);hint('Boundary locked. Keep changes inside the outline and leave its edges in place.');gis.allow(bm,null);return false
  }
  let raw;
  try{raw=JSON.stringify(next);localStorage.setItem(bm.key,raw)}
  catch{hint('Save failed. Edit was not applied. Back up your project and free device storage.');return false}
  bm.review=null;bm.revision=(bm.revision||0)+1;
  void snapshotPage(bm.key,raw);
  changes=bm.changes=next;live().save();pendingRender=render(refs);return true
 }
 function close(){
  if(closed)return;
  if(selection?.type==='text'&&!selection.added&&$('text').value.trim()&&$('text').value!==selection.text&&!busy)updateText();
  dialog.cancelDivision();closed=true;dialog.onMode(false);live().setPdfBoundary(false);lens.close();setCad(null);body.classList.remove('pdf-picking');events.abort();cancelAnimationFrame(raf);
  bar.parentElement?.classList.remove('pdf-active');bar.replaceChildren();
   for(const {node,home} of actionHomes)home.after(node);
   actionPanel.remove();impactBadge.remove();cardResize.disconnect();retentionTip?.remove();railObs.disconnect();stripObs?.disconnect();for(const {b} of railBtns)b.remove();mapping?.dispose();body.classList.remove('editing-pdf');view.remove();drawer.remove();dialog.remove()
 }
 $('save').onclick=close;
 $('plots').onclick=()=>{survey();live().panel()};
 // Only an explicit PDF selection starts this route. Normal Batwara keeps
 // its existing survey-only handler, including when the dock is mounted.
 let division=null;
 dialog.cancelDivision=()=>{
  if(!division)return;
  const d=division;division=null;dialog.pdfDivision=false;
  if(!closed)updateMode();
  if(d.temp)live().syncBluePlots([d.temp],[]);
 };
 function syncDivision(prev,next){
  const a=prev.divisions||[],b=next.divisions||[];
  if(a.length===b.length)return;
  const record=a.length>b.length?a.at(-1):b.at(-1);
  const parent=record.parent?[record.parent]:[];
  live().syncBluePlots(...(a.length>b.length?[record.children,parent]:[parent,record.children]))
 }
 dialog.applyDivision=async(plot,partition)=>{
  const d=division;
  if(!d||d.loading)return;
  const valid=()=>!busy&&!closed&&division===d&&changes===d.saved&&bm.changes===changes&&live().activePlot?.id===plot.id&&plot.id===(d.temp||d.parent).id;
  if(!valid()){alert('The plot changed. Select the Blue outline again.');return}
  d.loading=true;
  try{
   const {divideBlue}=await import('./rakba-blue.js');
   const reserved=live().plots.filter(p=>p.foundLayer===d.group).map(p=>p.name);
   if(globalThis.indexedDB){
    const [{database},{journal},{records}]=await Promise.all([import('./rakba-save.js'),import('./rakba-session.js'),import('./rakba-import.js')]);
    const db=await database();
    try{
     const book=await journal(db,bm.key).load();
     if(book?.table&&book.ss===d.group){
      for(const r of records(book.table,book.map))reserved.push(r.ss);
      for(const [key,id] of Object.entries(book.choices||{}))if(/^(extra|unlabelled):/.test(key))reserved.push(id)
     }
    }finally{db.close()}
   }
   if(!valid())throw Error('Reopen Batwara on the current plot.');
   const pen=bm.pens['cut/'+plot.id];
   const draft=divideBlue({objects,refs,names,bm,changes,page,vp},d.group,d.points,partition.pieces,
    pen?.group===d.group?pen:d.pen,reserved);
   const modal=document.createElement('dialog');
   modal.className='studio-dialog';modal.style.cssText='max-width:min(420px,94vw);max-height:90dvh;overflow:auto';
   modal.innerHTML='<h2>Divide Blue plot</h2><p></p><label>Keep original number on <select></select></label><ol></ol><footer><button>Cancel</button><button class="primary">Apply to Blue</button></footer>';
   const keep=modal.querySelector('select'),list=modal.querySelector('ol'),[cancel,apply]=modal.querySelectorAll('button');
   const fmt=ps=>measurement(area(ps),live().scale);
   modal.querySelector('p').textContent=(draft.original?'SS '+draft.original+' · ':'')+fmt(d.points)+' · '+draft.parts.length+' closed plots';
   draft.parts.forEach((ps,i)=>keep.add(new Option((partition.pieces[i].label||'Part '+(i+1))+' · '+fmt(ps),i)));
   keep.value=String(draft.initial);keep.parentElement.hidden=!draft.original;
   keep.onchange=()=>list.replaceChildren(...draft.numbers(+keep.value).map((ss,i)=>{
    const li=document.createElement('li');li.textContent=(partition.pieces[i].label||'Part '+(i+1))+' → SS '+ss+' · '+fmt(draft.parts[i]);return li
   }));
   keep.onchange();
   const ok=await new Promise(resolve=>{
    modal.onclose=()=>{modal.remove();resolve(modal.returnValue==='apply')};
    cancel.onclick=()=>modal.close('cancel');apply.onclick=()=>modal.close('apply');
    document.body.append(modal);modal.showModal()
   });
   if(!ok)return;
   if(!valid()||live().activePlot.locked||bm.styles?.[d.group]?.lock)throw Error('Plot or layer changed. Select it again.');
   const next=draft.finish(+keep.value),ids=draft.numbers(+keep.value);
   const children=draft.parts.map((points,i)=>({
    id:crypto.randomUUID(),name:ids[i],points,foundLayer:d.group,color:plot.color,region:null,notes:'',
    landClass:plot.landClass,featureClass:plot.featureClass,landClassSource:plot.landClassSource,
    featureClassSource:plot.featureClassSource,classificationColorOptIn:plot.classificationColorOptIn,colorMode:plot.colorMode,
    blueParent:draft.original||plot.name
   }));
   next.divisions=[...(changes.divisions||[]),{group:d.group,parent:d.parent,children,source:draft.original}];
   if(!commit(next,true))throw Error('Could not apply. Check retained plots, boundary locks and available storage.');
   for(const child of children)bm.pens['draw/'+child.id]={...d.pen,reference:JSON.stringify(child.points)};
   try{localStorage.setItem(bm.key+':pens',JSON.stringify(bm.pens))}catch{}
   division=null;dialog.pdfDivision=false;
   live().syncBluePlots([plot],children,true);
   await pendingRender;
   if(closed)return;
   $('layer').value=d.group;filter();resume();dialog.pickActive=true;updateMode();
   hint('Applied to Blue · SS '+ids.join(', ')+'. PDF Undo restores the original plot.')
  }catch(e){alert(e.message)}finally{d.loading=false}
 };
 // The original Batwara tool can start from a PDF ring or a survey plot.
 dialog.ensureBlue=()=>{
  if(task&&task!==boundaryTask('SS')&&boundaryTask('SS')&&switchTask(boundaryTask('SS'))){dialog.pickActive=true;updateMode()}
 };
 dialog.prepareBatwara=()=>{
  if(!native)return null;
  if(busy){hint('Wait for the PDF to finish loading.');return false}
  if(!ring){
   if(dialog.ensureBlue)dialog.ensureBlue();
   if(selection?.type==='line'||sketch){hint('Choose a closed boundary before dividing.');return false}
   hint('Use Auto Select to choose a Blue plot first.');return false
  }
  if($('add').disabled){hint('Finish editing and select a closed boundary.');return false}
  if(live().open){hint('Finish the current plot before dividing another.');return false}
  const original=selection?.draw?.independent?null:selection;
  const group=$('layer').value;
  if(locked()||refs.types.get(selection)!=='blue'){hint('Select a closed plot on an unlocked Blue SS layer.');return false}
  const parent=workedBoundary(ring)||null;
  division={group,parent,points:ring.map(({x,y})=>({x,y})),saved:changes,pen:layerPen(bm,group,names.get(group),objects,original)};
  if(!useBoundary(true)){division=null;return false}
  dialog.pdfDivision=true;
  reference=original;
  survey();return true
 };
 $('add').onclick=()=>useBoundary(false);
 function workedBoundary(points){
  const signature=pts=>pts.map(nodeId).sort().join('|');
  const sig=signature(points),group=$('layer').value;
  return live().plots.find(p=>{
   if(p.onSheet||p.foundLayer&&p.foundLayer!==group)return false;
   if(p.points.length===points.length&&signature(p.points)===sig)return true;
   // Junctions added along a straight side do not change its worked area.
   return p.blueParent&&Math.abs(area(points)-area(p.points))<1e-5&&gis.audit([points],p.points,true,true).beyond<1e-5
  })
 }
 function useBoundary(divide,lock=false){
  if(!ring||!validLoop(ring)||busy)return false;
  const points=ring.map(({x,y})=>({x,y}));
  const existing=workedBoundary(points);
  if(existing){
   if(!divide){hint('Already added. Choose it in Plots.');return false}
   if(existing.locked){hint('Unlock this plot before dividing it.');return false}
   live().choose(existing.id);return true
  }
  const type=refs.types.get(selection)||'other';
  const numbers=readLabels(objects,names,$('layer').value,type,new Set()).filter(l=>inside(points,l));
  const added=live().add(points,numbers.length===1?numbers[0].value:'',layerPen(bm,$('layer').value,names.get($('layer').value)||'',objects,selection),$('layer').value,lock,divide);
  if(added){
   if(divide)division.temp=added;
   select(null);hint('Added an editable copy. Select another boundary or open Plots to edit and merge.');return true
  }
  hint('Finish the open plot or check the selected outline.');return false
 }
 watch(stage,'pointerdown',down);
 watch(stage,'pointermove',e=>{if(windowMove(e,false))return;if(drag?.id===e.pointerId){e.stopImmediatePropagation();move(e)}});
 watch(stage,'pointerup',e=>{if(windowMove(e,true))return;if(drag?.id===e.pointerId){e.stopImmediatePropagation();up(e)}});
 watch(stage,'pointercancel',()=>{box=drag=null;if(sketch)sketch.hover=null;draw()});
 watch(stage,'pointermove',e=>{
  if(sketch&&!busy&&!drag&&e.pointerType!=='touch'){
   try{sketch.hover=aim(world(coords(e)),false)}catch{sketch.hover=null}
   draw();return
  }
  if(aligning&&!busy&&!drag&&e.pointerType!=='touch'){
   const edge=nearestLine(blueEdge?refs.red:refs.blue,world(coords(e)),13/zoom,blueEdge?null:$('layer').value);
   if(hoverEdge!==edge){hoverEdge=edge;draw()}
   return
  }
  if(native&&labels.active()&&!busy&&e.pointerType!=='touch')labels.hover(world(coords(e)));
  if(native||!cadModes.includes(live().mode))return;
  const p=world(coords(e));target(p,p,live().mode,e.pointerType==='touch',true);draw()
 });
 watch(stage,'pointerleave',()=>{if(sketch){sketch.hover=null;draw()}if(marker||hoverEdge){marker=hoverEdge=null;draw()}});
 watch(document,'click',e=>{
  if(dialog.contains(e.target)||drawer.contains(e.target)||actionPanel?.contains(e.target)||e.target.closest('.bm-inspector,.studio-dialog,.bm-modes,.bm-pdf-rail-btn,[data-pdf-pan],[data-pdf-measure]'))return;
  // Keep the selection until the main toolbar has consumed it.
  if(e.target.closest('.bm-plot-lock,#gis-button,.map-find,.scale-method,.calibration-box,.scale-grid [aria-expanded],[data-tour="tool-batwara"]'))return;
  if(e.target.closest('.tool-strip button,.control-panel,.result-panel,.map-toolbar .undo,.map-toolbar .redo'))survey()
 });
 watch(window,'keydown',e=>{
  if(fine?.next&&e.key==='Escape'&&fineBar.contains(e.target)){e.preventDefault();e.stopImmediatePropagation();$('fineCancel').click();return}
  if(fine&&!e.target.closest('input,textarea,select,[contenteditable],.studio-dialog')&&!e.ctrlKey&&!e.metaKey&&!e.altKey){
   const index=['ArrowLeft','ArrowUp','ArrowDown','ArrowRight'].indexOf(e.key);
   const b=index>=0?fineBar.querySelectorAll('[data-step]')[index]:e.key==='Escape'?$('fineCancel'):e.key==='Enter'&&!e.target.closest('button')?$('fineApply'):null;
   if(b){e.stopImmediatePropagation();e.preventDefault();b.click();return}
  }
  if(sketch&&!busy&&!e.target.closest('.studio-dialog')&&!e.target.matches('input,textarea,select')){
   const action=e.key==='Escape'?'cancelLine':e.key==='Enter'&&!e.target.matches('button')?'finishLine':
    ['Backspace','Delete'].includes(e.key)?'undo':(e.ctrlKey||e.metaKey)&&['z','y'].includes(e.key.toLowerCase())?(e.shiftKey||e.key.toLowerCase()==='y'?'redo':'undo'):e.key==='F8'?'ortho':null;
   if(action){e.preventDefault();e.stopImmediatePropagation();if(!e.repeat)$(action).click()}
   else if(!dialog.contains(e.target)&&!drawer.contains(e.target)&&!actionPanel?.contains(e.target))e.stopImmediatePropagation();
   return
  }
  if(aligning&&!busy&&!e.target.closest('.studio-dialog')&&!e.target.matches('textarea,select,input:not([type=checkbox])')){
   const action=e.key==='Escape'?(blueEdge?'pickBlue':'cancelRed'):e.key==='Enter'&&choice?'applyRed':e.key==='ArrowRight'&&suggestions.length>1?'nextRed':null;
   if(action&&!(e.key==='Enter'&&e.target.matches('button')&&e.target.matches('[data-id=cancelRed],[data-id=pickBlue],[data-id=nextRed]'))){e.preventDefault();e.stopImmediatePropagation();if(!e.repeat)$(action).click();return}
   if(e.key.toLowerCase()==='t')return
  }
  if(e.target.closest('.studio-dialog')||dialog.contains(e.target)||drawer.contains(e.target)||actionPanel?.contains(e.target)||e.target.matches('input,textarea,select'))return;
  if(!native)return;
  if(e.key.toLowerCase()==='t'&&!e.ctrlKey&&!e.metaKey&&!e.altKey){e.preventDefault();e.stopImmediatePropagation();$('newLabel').click();return}
  if(e.key==='Escape'&&aligning){e.stopImmediatePropagation();$('cancelRed').click();return}
  if(e.key==='Delete'&&!$('drop').disabled&&selection?.type==='line'&&vertex>=0){
   e.preventDefault();e.stopImmediatePropagation();$('drop').click();return
  }
  if(e.key==='Escape'&&drag?.bending){e.stopImmediatePropagation();drag=null;draw();return}
  if(e.key==='F8'){e.preventDefault();e.stopImmediatePropagation();$('ortho').click();return}
  if(e.key==='Escape'){e.stopImmediatePropagation();if(labels.active())$('stopLabel').click();else if(tool())$('exit').click();else if(offset)toggleOffset(false);else survey();return}
  if((e.ctrlKey||e.metaKey)&&['z','y'].includes(e.key.toLowerCase())){
   e.preventDefault();e.stopImmediatePropagation();$(e.shiftKey||e.key.toLowerCase()==='y'?'redo':'undo').click()
  }
 });
 dialog.onkeydown=drawer.onkeydown=actionPanel.onkeydown=e=>{if(e.key==='Escape'&&tool())$('exit').click();e.stopPropagation()};
 $('text').oninput=()=>{$('add').disabled=true};
 [...dialog.querySelectorAll('button'),...drawer.querySelectorAll('button')].forEach(b=>b.type='button');
 requestAnimationFrame(tick);await render();
 if(!closed){if(conversion)await dialog.convertWorked(conversion);else if(startExcelScale)dialog.openExcelScale();else if(startLayers)dialog.manageLayers()}
}
