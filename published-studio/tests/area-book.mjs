import assert from 'node:assert/strict';
import {vectorEntries} from '../dist/area-vectors.js';
import {areaBook} from '../dist/area-book.js';
const rect=(x,y,w=10,h=w)=>[{x,y},{x:x+w,y},{x:x+w,y:y+h},{x,y:y+h}];
const path=(x,y,group='A',ink='#0000ff')=>({group,type:'line',closed:true,points:rect(x,y),ink});
const label=(x,y,text,group='A',color='#0000ff')=>({type:'text',text,group,color,points:rect(x,y,2),key:[x,y,text,group].join()});
const objects=[path(10,10),label(12,12,'SS-१२/३'),path(20,10),path(30,10),label(31,12,'7'),label(36,12,'8'),
 path(10,10,'B','#ff0000'),label(12,12,'RS-12/3','B','#ff0000'),path(40,10),label(41,12,'1'),path(50,10),label(51,12,'1')];
const names=new Map([['A','Blue'],['B','Red']]);
const vectors=vectorEntries(objects,names,{},100,100);
assert.equal(vectors.length,7);
assert.deepEqual(vectors.filter(p=>p.pixels).map(p=>[p.value,p.pixels,p.source]),[['12/3',100,'Blue'],['12/3',100,'Red']]);
assert.equal(vectors.filter(p=>p.issue==='Repeated number').length,2);
assert.equal(vectors.filter(p=>p.issue==='No readable number').length,1);
assert.equal(vectorEntries(objects,names,{B:{opacity:0}},100,100).length,6);
const opts={image:{width:100,height:100},vectors,labels:[{text:'Scale 1:1000'},{text:'12/3'},{text:'14/2/1'}],added:[{name:'Manual',pixels:120}],scale:1,mode:'area',signal:new AbortController().signal,progress:()=>{}};
const data=await areaBook(opts);
assert.deepEqual(data.map(s=>s.rows.length-1).slice(0,4),[8,2,1,6]);
assert(data[3].rows.slice(1).every(row=>row[1]===null));
assert(!data[0].rows.some(r=>r[0]==='Scale 1:1000'));
const unset=await areaBook({...opts,scale:0});
assert(unset[0].rows.slice(1).every(row=>row[1]===null));
const scan=await areaBook({...opts,vectors:null,labels:[{text:'3'},{text:'4/1'},{text:'5',review:true}],WorkerClass:class{constructor(){throw Error('Unavailable')}}});
assert.deepEqual(scan[0].rows.slice(1).map(r=>r[0]),['3','4/1','5']);
assert.equal(scan[1].rows.length,1);
const grid=[];
for(let i=0;i<857;i++){
 const x=10+i%30*10,y=10+Math.floor(i/30)*10;
 grid.push(path(x,y),label(x+3,y+3,String(i+1)))
}
const full=vectorEntries(grid,names,{},400,400);
assert.equal(full.length,857);
assert(full.every(p=>p.pixels===100&&!p.issue));
console.log('857 parcels, separate layers, missing and ambiguous labels, failed detector and uncalibrated export passed');

for(const report of [data,unset,scan]){
 for(const sheet of report){
  assert.deepEqual(sheet.rows[0],['Plot Number','Rakba (Decimal)','Remarks']);
  assert(sheet.rows.every(r=>r.length===3));
 }
}
assert.deepEqual(data[2].rows[1],['Manual',2.96526,'']);
assert.deepEqual(data[1].rows.slice(1).map(r=>r[2]).sort(),['Blue','Red']);
const clean=await areaBook({...opts,vectors:[{value:'007',pixels:40.468564224}],labels:[]});
assert.deepEqual(clean[0].rows[1],['007',1,'']);
assert(data[3].rows.slice(1).every(r=>r[2]));

// Mobile download managers may use the Blob type instead of the .xlsx filename.
const {r:excelWorkbook,zip}=await import('../dist/_next/static/chunks/colourNames-BoETVYye.js');
const download=excelWorkbook([{name:'All plots',rows:[['Plot Number','Rakba (Decimal)','Remarks'],['1',2.5,'']]}]);
assert.equal(download.type,'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
assert.equal(zip([]).type,'application/zip');

const drawnOnly=await areaBook({...opts,vectors:[],labels:[]});
assert.equal(drawnOnly[0].name,'Added plots');
assert.equal(drawnOnly[0].rows[1][0],'Manual');
assert.equal(drawnOnly[0].rows[1].length,3);
