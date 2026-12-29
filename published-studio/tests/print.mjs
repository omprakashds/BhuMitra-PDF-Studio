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

import {surveyPDF,filename,mapChoices} from '../dist/survey-export.js';
import {newStroke} from '../dist/drawn-line.js';
import {layout as paperPlan} from '../dist/print-layout.js';
{
 const [rs,ss]=mapChoices([[refs[0],{name:'Red'}],[refs[1],{name:'Blue'}]],[]);
 const sources={rs,ss,work:ss};
 const changes=newStroke(newStroke({},[{x:11,y:12},{x:23,y:35}],false,refs[0],'#ff0000',.25),[{x:40,y:40},{x:70,y:80}],false,refs[1],'#00ff00',.25);
 const plan=paperPlan([841,1189],{paper:'A0',source:1000,target:4000});
 assert.equal(filename('Dhawai (428).pdf',1,'compareSS',plan),'Dhawai_428_Kistwar_vs_Khanapuri_1-4000.pdf');
 for(const key of ['rsMap','kistwar','khanapuri','compareSS','compareRS']){
  const bytes=await surveyPDF({data,page,key,sources,changes,objects:[],plots:[],plan,dashed:true});
  const doc=await PDFDocument.load(bytes),out=doc.getPage(0),n=PDFName.of;
  assert.equal(out.getWidth(),841*72/25.4);
  const oc=doc.catalog.lookup(n('OCProperties')),ids=oc.lookup(n('OCGs')).asArray();
  const names=ids.map(id=>doc.context.lookup(id).lookup(n('Name')).decodeText());
  const compare=key.startsWith('compare'),red=['rsMap','compareRS'].includes(key);
  assert.deepEqual(names,compare?[red?'RS':'Kistwar SS','Khanapuri SS']:[red?'RS':key==='kistwar'?'Kistwar SS':'Khanapuri SS']);
  const forms=out.node.Resources().lookup(n('XObject')).entries().map(([,ref])=>Buffer.from(lib.decodePDFRawStream(doc.context.lookup(ref)).decode()).toString());
  assert.equal(forms.length,names.length);
  for(const [i,stream] of forms.entries()){
   assert.equal(stream.includes('40 40 m 70 80 l'),names[i]==='Khanapuri SS');
   assert(!stream.includes('11 12 m 23 35 l'))
   assert.equal(stream.includes('[4 2] 0 d'),key==='compareSS'&&i===0);
   assert.match(stream,names[i]==='Khanapuri SS'?/0 0 0 RG/:names[i]==='RS'?/0\.827451 0\.1254902 0\.172549 RG/:/0 0\.3607843 0\.8392157 RG/);
   assert(!stream.includes('/OC /'))
  }
 }
}
{
 const sheet={kind:'pdf',page:1,pdfPage:page,file:new Blob([data]),name:'Copied SS',layerIds:[refs[1]],renderScale:1,placement:{x:25,y:70,rotation:0,scale:1}};
 const items=mapChoices([[refs[0],{name:'RS'}],[refs[1],{name:'SS'}]],[sheet]);
 const sources={ss:items.find(s=>s.sheet),work:items[1]};
 const bytes=await surveyPDF({data,page,key:'compareSS',sources,changes:{},objects:[],plots:[],plan:paperPlan([841,1189])});
 const doc=await PDFDocument.load(bytes),out=doc.getPage(0);
 const streams=out.node.Contents().asArray().map(ref=>Buffer.from(lib.decodePDFRawStream(doc.context.lookup(ref)).decode()).toString()).join(' ');
 assert.match(streams,/25\.0+ 70\.0+ cm/);
 assert.equal((streams.match(/ BDC/g)||[]).length,2);
}
console.log('Survey presets, independent comparison layers, copied sheet placement and worked ink passed');
