import assert from 'node:assert/strict';
import {lockedChange} from '../dist/layers.js';
import {layout} from '../dist/print-layout.js';
import lib from '../dist/writer.js';
import {write} from '../dist/vector.js';
import fs from 'node:fs';
const styles={red:{lock:true},blue:{lock:false}};
assert(lockedChange({}, {'p/red/one':{1:3}},styles));
assert(!lockedChange({}, {'p/blue/one':{1:3}},styles));
assert(lockedChange({}, {labels:[{group:'red'}]},styles));
assert(lockedChange({copies:[{key:'copy/a',source:'p/red/one'}]}, {},styles));
const dims=[210,297];
assert.throws(()=>layout([841,1189],{paper:'A3'}));
assert.equal(layout(dims,{paper:'A0'}).factor,1);
assert(layout(dims,{paper:'A0',fit:true,margin:10}).factor>3);
assert.deepEqual(layout([297,210],{paper:'A0'}).size,[1189,841]);
const f=await lib.PDFDocument.create(),ctx=f.context,p=f.addPage(dims.map(n=>n*72/25.4)),N=lib.PDFName.of;
const layers=['Red','Blue'].map(n=>ctx.register(ctx.obj({Type:'OCG',Name:lib.PDFString.of(n)})));
f.catalog.set(N('OCProperties'),ctx.obj({OCGs:layers,D:{Order:layers,ON:layers}}));
p.node.set(N('Resources'),ctx.obj({Properties:{Red:layers[0],Blue:layers[1]}}));
p.node.set(N('Contents'),ctx.register(ctx.flateStream('/OC /Red BDC 1 0 0 RG 1 w 10 10 100 200 re S EMC\n/OC /Blue BDC 0 0 1 RG 1 w 220 220 100 200 re S EMC')));
const page={pageNumber:1,userUnit:1,bm:{scale:1,styles:{[layers[0].objectNumber+'R']:{ink:'#009900',opacity:50,width:0.5}}},getViewport:()=>({})};
const data=await f.save();
for(const fit of [false,true]){
 const plan=layout(dims,{paper:'A0',fit,margin:10});
 const result=await write(data,page,'all',{},[],[],[],[],undefined,{plan});
 const out=await lib.PDFDocument.load(result),pg=out.getPage(0);
 assert(Math.abs(pg.getWidth()*25.4/72-841)<0.001);
 fs.writeFileSync('/tmp/layers-'+fit+'.pdf',result)
}
console.log('Layer locks, paper selection and export checks passed')
for(const fit of [false,true]){
 const file=await lib.PDFDocument.load(fs.readFileSync('/tmp/layers-'+fit+'.pdf'));
 const page=file.getPage(0),streams=page.node.Contents().asArray();
 const commands=streams.map(ref=>Buffer.from(lib.decodePDFRawStream(file.context.lookup(ref)).decode()).toString()).join('\n');
 const k=Number(commands.match(/q ([\d.]+) 0\.0+ 0\.0+ /)[1]);
 const width=Number(commands.match(/BMAlpha50 gs ([\d.]+) w/)[1]);
 assert(Math.abs(width*k*25.4/72-.5)<.00001);
 assert(commands.includes('0.000000 0.600000 0.000000 RG'));
 assert.equal(commands.match(/BMAlpha50 gs/g).length,1)
}
console.log('Physical stroke width verified at actual size and fit')
