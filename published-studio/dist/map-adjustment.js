import {renderer} from './pdf-objects.js';
import {labelObject} from './map-labels.js';
import {length} from './pdf-objects.js';
import {indexLayer} from './parcel-align.js';
import {colour} from './align.js';
import {changedPlots,adjustmentRows,adjustmentSheets,originalObjects,rsFromMap} from './adjustment-report.js';
import {r as book} from './_next/static/chunks/colourNames-BoETVYye.js';

function role(name){
 const s=(name||'').toLowerCase().replace(/[_-]/g,' ');
 if(/\b(kp|khanapuri|khanapoori|updated|worked|final|current)\b|खानापुरी/.test(s))return 'kp';
 if(/\b(rs|red|cs merge)\b|लाल/.test(s))return 'rs';
 if(/\b(ss|blue|kistwar|kishtwar|previous)\b|नील/.test(s))return 'ss';
 return ''
}

// Identify the PDF's source inks before any display colour overrides. A
// flattened PDF may have both surveys in the same optional-content group.
export function mapSources(objects,names){
 const groups=new Map();
 for(const o of objects){
  if(o.type!=='line'||o.filled||o.source||o.draw)continue;
  if(!groups.has(o.group))groups.set(o.group,new Set());
  const ink=colour(o,new Map(),{});
  if(ink)groups.get(o.group).add(ink)
 }
 const candidates={rs:[],ss:[],kp:[]};
 for(const [id,inks] of groups){
  const kind=role(names.get(id));
  const add=(k,mixed=false)=>candidates[k].push({id,mixed});
  if(inks.size===2){add('rs',true);add(kind==='kp'?'kp':'ss',true)}
  else if(kind)add(kind);
  else if(inks.has('red'))add('rs');
  else if(inks.has('blue'))add('ss')
 }
 for(const [k,list] of Object.entries(candidates)){
  if(list.length>1)throw Error('Multiple '+k.toUpperCase()+' layers found. Use one unambiguous survey set per PDF page.');
 }
 const [rs]=candidates.rs,[ss]=candidates.ss,[kp]=candidates.kp;
 if(!rs||!ss)throw Error('This report needs identifiable RS and SS vector boundaries on the same PDF page.');
 return {rs,ss,kp:kp||ss}
}

// A PDF may explicitly close the path and then issue closepath again.
// Remove zero-length edges and exact out-and-back spurs on a private copy.
export function reportPath(o){
 if(o.type!=='line'||!o.closed||o.filled)return o;
 const points=[];
 for(const p of o.points){
  if(points.length&&length(p,points.at(-1))===0)continue;
  if(points.length>=2&&length(p,points.at(-2))===0)points.pop();
  else points.push(p)
 }
 while(points.length>1&&length(points[0],points.at(-1))===0)points.pop();
 while(points.length>3&&length(points[1],points.at(-1))===0){points.shift();points.pop()}
 return points.length>=3&&points.length!==o.points.length?{...o,points}:o
}

export async function fromMap({objects,names,bm,vp,scale,progress=()=>{}}){
 if(!(scale>0&&Number.isFinite(scale)))throw Error('No verified scale on this map. Set the map scale in Setup before measuring Rakba.');
 const {rs,ss,kp}=mapSources(objects,names);
 function index(source,type,original){
  const list=(original?originalObjects(objects,source.id):objects.filter(o=>!o.removed)).map(reportPath);
  const types=new Map();
  for(const o of list)if(o.group===source.id&&o.type==='line'&&
    (!source.mixed||colour(o,new Map(),{})===type))types.set(o,type);
  return indexLayer(list,{types},names,bm,vp,source.id,type,null)
 }
 const next=async message=>{progress(message);await new Promise(resolve=>setTimeout(resolve,0))};
 await next('Measuring original RS boundaries…');
 const red=index(rs,'red',true);
 const {parents,review}=rsFromMap(red,scale);
 if(!parents.length)throw Error('No closed RS outlines with unique plot numbers could be measured.');
 await next('Reading original SS plots…');
 const previous=index(ss,'blue',true);
 await next('Reading current KP plots…');
 const current=index(kp,'blue',false);
 const result=await adjustmentRows({previous,current,rsPlots:parents,scale,progress});
 result.review.unshift(...review);
 result.groups=parents.length;
 return result
}

const active=new WeakSet();
export async function downloadMapAdjustment(page,layers,live,progress,onlyChanged=false){
 if(active.has(page))return;
 active.add(page);
 const bm=page.bm,changes=bm.changes,scale=live().scale;
 const canvas=document.createElement('canvas');
 try{
  if(!scale)throw Error('No verified scale on this map. Set the map scale in Setup before measuring Rakba.');
  progress('Reading map layers…');
  const vp=page.getViewport({scale:bm.scale}),objects=[],names=new Map();
  for(const layer of layers)for(const id of layer.ids)names.set(id,layer.name);
  const config=await bm.doc.getOptionalContentConfig({intent:'print'});
  for(const [id,g] of config){
   if(g.name)names.set(id,g.name);
   if(g.visible===false)config.setVisibility(id,true,false)
  }
  // Collect original and edited vectors together. Never change screen visibility.
  canvas.width=Math.ceil(vp.width);canvas.height=Math.ceil(vp.height);
  const ctx=canvas.getContext('2d');
  ctx.bmEdits=renderer(changes,objects);
  await page.render({canvas,canvasContext:ctx,viewport:vp,intent:'print',bmEditor:true,optionalContentConfigPromise:Promise.resolve(config)}).promise;
  canvas.width=canvas.height=1;
  for(const label of changes.labels||[])objects.push(labelObject(label,bm.scale*(page.userUnit||1)));
  const result=await fromMap({objects,names,bm,vp,scale,progress});
  if(live().page!==page||live().scale!==scale||bm.changes!==changes)throw Error('Map changed during export. Click the report again.');
  const report=onlyChanged?changedPlots(result):result;
  const check=result.review.length?' See the full report for unresolved boundaries.':'';
  if(onlyChanged&&!report.rows.length){progress('No confirmed plot changes found.'+check);return}
  const link=document.createElement('a');
  link.href=URL.createObjectURL(book(adjustmentSheets(report)));
  link.download=onlyChanged?'BhuMitra-SS-KP-changed-plots.xlsx':'BhuMitra-SS-KP-adjustment-report.xlsx';
  document.body.append(link);
  try{link.click()}finally{link.remove();setTimeout(()=>URL.revokeObjectURL(link.href),60000)}
  if(onlyChanged){progress(report.rows.length+' changed plots exported.'+check);return}
  progress(result.groups+' RS groups checked.'+
   (result.review.length?' See Needs Review for '+result.review.length+' checks.':' All groups balanced.')+(result.coverage.length?' RS Coverage lists measured portions.':''))
 }finally{canvas.width=canvas.height=1;active.delete(page)}
}
