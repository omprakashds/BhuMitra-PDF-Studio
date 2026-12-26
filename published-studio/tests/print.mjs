import lib from '../dist/writer.js';
import {write} from '../dist/vector.js';
import fs from 'node:fs';
import assert from 'node:assert/strict';
const {PDFDocument,PDFName}=lib,doc=await PDFDocument.create(),ctx=doc.context,p=doc.addPage([841*72/25.4,1189*72/25.4]);
const groups=['Red','Blue'].map(name=>ctx.register(ctx.obj({Type:'OCG',Name:lib.PDFString.of(name)})));
doc.catalog.set(PDFName.of('OCProperties'),ctx.obj({OCGs:groups,D:{Order:groups,ON:groups}}));
p.node.set(PDFName.of('Resources'),ctx.obj({Properties:{Red:groups[0],Blue:groups[1]}}));
p.node.set(PDFName.of('Contents'),ctx.register(ctx.flateStream('/OC /Red BDC 1 0 0 RG 5 w 250 250 1700 2200 re S EMC\n/OC /Blue BDC 0 0 1 RG 7 w 400 400 1700 2200 re S EMC')));
const data=await doc.save(),page={pageNumber:1,userUnit:1,bm:{scale:1},getViewport:()=>({convertToViewportPoint:(x,y)=>[x,y],convertToPdfPoint:(x,y)=>[x,y]})};
fs.writeFileSync('/tmp/fixture.pdf',data);
for(const mode of ['all','red','blue',...groups.map(r=>r.objectNumber+'R'),'plots','drawing']){
 const output=await write(data,page,mode,{},[],[{points:[{x:100,y:100},{x:700,y:300},{x:500,y:500}]}]);
 const out=await PDFDocument.load(output);
 assert.equal(out.getPage(0).getWidth(),p.getWidth());assert.equal(out.getPage(0).getHeight(),p.getHeight());
 fs.writeFileSync('/tmp/test-'+mode+'.pdf',output);
 console.log(mode,output.length)
}
const refs=groups.map(g=>g.objectNumber+'R');
for(const layers of [refs,refs.slice(0,1),refs.slice(1)]){
 const result=await write(data,page,{layers}, {},[],[]);
 const file=await PDFDocument.load(result),stream=file.getPage(0).node.Contents();
 const raw=Buffer.from(lib.decodePDFRawStream(stream).decode()).toString();
 assert.equal(raw.split(/\bS\b/).length-1,layers.length);
 assert.equal(file.getPage(0).getWidth(),p.getWidth())
}
console.log('Multiple and single layer vector export passed')
const rectangle=[{x:250,y:250},{x:1950,y:250},{x:1950,y:2450},{x:250,y:2450}];
const original={type:'line',group:refs[0],key:'p/'+refs[0]+'/1',points:rectangle,original:rectangle,index:0,closed:true,removed:true};
const part={type:'line',group:refs[0],source:original.key,inherit:true,key:'copy/1',points:[{x:250,y:250},{x:600,y:250}]};
for(const mode of ['red','blue',{layers:refs},{layers:refs.slice(1)}]){
 const result=await write(data,page,mode,{[original.key]:{removed:{0:true}}},[part,original],[]);
 const file=await PDFDocument.load(result),stream=file.getPage(0).node.Contents();
 const raw=Buffer.from(lib.decodePDFRawStream(stream).decode()).toString();
 const red=mode==='red'||mode.layers?.includes(refs[0])||false;
 assert.equal(raw.includes('250 250 m 600 250 l S'),red);
 if(red)assert.match(raw,/Red BDC[^]*600 250 l S [^]*EMC/);
}
console.log('Edited strokes stay inside the original layer with colour separation')
