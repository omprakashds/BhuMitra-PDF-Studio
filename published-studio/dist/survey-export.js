// Named survey deliverables keep the uploaded file immutable and use only
// committed PDF changes for the worked version. Do not use the current
// visibility or pen colour to decide what belongs in an original map.
import lib from './writer.js';
import {write} from './vector.js';
import {applyPaper} from './print-layout.js';
import {sheetMatrix} from './map-export.js';
const {PDFDocument,PDFName,PDFHexString,PDFOperator}=lib,N=PDFName.of;
export const presets={
 rs:{title:'RS Map',versions:[{role:'rs',name:'RS Map',worked:false}]},
 kistwar:{title:'SS Map (Kistwar)',versions:[{role:'ss',name:'Kistwar SS',worked:false}]},
 khanapuri:{title:'Khanapuri Map',versions:[{role:'ss',name:'Khanapuri SS',worked:true}]},
 compare:{title:'Kistwar vs Khanapuri',versions:[{role:'ss',name:'Kistwar SS',worked:false},{role:'ss',name:'Khanapuri SS',worked:true}]},
 rscompare:{title:'RS vs Khanapuri',versions:[{role:'rs',name:'RS Map',worked:false},{role:'ss',name:'Khanapuri SS',worked:true}]}
};
const key=name=>String(name||'').replace(/\s+-\s+Default$/i,'').trim().toLowerCase();
export function layerChoices(groups,sourceLayers=[]){
 const sets=new Map();
 for(const [id,group] of groups){
  if(id==='base')continue;
  const name=group.name||id,k=key(name);
  if(!sets.has(k))sets.set(k,{name,ids:[]});
  sets.get(k).ids.push(id)
 }
 return [...sets.values()].map(choice=>({...choice,color:sourceLayers.find(l=>choice.ids.every(id=>l.ids.includes(id)))?.color||''}))
}
export function suggestedLayer(choices,role){
 const pattern=role==='rs'?/^(red|rs|r\.s\.|revisional survey|लाल)(?:\s|$)/i:/^(blue|ss|s\.s\.|kistwar(?: ss)?|special survey|नीला)(?:\s|$)/i;
 const colorRole=c=>{
  if(!/^#[a-f0-9]{6}$/i.test(c.color||''))return '';
  const [r,g,b]=[1,3,5].map(i=>parseInt(c.color.slice(i,i+2),16));
  return r>Math.max(g,b)+20?'rs':b>Math.max(r,g)+20?'ss':''
 };
 const matches=choices.filter(c=>pattern.test(key(c.name))||colorRole(c)===role);
 return matches.length===1&&(!colorRole(matches[0])||colorRole(matches[0])===role)?matches[0].ids[0]:''
}
function choose(choices,selection,role){
 const picked=choices.find(c=>c.ids[0]===selection?.[role]);
 if(!picked)throw Error('Choose the original '+(role==='rs'?'RS / Red':'SS / Blue')+' PDF layer. Its identity is not certain.');
 return picked.ids
}
async function samePage(page,s,data){
 if(s.page!==page.pageNumber||!s.pdfDocument?.fingerprints?.[0]||s.pdfDocument.fingerprints[0]!==page.bm.doc.fingerprints?.[0]||!s.file)return false;
 const bytes=new Uint8Array(await s.file.arrayBuffer()),original=new Uint8Array(data);
 return bytes.length===original.length&&bytes.every((v,i)=>v===original[i])
}
function copyPageBox(target,source,userUnit){
 const box=source.getMediaBox(),crop=source.getCropBox();
 target.setMediaBox(box.x,box.y,box.width,box.height);
 target.setCropBox(crop.x,crop.y,crop.width,crop.height);
 target.setRotation(source.getRotation());
 if(userUnit!==1)target.node.set(N('UserUnit'),target.doc.context.obj(userUnit))
}
function pageBounds(source){
 const {x,y,width,height}=source.getCropBox();return {left:x,bottom:y,right:x+width,top:y+height}
}
export async function surveyExport({data,page,preset,choices,selection,changes={},objects=[],plots=[],sheets=[],includeCopies=false,plan,fontLoader}){
 const definition=presets[preset];if(!definition)throw Error('Unknown survey map type.');
 const layerIds={};
 for(const {role} of definition.versions)layerIds[role]=choose(choices,selection,role);
 if(layerIds.rs?.some(id=>layerIds.ss?.includes(id)))throw Error('RS and SS must be different source layers.');
 const source=await PDFDocument.load(data),original=source.getPage(page.pageNumber-1);
 const unit=page.userUnit||1,dest=await PDFDocument.create(),out=dest.addPage(),ctx=dest.context;
 copyPageBox(out,original,unit);
 const res=out.node.normalizedEntries().Resources,props=ctx.obj({});res.set(N('Properties'),props);
 const groupRefs=[],cache=new Map(),vp=page.getViewport({scale:page.bm.scale});
 const copies=[];
 if(includeCopies)for(const s of sheets){
  if(!s.visible||s.opacity===0||s.kind!=='pdf'||!s.layer)continue;
  if(!await samePage(page,s,data))throw Error('Placed layer '+s.name+' is not from this source page. Use Current Map View instead.');
  copies.push(s)
 }
 const blend=definition.versions.length>1?out.node.newExtGState('SurveyCompare',ctx.obj({BM:'Multiply'})):null;
 // Prepare only the requested source group(s), then embed them in a fresh
 // page. This leaves exactly the named deliverable groups in the catalog.
 async function form(ids,worked){
  const cacheKey=JSON.stringify([ids,worked]);if(cache.has(cacheKey))return cache.get(cacheKey);
  const tagged=worked?plots.filter(p=>p.draw&&ids.includes(p.draw.group)):[];
  const bytes=await write(data,page,{layers:ids,survey:worked},worked?changes:{},worked?objects:[],tagged,[],[],fontLoader,
   {flatten:true,original:!worked,forceInk:worked?'#000000':null,paperFactor:plan?.factor});
  const doc=await PDFDocument.load(bytes),p=doc.getPage(0),asset=await dest.embedPage(p,pageBounds(p),[1,0,0,1,0,0]);
  cache.set(cacheKey,asset);return asset
 }
 function add(asset,matrix){
  const name=out.node.newXObject('SurveyMap',asset.ref);
  out.pushOperators(PDFOperator.of('q '+(blend?blend+' gs ':'')+matrix.map(x=>Number(x).toFixed(10)).join(' ')+' cm '+name+' Do Q'))
 }
 for(const {role,name,worked} of definition.versions){
  const ids=layerIds[role],asset=await form(ids,worked);
  const ref=ctx.register(ctx.obj({Type:'OCG',Name:PDFHexString.fromText(name)})),tag=props.uniqueKey('Survey');
  props.set(tag,ref);groupRefs.push(ref);
  out.pushOperators(PDFOperator.of('/OC '+tag+' BDC'));
  add(asset,[1,0,0,1,0,0]);
  for(const s of copies){
   const copyIds=s.layerIds||[];
   if(!copyIds.some(id=>ids.includes(id)))continue;
   if(copyIds.some(id=>!ids.includes(id)))throw Error('Placed layer '+s.name+' mixes source groups. Use Current Map View instead.');
   const copied=await form(copyIds,worked);
   add(copied,sheetMatrix(vp,s,s.pdfPage.getViewport({scale:s.renderScale})))
  }
  out.pushOperators(PDFOperator.of('EMC'))
 }
 dest.catalog.set(N('OCProperties'),ctx.obj({OCGs:groupRefs,D:{Order:groupRefs,ON:groupRefs}}));
 applyPaper(out,unit,plan);
 return dest.save()
}
export async function pendingDraftCount(pageKey){
 if(!pageKey||typeof indexedDB==='undefined')return null;
 const {database}=await import('./rakba-save.js'),db=await database();
 try{return await new Promise((resolve,reject)=>{
  const q=db.transaction('projects').objectStore('projects').get('excel-session/1/'+pageKey+'/progress');
  q.onsuccess=()=>resolve(q.result?.drafts?.size||0);q.onerror=()=>reject(q.error)
 })}finally{db.close()}
}
