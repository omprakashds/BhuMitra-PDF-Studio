import assert from 'node:assert/strict';
import lib from '../dist/writer.js';
import {write} from '../dist/vector.js';

const {PDFDocument,PDFName,PDFString,decodePDFRawStream}=lib;
const source=await PDFDocument.create(),ctx=source.context,p=source.addPage([300,300]);
const blue=ctx.register(ctx.obj({Type:'OCG',Name:PDFString.of('Blue')}));
p.node.set(PDFName.of('Resources'),ctx.obj({Properties:{Blue:blue}}));
p.node.set(PDFName.of('Contents'),ctx.register(ctx.flateStream(
 '/OC /Blue BDC 1 g 0 0 300 300 re f 0 0 1 RG 20 20 100 100 re S 0 g 20 20 5 5 re f EMC'
)));
const data=await source.save(),getViewport=()=>({convertToViewportPoint:(x,y)=>[x,300-y],convertToPdfPoint:(x,y)=>[x,300-y]});
const page={pageNumber:1,bm:{scale:1},userUnit:1,view:[0,0,300,300],getViewport};
const sheet={name:'Blue',kind:'pdf',layer:'blue',layerIds:[blue.objectNumber+'R'],pdfPage:page,page:1,file:new Blob([data]),renderScale:1,placement:{scale:1,rotation:0,x:0,y:0},source:{width:300,height:300}};
async function forms(colors,options={}){
 const pdf=await write(data,page,'all',{},[],[],[],[],undefined,{map:true,blankBase:true,sheets:colors.map(color=>({...sheet,color})),...options});
 const result=await PDFDocument.load(pdf);
 return result.context.enumerateIndirectObjects().filter(([,o])=>o.dict?.get(PDFName.of('Subtype'))===PDFName.of('Form')).map(([,o])=>Buffer.from(decodePDFRawStream(o).decode()).toString())
}
const [green,custom]=await forms(['#00ff00','#ff0080']);
assert.match(green,/0 1 0 RG/);
assert.match(green,/0 1 0 rg/);
assert.match(green,/300 300 re f/);
assert.match(custom,/1 0 0.5019608 RG/);
assert.doesNotMatch(custom,/0 1 0 RG/);
for(const opt of [{original:true},{mono:true}])assert.doesNotMatch((await forms(['#00ff00'],opt))[0],/0 1 0 RG/);
assert.match((await forms(['']))[0],/0 0 1 RG/);
