import assert from 'node:assert/strict';
import fs from 'node:fs';
import lib from '../dist/writer.js';
import {write} from '../dist/vector.js';
import {layout} from '../dist/print-layout.js';
import {boundaryInfo,rectangle} from '../dist/print-boundary.js';
const pt=72/25.4;
const f=await lib.PDFDocument.create(),p=f.addPage([841*pt,1189*pt]);
for(const start of [100,500])p.drawLine({start:{x:start*pt,y:500*pt},end:{x:(start+25)*pt,y:500*pt},thickness:1});
const bytes=await f.save();
for(const scale of [1,2.4]){
 const page={pageNumber:1,bm:{scale},userUnit:1,getViewport:()=>({width:841*pt*scale,height:1189*pt*scale,convertToPdfPoint:(x,y)=>[x/scale,1189*pt-y/scale]})};
 const point=(x,y)=>({x:x*pt*scale,y:y*pt*scale});
 const boundary=boundaryInfo(rectangle(point(90,670),point(135,710)),page);
 const mm=[841,1189],base={boundary,source:4000,margin:5,paper:'A4'};
 assert.throws(()=>layout(mm,{...base,target:1000,boundary:null}));
 assert.throws(()=>layout(mm,{...base,target:1000,source:0}));
 assert.throws(()=>boundaryInfo([point(10,10),point(90,90),point(90,10),point(10,90)],page));
 for(const target of [1000,4000]){
  const plan=layout(mm,{...base,target});
  assert.equal(plan.factor,4000/target);
  const out=await write(bytes,page,'all',{},[],[],[],[],undefined,{plan});
  const file=await lib.PDFDocument.load(out),pg=file.getPage(0);
  const stream=pg.node.Contents().asArray().map(ref=>Buffer.from(lib.decodePDFRawStream(file.context.lookup(ref)).decode()).toString()).join('\n');
  assert.match(stream,/h W n/);
  assert(Math.abs(pg.getWidth()/pt-297)<.001);
  const factor=Number(stream.match(/q ([\d.]+) 0\.0+ 0\.0+ /)[1]);
  assert.equal(factor*25,target===1000?100:25);
  fs.writeFileSync('/tmp/detail-'+target+'.pdf',out)
 }
}
console.log('Calibrated detail print checks passed')
p.setRotation(lib.degrees(90));
const rotated={pageNumber:1,bm:{scale:1},userUnit:1,getViewport:()=>({width:1189*pt,height:841*pt,convertToPdfPoint:(x,y)=>[y,x]})};
const polygon=boundaryInfo([[465,95],[550,95],[550,108],[525,140],[465,140]].map(([x,y])=>({x:x*pt,y:y*pt})),rotated);
const original=layout([1189,841],{boundary:polygon,source:4000,target:1000,border:true});
assert.deepEqual(original.size,[1189,841]);
const plan=layout([1189,841],{paper:'A3',boundary:polygon,source:4000,target:1000,border:true});
const rotatedOut=await write(await f.save(),rotated,'all',{},[],[],[],[],undefined,{plan});
fs.writeFileSync('/tmp/detail-rotated.pdf',rotatedOut);
assert.equal((await lib.PDFDocument.load(rotatedOut)).getPage(0).getRotation().angle,90)
