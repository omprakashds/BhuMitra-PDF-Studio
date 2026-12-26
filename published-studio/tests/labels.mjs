import lib from '../dist/writer.js';
import {write} from '../dist/vector.js';
import {geometry,digits,increment,encodeLabel} from '../dist/map-labels.js';
import {readFileSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const {PDFDocument,PDFName,PDFString}=lib;
const doc=await PDFDocument.create(),p=doc.addPage([2384,3370]),ctx=doc.context;
const groups=['Red','Blue'].map(name=>ctx.register(ctx.obj({Type:'OCG',Name:PDFString.of(name)})));
doc.catalog.set(PDFName.of('OCProperties'),ctx.obj({OCGs:groups,D:{Order:groups,ON:groups}}));
p.node.set(PDFName.of('Resources'),ctx.obj({Properties:{Red:groups[0],Blue:groups[1]}}));
p.node.set(PDFName.of('Contents'),ctx.register(ctx.flateStream('/OC /Red BDC 1 0 0 RG 25 25 2100 3100 re S EMC\n/OC /Blue BDC 0 0 1 RG 40 40 2100 3100 re S EMC')));
const data=await doc.save(),vp={convertToPdfPoint:(x,y)=>[x,3370-y]},page={pageNumber:1,bm:{scale:1,userUnit:1},userUnit:1,getViewport:()=>vp};
const labels=['Khesra 125/1','खेसरा १२५/२'].map((text,i)=>({text,x:950,y:500+i*300,align:'center',color:i?'#0000aa':'#ff0000',angle:i?-12:0,size:80,bold:!!i,group:groups[i].objectNumber+'R'}));
assert.equal(increment('012/९९'),'012/१००');
assert.equal(increment('002'),'003');assert.equal(digits('१२३/४',false),'123/4');
assert.throws(()=>encodeLabel('🚗'));assert.equal(geometry(labels[0],1).origin.y,528);
for(const mode of ['all','red','blue',{layers:[labels[1].group]}]){
 const output=await write(data,page,mode,{labels},[],[],[],[],s=>readFileSync('dist/fonts/'+s+'.ttf'));
 const file=await PDFDocument.load(output),n=file.getPage(0).node;
 assert.equal(n.Resources().lookup(PDFName.of('Font')).keys().length,mode==='all'?2:1);
 assert.equal(file.getPage(0).getWidth(),2384);
 writeFileSync('/tmp/labels-'+(mode.layers?'layer':mode)+'.pdf',output)
}
console.log('Multilingual map label numbering, geometry, layer and font checks passed')
const source=await PDFDocument.create(),orig=source.addPage([2384,3370]);
orig.node.set(PDFName.of('Contents'),source.context.register(source.context.flateStream('BT (125) Tj ET')));
const key='t/base/2/125',edited={key,type:'text',group:'base',text:'१२६',original:'125',points:[{x:120,y:200},{x:150,y:200}],h:11};
const changed=await write(await source.save(),page,'all',{[key]:{text:edited.text}},[edited],[],[],[],s=>readFileSync('dist/fonts/'+s+'.ttf'));
writeFileSync('/tmp/labels-replacement.pdf',changed);
assert.equal((await PDFDocument.load(changed)).getPage(0).node.Resources().lookup(PDFName.of('Font')).keys().length,1);
const {centreOf}=await import('../dist/label-tools.js'),{inside}=await import('../dist/pdf-offset.js');
const concave=[[0,0],[40,0],[40,8],[8,8],[8,40],[0,40]].map(([x,y])=>({x,y}));
assert(inside(concave,centreOf(concave)));
console.log('Verified interior point in an L-shaped plot and embedded font for a replacement')
