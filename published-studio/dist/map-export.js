import lib from './writer.js';
import {write} from './vector.js';
const {PDFDocument,PDFName,PDFOperator}=lib,N=PDFName.of;

// Follow the same order as the map canvas: page coordinates, sheet flips,
// placement on the map, inverse base viewport. Printing/cropping happens last.
export function sheetMatrix(base,s,viewport){
 const {x,y,rotation,scale}=s.placement,c=scale*Math.cos(rotation),d=scale*Math.sin(rotation);
 function convert(a,b){
  let [u,v]=viewport.convertToViewportPoint(a,b);
  if(s.flipX)u=s.source.width-u;
  if(s.flipY)v=s.source.height-v;
  return base.convertToPdfPoint(x+c*u-d*v,y+d*u+c*v)
 }
 const [e,f]=convert(0,0),[a,b]=convert(1,0),[g,h]=convert(0,1);
 const m=[a-e,b-f,g-e,h-f,e,f];
 if(!(scale>0)||!m.every(Number.isFinite))throw Error('Check the placement of '+s.name);
 return m
}
export async function addSheets(dest,out,base,sheets,options,groups){
 const ctx=dest.context,res=out.node.normalizedEntries().Resources;
 let props=res.lookup(N('Properties'));
 if(!props){props=ctx.obj({});res.set(N('Properties'),props)}
 for(const s of sheets){
  let asset,viewport;
  if(s.kind==='pdf'){
   if(s.layer&&!s.layerIds?.length)throw Error('Cannot identify the copied layer on '+s.name+'. Reopen the sheet.');
   viewport=s.pdfPage.getViewport({scale:s.renderScale});
   const bm={scale:s.renderScale,styles:{}};
   const page={bm,pageNumber:s.page,userUnit:s.pdfPage.userUnit||1,getViewport:o=>s.pdfPage.getViewport(o)};
   const ids=s.layer?s.layerIds:null;
   const mode=ids?{layers:ids}:'all';
   // The same PDF can appear on the map several times with different colours.
   // Only override ink in this sheet's exported copy.
   const sheetInk=options.original?null:s.color;
   const data=await write(await s.file.arrayBuffer(),page,mode,{},[],[],[],[],undefined,{flatten:true,mono:options.mono,sheetInk});
   const file=await PDFDocument.load(data),p=file.getPage(0);
   const [left,bottom,right,top]=s.pdfPage.view;
   asset=await dest.embedPage(p,{left,bottom,right,top},[1,0,0,1,0,0])
  }else{
   const canvas=document.createElement('canvas'),im=s.bitmap||s.source;
   canvas.width=im.width;canvas.height=im.height;
   canvas.getContext('2d').drawImage(im,0,0);
   const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
   if(!blob)throw Error('Unable to embed '+s.name);
   asset=await dest.embedPng(await blob.arrayBuffer());
   viewport={convertToViewportPoint:(x,y)=>[x*s.source.width,(1-y)*s.source.height]}
  }
  const m=sheetMatrix(base,s,viewport).map(x=>x.toFixed(10)).join(' ');
  const key=out.node.newXObject('MapSheet',asset.ref);
  const alpha=s.opacity??1;
  const state=out.node.newExtGState('SheetStyle',dest.context.obj({CA:alpha,ca:alpha,BM:s.blend==='paper'?'Normal':'Multiply'}));
  const paper=s.blend==='paper'?'1 g '+(s.kind==='pdf'?s.pdfPage.view.slice(0,2).concat([asset.width,asset.height]).join(' '):'0 0 1 1')+' re f ':'';
  const group=ctx.register(ctx.obj({Type:'OCG',Name:lib.PDFHexString.fromText('Sheet · '+s.name)}));
  const tag=props.uniqueKey('Sheet');
  props.set(tag,group);groups.push(group);
  out.pushOperators(PDFOperator.of('/OC '+tag+' BDC q '+state+' gs '+m+' cm '+paper+key+' Do Q EMC'))
 }
}
