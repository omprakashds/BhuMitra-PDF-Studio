import assert from 'node:assert/strict';
import {records,match} from '../dist/rakba-import.js';
import {generate,check} from '../dist/rakba-geometry.js';
import {bounds} from '../dist/print-boundary.js';
const theta=.39,cos=Math.cos(theta),sin=Math.sin(theta);
const p=(x,y)=>({x:200+cos*x-sin*y,y:100+cos*y+sin*x});
function box(x,y,w,h){
 const points=[p(x,y),p(x+w,y),p(x+w,y+h),p(x,y+h)];
 return {points,box:bounds(points)}
}
const rs={cells:[box(0,0,100,100)],labels:[{...p(10,10),value:'43'}]};
const cells=[box(0,0,60,100),box(60,0,40,40),box(60,40,40,60)];
const labels=[{...p(30,50),value:'66'},{...p(78,20),value:'67'},{...p(80,70),value:'68'}];
const rows=records([[],[43,10,'',2.7],[43,10,66,5.5],[43,10,'',1.8]],[0,1,2,3]);
const run=(labels,cellsArg=cells)=>match(rows,rs,{cells:cellsArg,labels},Math.sqrt(.001*40.468564224))[0];
for(const n of [3,1]){
 const g=run(labels.slice(0,n));
 assert.deepEqual(g.errors,[]);
 assert.deepEqual(g.rows.map(r=>r.ss),n===3?['68','66','67']:['67','66','68']);
 if(n===1){
  assert.equal(g.rows[0].old,cells[2].points);
  assert.equal(g.rows[2].old,cells[1].points);
  assert(g.rows[0].unlabelled&&g.rows[2].unlabelled&&g.warnings.length);
 }
 const item=generate(g,.001)[0];
 assert.equal(item.method,'Batwara · blue directions');
 assert(item.stats.every(s=>Math.abs(s.delta)<1e-7));
 assert(check(g,item.parts,.001).ok);
 assert(item.metric.mean<3);
 assert(item.internal.some(({a,b})=>Math.abs(a.x-p(55,0).x)<1e-6||Math.abs(b.x-p(55,0).x)<1e-6));
}
assert(run(labels.slice(0,1),cells.slice(0,2)).errors.length);
assert(run(labels.slice(0,1),[cells[0],cells[1],cells[1]]).errors.length);
assert.deepEqual(rows.map(r=>r.ss),['','66','']);
console.log('Rotated T, two unnumbered plots, correct Rakba, no gaps and rejection of incomplete blue coverage passed');
