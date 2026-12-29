import assert from 'node:assert/strict';
import {records,csv,autoMap,match,example,factor} from '../dist/rakba-import.js';
const read=t=>records(t,autoMap(t[0]));
assert.equal(read(example).length,6);
const data=read(csv('SS Plot,RS Plot,SS Rakba,RS Rakba\n"001",१,3,10\n\n2,,,\n2,1,4,11\n3A,2,-1,5'));
assert.equal(data[0].ss,'001');
assert.equal(data[1].row,4);assert.equal(data[1].parent,10);
assert.equal(data[1].rs,'1');assert(data[2].errors.includes('Duplicate RS–SS pair'));
assert(data[0].errors.includes('Inconsistent RS Rakba'));assert.equal(data[3].target,null);
assert.equal(factor(0),0);
const q=[{x:0,y:0},{x:100,y:0},{x:100,y:100},{x:0,y:100}];
const layer={cells:[{points:q,box:{x:0,y:0,width:100,height:100}}],labels:[{value:'1',x:25,y:10}]};
assert.match(match(read(example),layer,layer,0)[0].errors.join(),/scale/);
assert.match(match(read(example),layer,layer,1)[1].errors.join(),/RS outline/);
console.log('CSV mapping, source rows, leading zeroes, duplicate and calibration gates passed');
import {generate,assess,check,allocate} from '../dist/rakba-geometry.js';
function parent(arr){
 return {errors:[],ring:q,rows:arr.map((target,i)=>({ss:String(i+1),target}))}
}
const f=.001;
for(const [a,expected] of [[10.5,'Within · over'],[10.99,'Review'],[11,'Over cap'],[9,'Review'],[9.5,'Within · short']])assert.equal(assess(a,10).status,expected);
for(const values of [[3,4,3],Array(10).fill(1),[3,8],[4.5,4.5],[4.01,4.01]]){
 const g=parent(values),list=generate(g,f);
 assert(list.length,g.failure);
 assert(list[0].stats.every(s=>s.over<=.990000001));
 assert(Math.abs(list[0].stats.reduce((s,t)=>s+t.actual,0)-10)<1e-8);
}
assert.equal(generate(parent([4,4]),f).length,0);
const g=parent([3,7]);
g.rows[0].label={x:10,y:45};g.rows[1].label={x:80,y:50};
g.rows[0].old=[q[0],{x:50,y:0},{x:50,y:100},q[3]];
g.rows[1].old=[{x:50,y:0},q[1],q[2],{x:50,y:100}];
const fit=generate(g,f)[0];
assert(Math.abs(fit.stats[0].actual-3)<1e-7);
assert(!check(g,[q,q],f).ok);
g.rows[0].target=g.rows[1].target=5;
assert.equal(generate(g,f)[0].method,'Existing blue');
delete g.rows[1].old;delete g.rows[1].label;
assert(generate(g,f).length);
const L=parent([4,3.5]);L.ring=[q[0],q[1],{x:100,y:50},{x:50,y:50},{x:50,y:100},q[3]];
assert(generate(L,f).length);
console.log('Unequal splits, ten children, mixed geometry, tolerance, exact retention and L-shaped coverage passed');
import {overlaps} from '../dist/rakba-geometry.js';
import {move} from '../dist/rakba-map.js';
const shift=x=>q.map(p=>({...p,x:p.x+x}));
assert(!overlaps(q,shift(100)));
assert(overlaps(q,shift(99)));
assert(overlaps(q,q.slice().reverse()));
assert(overlaps(q,q.map(p=>({x:p.x/2+10,y:p.y/2+10}))));
const side=[{x:30,y:0},{x:30,y:100}],draft=parent([3,7]);
for(const kind of ['edge','middle']){
 const updated=check(draft,move(fit.parts,q,side,kind,{x:5,y:0}),f);
 assert(updated.ok,updated.reason);
 assert(Math.abs(updated.stats[0].actual-(kind==='edge'?3.5:3.25))<1e-6)
}
assert(!check(draft,move(fit.parts,q,side,'edge',{x:11,y:0}),f).ok);
console.log('Parent overlap, shared edge and midpoint edits, post-edit cap passed');
import {planPlots} from '../dist/rakba-workspace.js';
const strips=[0,20,50,100],blue={labels:[],cells:[]};
for(let i=0;i<3;i++){
 const x=strips[i],end=strips[i+1];
 blue.labels.push({x:(x+end)/2,y:50,value:String(101+i)});
 blue.cells.push({box:{x,y:0,width:end-x,height:100},points:[{x,y:0},{x:end,y:0},{x:end,y:100},{x,y:100}]});
}
const scale=Math.sqrt(.001*40.468564224);
const byArea=raw=>match(read(csv(raw)),layer,blue,scale)[0];
const one=byArea('RS Plot,RS Rakba,SS Rakba\n1,10,5.2');
assert.deepEqual(one.errors,[]);
assert.equal(one.rows[0].ss,'103');
assert.equal(one.rows[1].neighbor,true);
assert(!one.warnings.some(s=>s.includes('totals differ')));
const proposal=generate(one,f)[0];
assert.equal(proposal.method,'Shared side · SS 102');
assert(Math.abs(proposal.stats[0].actual-5.2)<1e-7);
assert(Math.abs(proposal.stats[1].actual-2)<1e-7);
const multiple=byArea('RS Plot,RS Rakba,SS Plot,SS Rakba\n1,10,,5\n,,,3\n,,101,2');
assert.deepEqual(multiple.rows.map(r=>r.ss),['103','102','101']);
assert(byArea('RS Plot,RS Rakba,SS Rakba\n1,10,2.5').warnings.some(w=>w.includes('Similar areas')));
const missingOne=byArea('RS Plot,RS Rakba,SS Rakba\n1,10,2\n,,3\n,,4\n,,1');
assert.deepEqual(missingOne.errors,[]);
assert.deepEqual(missingOne.rows.map(r=>r.ss),['101','102','103','104']);
assert(missingOne.rows[3].unlabelled);
assert(byArea('RS Plot,RS Rakba,SS Rakba\n1,10,2\n,,3\n,,3\n,,1\n,,1').errors.length);
const update={id:'1',project:'test',parts:proposal.parts,rows:one.rows};
let uid=0;
const result=planPlots([], [update],()=>++uid);
assert.equal(result.next.length,3);
assert.equal(planPlots(result.next,[update],()=>++uid).next.length,3);
result.next[0].locked=true;
assert.throws(()=>planPlots(result.next,[update],()=>++uid),/Unlock/);
result.next[0].locked=false;result.next[0].points[0].x++;
assert.throws(()=>planPlots(result.next,[update],()=>++uid),/manual/);
console.log('Missing SS column, mixed assignments, ties, local side adjustment, reapproval and map locks passed');
import {plotId} from '../dist/plot-id.js';
assert.equal(plotId('००१.००'),'001');
for(const id of ['001','1/2','1.5','12a','1/3.0'])assert.equal(plotId(id),id);
const imported=read(csv('RS Plot,RS Rakba,SS Plot,SS Rakba\n1.0,120.00,101.0,4.1349\n1,100,,20'));
assert.equal(imported[0].raw[0],'1.0');
assert.equal(imported[0].target,4.1349);
const [conflict]=match(imported,layer,blue,scale);
assert.equal(conflict.rows.filter(r=>!r.neighbor).length,2);
assert.equal(conflict.rows[0].ss,'101');
assert(conflict.rows[0].old);
assert(conflict.rows[0].errors.includes('Inconsistent RS Rakba'));
assert(Math.abs(conflict.available-10)<1e-7);
assert.equal(match(imported,layer,blue,0)[0].available,null);
const bulk={cells:[],labels:[]},sheet=[example[0]];
for(let i=1;i<=857;i++){
 const x=i*120;
 bulk.cells.push({box:{x,y:0,width:100,height:100},points:shift(x)});
 bulk.labels.push({x:x+20,y:50,value:String(i)});
 sheet.push([i+'.0','10',i+'.00',i<=628?'6':'10']);
 if(i<=628)sheet.push(['','','','4']);
}
const matched=match(read(sheet),bulk,bulk,scale);
assert.equal(sheet.length-1,1485);
assert.equal(matched.length,857);
assert(matched.every(g=>g.ring&&Math.abs(g.available-10)<1e-7&&g.rows[0].old));
console.log('857 RS areas resolved across 1485 synthetic rows including invalid child groups');
import {batwara,deviation} from '../dist/rakba-batwara.js';
const split=parent([5,5]);
split.rows[0].old=[q[0],q[1],{x:100,y:46},{x:0,y:46}];
split.rows[1].old=[{x:0,y:46},{x:100,y:46},q[2],q[3]];
split.rows[0].label={x:25,y:25};split.rows[1].label={x:75,y:75};
const near=batwara(split,f,'Closest blue')[0];
assert(near.metric.mean<1e-8);
assert(deviation(split,generate(split,f)[0]).mean>0);
for(const [method,angle,value,expected] of [['Equal',0,0,5],['Set area',90,4.6,4.6],['Proportional',135,0,5]]){
 const item=batwara(split,f,method,angle,0,value)[0];
 assert(Math.abs(item.stats[0].actual-expected)<1e-6);
 assert(check(split,item.parts,f).ok)
}
assert.throws(()=>batwara(split,f,'Set area',0,0,6.2),/cap/);
assert.throws(()=>batwara(split,f,'Equal',45),/No valid split/);
const rs139=parent([38.66,18.32]),ratio=26.93021/10000;
const proportional=batwara(rs139,ratio,'Proportional')[0];
assert(Math.abs(proportional.stats[0].actual-26.93021*38.66/56.98)<1e-6);
assert.equal(proportional.stats[0].status,'Review');
console.log('Closest blue, equal, custom area, angle, label checks and RS 139 proportions passed');
split.rows[0].target=3;split.rows[1].target=7;
const capped=batwara(split,f,'Closest blue')[0];
assert(Math.abs(capped.stats[0].actual-3.99)<1e-7);
assert(capped.ok);
console.log('Closest parallel blue divider respects 0.99 cap');

// A local edit must agree with a clean run, retaining the actual live
// review objects for unrelated groups, including manual choices.
{
 const layer={labels:[],cells:[]},table=[example[0]];
 const size=1000,cache={},choices={},prior=new Map();
 for(let i=1;i<=size;i++){
  const x=i*100;
  layer.labels.push({value:String(i),x:x+50,y:50});
  layer.cells.push({points:q.map(p=>({x:p.x+x,y:p.y})),box:{x,y:0,width:100,height:100}});
  table.push([i,10,i,10])
 }
 const scale=Math.sqrt(40.468564224/1000);
 const run=(memo=cache)=>match(read(table),layer,layer,scale,choices,prior,memo);
 const initial=run();
 initial[5].checked=new Set([0]);initial[5].approved=true;
 table[602][3]=9;
 const start=performance.now(),next=run();
 console.log('1000 RS local match in ms',Math.round(performance.now()-start));
 assert.equal(next.filter((g,i)=>initial[i]!==g).length,1);
 assert.equal(next[601].total,9);
 assert.equal(next[5],initial[5]);
 assert(next[5].approved&&next[5].checked.has(0));
 delete next[5].checked;delete next[5].approved;
 assert.deepEqual(next,run(null));
 table[602][2]=603;
 const conflict=run();
 assert.equal(conflict.filter((g,i)=>next[i]!==g).length,2);
 assert.deepEqual(conflict,run(null));
 table[602][2]=602;table[602][0]=601;
 const moved=run();
 assert.deepEqual(moved,run(null));
 assert.equal(moved.find(g=>g.id==='601').rows.length,2);
 assert.equal(moved[5],next[5]);
}
{
 const sheet=[example[0],[1,10,'',10],[2,10,2,5],['','','',5]];
 const cache={},choices={};
 const run=()=>match(read(sheet),layer,layer,.2,choices,new Map(),cache);
 const first=run();
 assert(first[0].rows[0].inferred);
 sheet[2][2]=1;sheet[2][1]=12;
 const second=run();
 assert.notEqual(second[0],first[0]);
 assert.equal(second[1].rows[1].parent,12);
 assert.deepEqual(second,match(read(sheet),layer,layer,.2,choices));
}

import {validateMapping} from '../dist/rakba-import.js';
const inspect=t=>validateMapping(t,autoMap(t[0]));
assert.deepEqual(inspect(example).issues,[]);
const warnings=csv('RS Plot,RS Rakba,SS Plot,SS Rakba\n924,40,1551,40\n\n925,40,1484,-1\n,,1484,30');
const frozen=JSON.stringify(warnings);
const checked=inspect(warnings);
assert.equal(JSON.stringify(warnings),frozen);
assert.equal(checked.count,3);
assert.deepEqual([...checked.affected],[4,5]);
assert(checked.issues.some(x=>x.row==='3'&&x.message.includes('Blank row')));
assert(checked.issues.some(x=>x.col.startsWith('D')&&x.value==='-1'));
assert.equal(checked.issues.filter(x=>x.message.includes('Duplicate')).length,2);
const missing=inspect([['RS Plot','SS Plot'],['924','1551']]);
assert.equal(missing.issues.filter(x=>x.message.includes('Missing column')).length,2);
assert.equal(records([missing.header,['924','1551']],missing.map)[0].ss,'1551');
assert.equal(inspect([['आरएस प्लॉट','आरएस रकबा','एसएस रकबा'],['९२४','१०','१०']]).issues.length,0);
assert(inspect([example[0],['1',10,'5',10],['2',12,'5',12]]).issues.some(x=>x.message.includes('multiple parents')));
assert.equal(inspect([example[0],['1',10,'',5],['','','',5]]).issues.length,0);
assert(inspect([example[0],['1',10,'5',8]]).issues.some(x=>x.message.includes('differs')));
assert.equal(validateMapping(example,autoMap(example[0]),{rs:new Set(['1'])}).issues.filter(x=>x.message.includes('map layer')).length,3);
console.log('Excel warning-only preflight, missing columns, source references, Hindi, continuation and mixed groups passed');
import {loadTable} from '../dist/rakba-import.js';
const noHeading=await loadTable({name:'source.csv',size:14,text:async()=>'1,10,5,10'},true);
assert.equal(noHeading[1].number,1);
assert.equal(validateMapping(noHeading,[0,1,2,3]).count,1);
const distant=example.map(r=>[...Array(26).fill(''),...r]);
assert.equal(inspect(distant).issues.length,0);
distant[1][0]='missing header';
assert.equal(inspect(distant).issues[0].col,'A');
