import lib from './writer.js';
import {write} from './vector.js';
import {renderer} from './pdf-objects.js';
import {layerKey} from './parcel-align.js';
const {PDFDocument,PDFName,PDFString,PDFOperator}=lib,N=PDFName.of;

// Keep the source streams intact. The working copy is a vector form in a
// new optional content group, using the page's original PDF coordinates.
export async function stack(source,corrected,number,vp,rows,plan,hide,title='Corrected SS'){
 const doc=await PDFDocument.load(source),working=await PDFDocument.load(corrected);
 const page=doc.getPage(number-1),ctx=doc.context;
 const {x,y,width,height}=page.getMediaBox();
 const form=await doc.embedPage(working.getPage(0),{left:x,bottom:y,right:x+width,top:y+height},[1,0,0,1,0,0]);
 const res=page.node.normalizedEntries().Resources;
 let props=res.lookup(N('Properties'));
 if(!props){props=ctx.obj({});res.set(N('Properties'),props)}
 let oc=doc.catalog.lookup(N('OCProperties'));
 if(!oc){oc=ctx.obj({});doc.catalog.set(N('OCProperties'),oc)}
 let cfg=oc.lookup(N('D'));
 if(!cfg){cfg=ctx.obj({});oc.set(N('D'),cfg)}
 function list(obj,key){
  let a=obj.lookup(N(key));
  if(!a){a=ctx.obj([]);obj.set(N(key),a)}
  return a
 }
 const groups=list(oc,'OCGs'),off=list(cfg,'OFF'),on=list(cfg,'ON'),order=list(cfg,'Order');
 if(!order.size())for(const ref of groups.asArray())order.push(ref);
 for(const ref of groups.asArray())if(doc.getPageCount()===1&&hide.has(ref.objectNumber+'R'+(ref.generationNumber||''))){
  if(!off.asArray().includes(ref))off.push(ref);
  const i=on.asArray().indexOf(ref);if(i>=0)on.remove(i)
 }
 function layer(name,visible,draw){
  const ref=ctx.register(ctx.obj({Type:'OCG',Name:PDFString.of(name)})),tag=props.uniqueKey('Survey');
  groups.push(ref);order.push(ref);(visible?on:off).push(ref);props.set(tag,ref);
  page.pushOperators(PDFOperator.of('/OC '+tag+' BDC q'));
  draw();page.pushOperators(PDFOperator.of('Q EMC'))
 }
 layer(title,true,()=>page.drawPage(form,{x:0,y:0}));
 function overlay(name,color,items){
  const paths=items.filter(r=>r.red).map(r=>r.red.map((p,i)=>vp.convertToPdfPoint(p.x,p.y).map(n=>+n.toFixed(6)).join(' ')+(i?' l':' m')).join(' ')+' h S');
  if(paths.length)layer(name,false,()=>page.pushOperators(PDFOperator.of(color+' RG 0.7 w '+paths.join('\n'))))
 }
 overlay('Development review','0.94 0.38 0.04',rows.filter(r=>r.keep==='Development'));
 overlay('Conflicts','0.51 0.20 0.74',rows.filter(r=>!r.keep&&(r.merges||['Conflict','Check division'].includes(r.kind)||plan.issues.has(r))));
 return doc.save()
}
export async function exportDraft({page,bm,vp,names,changes},red,blue,rows,plan,layered){
 if(blue.group===red.group||blue.group==='base')throw Error('Separate named PDF layers are required.');
 const source=await bm.doc.getData(),objects=[],next=plan.next||changes;
 const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');
 canvas.width=Math.ceil(vp.width);canvas.height=Math.ceil(vp.height);
 ctx.bmEdits=renderer(next,objects);
 try{await page.render({canvas,canvasContext:ctx,viewport:vp,intent:'print',bmEditor:true}).promise}finally{canvas.width=1}
 const siblings=g=>[...new Set([g,...[...names].filter(([id,n])=>layerKey(n)===layerKey(names.get(g))).map(([id])=>id)])];
 const layers=siblings(blue.group),rs=siblings(red.group);
 if(layers.some(g=>rs.includes(g)))throw Error('Choose distinct RS and SS layer names.');
 const styles=Object.fromEntries(layers.map(k=>[k,{...bm.styles?.[k],opacity:100,ink:'#00785c'}]));
 const proxy={bm:{...bm,styles},pageNumber:page.pageNumber,userUnit:page.userUnit,getViewport:()=>vp};
 const data=await write(source,proxy,{layers},next,objects,[],[],[],undefined,{flatten:layered});
 return layered?stack(source,data,page.pageNumber,vp,rows,plan,new Set([...rs,...layers])):data
}
