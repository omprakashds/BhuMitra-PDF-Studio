import assert from 'node:assert/strict';
import {id,columns,estimate,references} from '../dist/excel-scale.js';
import {csv} from '../dist/rakba-import.js';
import {indexLayer} from '../dist/parcel-align.js';
import {segments} from '../dist/align.js';
import {u as convert} from '../dist/_next/static/chunks/units-yW7EL_fO.js';
const table=csv('SS Plot Number,Rakba (Acre)\nSS-1,0.025\nSS-2,0.041\nSS-3,0.018\nSS-4,0.032\nSS-5,0.056');
assert.deepEqual(columns(table[0]),[0,1]);
assert.deepEqual(columns(['Rakba (Acre)','SS Plot Number']),[1,0]);
assert.equal(id('SS-१.0'),'1');
const group='blue',names=new Map([[group,'SS blue']]),objects=[];
const mpp=1000*.0254/(2*72);
const rect=(x,y,w,h)=>[{x,y},{x:x+w,y},{x:x+w,y:y+h},{x,y:y+h}];
for(let i=1;i<=5;i++){
 const x=i*100,h=+table[i][1]*4046.8564224/(100*mpp*mpp);
 objects.push({type:'line',key:'k'+i,group,ink:'#0000ff',closed:true,points:rect(x,0,100,h)});
 objects.push({type:'text',text:String(i),group,points:rect(x+42,10,6,8)});
}
const layer=indexLayer(objects,segments(objects,names,{}),names,{}, {width:1000,height:1000},group,'blue',new Set(['1','2','3','4','5']));
const rows=references(table,0,1,layer);
assert.deepEqual(rows.map(r=>r.reason),Array(5).fill(''));
const result=estimate(rows);
assert(Math.abs(result.mpp-mpp)<1e-10);
const c=result.cal;
assert(Math.abs(Math.sqrt(convert(+c.value,c.unit,{})/c.pixels)*2*72/.0254-1000)<1e-8);
rows[4].use=false;assert.throws(()=>estimate(rows),/five/);
for(const data of [
 [...table.slice(0,5),['SS-6',0.11],['7',0.1]],
 [...table,['5.0',.01]],
 [...table.slice(0,5),['5','#CHECK']],
 [...table.slice(0,5),['5',0]]
])assert.throws(()=>estimate(references(data,0,1,layer)),/five/);
for(const type of ['multiple','duplicate','crossed','open','overlap']){
 const l=structuredClone(layer);
 if(type==='multiple')l.labels.push({x:145,y:15,value:'72'});
 if(type==='duplicate')l.labels.push({x:645,y:15,value:'1'});
 if(type==='crossed'){const p=l.cells[0].points;l.cells[0].points=[p[0],p[2],p[1],p[3]]}
 if(type==='open')l.cells.pop();
 if(type==='overlap'){l.cells[0].points=rect(100,0,110,40);l.cells[0].box.width=110}
 assert.throws(()=>estimate(references(table,0,1,l)),/five/,type);
}
const outlier=references([...table.slice(0,5),['5',56]],0,1,layer);
assert(Math.abs(estimate(outlier).mpp-mpp)<1e-10);
assert(estimate(outlier).peak>90);
console.log('Matched five simulated SS boundaries at 1:1000. Invalid, ambiguous, overlapping, deselected, duplicate and outlier tests passed.');
import {surveyLayer} from '../dist/excel-scale.js';
const mixed=['SS Plot Number','SS Rakba (Acre)','RS Plot Number','RS Rakba (Acre)'];
assert.deepEqual(columns(mixed,'RS'),[2,3]);
assert.deepEqual(columns(mixed,'SS'),[0,1]);
assert.deepEqual(columns(['SS Plot Number','SS Rakba (Acre)'],'RS'),[-1,-1]);
const combined=[mixed,...table.slice(1).map(([ss,a])=>[ss,a,ss.replace('SS','RS'),+a*2])];
const both=[...objects.map(o=>({...o,color:'#0000ff'})),...objects.map(o=>({...o,ink:'#dd2222',color:'#dd2222',text:o.text?'RS-'+o.text:undefined,points:o.points.map(p=>({...p,y:p.y*2}))}))];
const neutral=new Map([[group,'Survey']]);
const index=segments(both,neutral,{});
for(const mode of ['RS','SS']){
 const wanted=new Set(['1','2','3','4','5']);
 const selected=surveyLayer(both,index,neutral,{}, {width:1000,height:1000},group,mode,wanted);
 const data=references(combined,...columns(mixed,mode),selected,mode);
 assert.equal(data.filter(r=>r.use).length,5);
 const est=estimate(data,mode);
 assert(Math.abs(est.mpp-mpp)<1e-10);
 assert(est.cal.plotName.startsWith('Excel '+mode+' · '));
 assert.throws(()=>estimate(references(combined,...columns(mixed,mode==='SS'?'RS':'SS'),selected,mode),mode),/five/)
}
console.log('RS and SS mixed worksheet, same plot numbers, different coloured geometry and wrong prefixes passed');
const ambiguous=both.map(o=>o.type==='text'?{...o,color:null,ink:null}:o);
const unsafe=surveyLayer(ambiguous,segments(ambiguous,neutral,{}),neutral,{},{width:1000,height:1000},group,'RS',new Set(['1','2','3','4','5']));
assert.throws(()=>estimate(references(combined,2,3,unsafe,'RS'),'RS'),/five/);

import {layerFilter} from '../dist/excel-scale.js';
import {csvRows} from '../dist/rakba-import.js';
const subset=layerFilter([{value:'3'},{value:'1/2'},{value:'७'},{value:'7'}],'RS');
const input=csvRows('Plot,Acre\nRS-७,1\nSS-3,4\n7,1\nRS-1/2,1\n3.0,1\n"unused tail');
input.next();
for(const row of input)if(subset.take(row,0))break;
assert.equal(subset.total,3);
assert.equal(subset.found,3);
assert.deepEqual(subset.rows.map(r=>r.number),[2,4,5,6]);
const missing=layerFilter([{value:'123'},{value:'130'}],'SS');
for(let n=0;n<30000;n++)assert.equal(missing.take([n===29999?'SS-123':'5'],0),false);
assert.equal(missing.found,1);
assert.equal(missing.rows.length,1);
