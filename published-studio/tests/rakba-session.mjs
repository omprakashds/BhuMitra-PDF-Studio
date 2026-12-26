import assert from 'node:assert/strict';
import {drafts,recover,rowKey,resumeRow} from '../dist/rakba-session.js';
import {generate} from '../dist/rakba-geometry.js';
const ring=[{x:0,y:0},{x:100,y:0},{x:100,y:100},{x:0,y:100}];
const g={id:'139',factor:.001,ring,errors:[],rows:[{row:212,ss:'515',target:4},{row:213,ss:'528',target:6}],checked:new Set([0]),locks:new Set(['edge']),redo:[],undo:[]};
const alts=generate(g,g.factor);
g.item=alts.at(-1);g.undo.push(alts[0]);
const saved=structuredClone(drafts([g])).get('139');
const restored={...g,checked:new Set(),item:null,locks:new Set(),undo:[]};
assert(recover(restored,saved));
assert(restored.checked.has(0)&&restored.locks.has('edge'));
assert.equal(restored.undo.length,1);
assert.deepEqual(restored.item.parts,g.item.parts);
assert(!recover({...restored,factor:.002},saved));
assert(!recover({...restored,ring:ring.slice().reverse()},saved));
assert(!recover({...restored,rows:[{...g.rows[0],target:3},g.rows[1]]},saved));
assert(!recover({...restored,errors:['scale']},saved));
assert.equal(drafts([{...g,approved:true}]).size,0);
const rows=[...g.rows,{row:null,ss:'501'},{row:null,ss:'502'}].map(r=>({g,r}));
assert.equal(resumeRow(rows,rowKey(rows[1])),rows[1]);
assert.equal(resumeRow(rows,rowKey(rows[3])),rows[3]);
console.log('Restored plot, neighbour, partial review, undo and locks. Rejected changed scale, boundaries and targets.');

import {afterReview} from '../dist/rakba-session.js';
const group=id=>({id,checked:new Set(),item:{}});
const earlier=group('1'),current=group('602'),next=group('603'),last=group('604');
const entry=(g,i,row)=>({g,i,r:{row,ss:String(i+1)}});
const sheet=[entry(earlier,0,2),entry(current,0,730),entry(current,1,731),entry(next,0,732),entry(last,0,733),entry(current,2,null)];
current.checked.add(0);
assert.equal(afterReview(sheet,sheet[1]),sheet[2]);
current.checked.add(1);
assert.equal(afterReview(sheet,sheet[2]),sheet[5]);
current.checked.add(2);current.approved=true;
for(const pos of [1,2,5]){
 const dest=afterReview(sheet,sheet[pos]);
 assert.equal(dest,sheet[3]);
 const reopened=structuredClone(sheet);
 assert.equal(resumeRow(reopened,rowKey(dest)),reopened[3])
}
next.item=null;
assert.equal(afterReview(sheet,sheet[2]),sheet[3]);
next.approved=true;
assert.equal(afterReview(sheet,sheet[2]),sheet[3]);
last.approved=true;
assert.equal(afterReview(sheet,sheet[4]),sheet[4]);
console.log('602 → 603, generated neighbours, resume, flagged rows and no end wrap passed');
