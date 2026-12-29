import assert from 'node:assert/strict';
import {records,match} from '../dist/rakba-import.js';
import {generate,check} from '../dist/rakba-geometry.js';
import {snapshot} from '../dist/rakba-save.js';
import {afterReview} from '../dist/rakba-session.js';
const scale=Math.sqrt(.001*40.468564224),f=.001;
const cell=x=>({points:[{x,y:0},{x:x+100,y:0},{x:x+100,y:100},{x,y:100}],box:{x,y:0,width:100,height:100}});
const red={cells:[cell(0),cell(150)],labels:[{x:30,y:40,value:'602'},{x:200,y:40,value:'603'}]};
const blue={cells:[cell(0),cell(150)],labels:[{x:50,y:40,value:'100'},{x:200,y:40,value:'101'},{x:400,y:20,value:'1550'}]};
const choices={};
function run(parent,prior=new Map()){
 const rows=records([[],['602',parent,'100',parent],['603',8,'101',8],['604',1,'1600',1]],[0,1,2,3]);
 return match(rows,red,blue,scale,choices,prior)
}
const [g,b]=run(9.01);
assert.equal(g.rows[1].ss,'102');assert.equal(b.rows[1].ss,'103');
assert.equal(run(9.011)[0].rows.length,1);
g.item=generate(g,f)[0];
assert(g.item.ok);assert(Math.abs(g.item.stats[1].actual-.99)<1e-6);
const saved=snapshot(g,f,{project:'test'});
assert(saved.rows[1].surplus);
const [again]=run(9.01,new Map([['602',saved]]));
assert.equal(again.rows[1].ss,'102');
assert(check(again,saved.parts,f).ok);
const [small]=run(100);
assert.equal(small.rows.length,1);
assert.equal(generate(small,f)[0].stats[0].status,'Below target');
const [two]=match(records([[],['602',100,'100',40],['602',100,'222',60]],[0,1,2,3]),red,{cells:[],labels:[]},scale);
const result=generate(two,f)[0];
assert(result.ok);assert(Math.abs(result.stats[0].actual-4)<1e-6);
const items=[g,b].flatMap(g=>g.rows.map((r,i)=>({r,i,g})));
g.approved=true;
assert.equal(afterReview(items,items[1]),items[2]);
console.log('Threshold, extra SS IDs, approval reload, severe shortfalls and worksheet order passed')
import {ssSequence} from '../dist/rakba-balance.js';
const contaminated={labels:[{value:'1657'},{value:'999999'}]};
const seq=ssSequence(contaminated,['001658','999998']);
assert.equal(seq.take(),'1659');
assert.equal(ssSequence(contaminated,['2000'],'2000').take(),'2001');
delete choices['extra:603'];
choices['extra:602']='1000000';
assert.equal(run(9.01)[0].rows[1].ss,'102');
const approved=structuredClone(saved);
approved.rows[1].ss='999999';
const restored=run(9.01,new Map([['602',approved]]));
assert.equal(restored[0].rows[1].ss,'999999');
assert.equal(restored[1].rows[1].ss,'102');
choices.nextSS='1600';
assert.equal(run(9.01)[0].rows[1].ss,'1601');
