import assert from 'node:assert/strict';
import {blueEdit} from '../dist/rakba-blue.js';
import {retiredPlots} from '../dist/rakba-workspace.js';
import {identity,drawnObjects} from '../dist/drawn-line.js';
import {segments} from '../dist/align.js';
import {outlines} from '../dist/mauja.js';
import {edges,area} from '../dist/pdf-objects.js';
const pt=(x,y)=>({x,y}),rect=(x,y,w,h)=>[pt(x,y),pt(x+w,y),pt(x+w,y+h),pt(x,y+h)];
const line=(key,points,group='ss',extra={})=>({key,index:0,points,original:points,type:'line',group,m:identity,mm:.18,ink:group==='ss'?'#2255bb':'#cc2222',...extra});
const names=new Map([['ss','Blue'],['rs','Red']]);
const update={id:'139',when:'test',project:'sheet',ring:rect(50,50,100,100),parts:[rect(50,50,40,100),rect(90,50,60,100)]};
const objects=[line('through',[pt(20,100),pt(180,100)]),line('inside',rect(60,60,30,25),'ss',{closed:true}),line('border',[pt(40,50),pt(120,50)]),line('outer',rect(30,30,160,160),'ss',{closed:true}),line('red',update.ring,'rs'),line('label',[],'ss',{type:'text'}),line('fill',update.ring,'ss',{filled:true}),line('touch',[pt(50,120),pt(20,120)])];
const opts={objects,names,refs:segments(objects,names,{}),changes:{},bm:{styles:{}}};
const {next,count}=blueEdit(opts,'ss',[update]);
assert.equal(count,3);
for(const k of ['through','inside','border'])assert(next[k].removed[0]);
for(const k of ['outer','red','label','fill','touch'])assert(!next[k]);
assert.deepEqual(opts.changes,{});
assert.deepEqual(next.copies.filter(c=>c.source==='through').map(c=>c.points),[[pt(20,100),pt(50,100)],[pt(150,100),pt(180,100)]]);
const green=drawnObjects(next);
assert(green.every(o=>o.group==='ss'&&o.ink==='#2255bb'&&o.draw.width===.18));
assert.equal(green.flatMap(o=>edges(o)).filter(([a,b])=>a.x===90&&b.x===90).length,1);
assert.deepEqual(outlines(green,300,300,true).map(p=>area(p.points)).sort(),[4000,6000]);
assert.throws(()=>blueEdit({...opts,bm:{styles:{ss:{lock:true}}}},'ss',[update]),/Unlock/);
const repeat=blueEdit({...opts,objects:green,refs:segments(green,names,{}),changes:next},'ss',[update]);
assert.equal(drawnObjects(repeat.next).length,green.length);
const legacy={id:'123',points:update.parts[0],rakba:{project:'sheet',rs:'139',reference:JSON.stringify(update.parts[0])}};
assert(retiredPlots([legacy,{id:'unrelated'}],[update]).has('123'));
assert.throws(()=>retiredPlots([{...legacy,locked:true}],[update]),/locked/);
const concave=[pt(50,50),pt(150,50),pt(150,150),pt(125,150),pt(125,70),pt(75,70),pt(75,150),pt(50,150)];
const trim=blueEdit(opts,'ss',[{...update,ring:concave,parts:[concave]}]);
assert.equal(trim.next.copies.filter(c=>c.source==='through').length,3);
console.log('Closed blue children, outside stubs, border overlap, concavity, labels, locks, migration and repeat approval passed');
const historic={...update,rows:[{ss:'515'},{ss:'528'}]};
const restored={id:'green',color:'#008369',name:'SS 515 · RS 139',notes:'By Rakba · Excel row 212 · 38.66 decimal',points:historic.parts[0]};
assert(retiredPlots([restored],[historic]).has('green'));
assert(!retiredPlots([{...restored,points:update.parts[1]}],[historic]).size);
assert(!retiredPlots([{...restored,notes:''}],[historic]).size);
const neighbor={...update,id:'140',ring:rect(150,50,60,100),parts:[rect(150,50,60,40),rect(150,90,60,60)]};
const batch=blueEdit(opts,'ss',[update,neighbor]);
const batchLines=drawnObjects(batch.next);
assert.deepEqual(outlines(batchLines,300,300,true).map(p=>area(p.points)).sort(),[2400,3600,4000,6000]);
assert.equal(batchLines.flatMap(o=>edges(o)).filter(([a,b])=>a.x===150&&b.x===150).reduce((s,[a,b])=>s+Math.abs(a.y-b.y),0),100);
console.log('Adjacent approved groups share one noded border');
const extra={...update,rows:[{ss:'515'},{ss:'1551',surplus:true}]};
const labeled=blueEdit(opts,'ss',[extra]).next;
assert.equal(labeled.labels.length,1);
assert.equal(labeled.labels[0].text,'1551');
assert(labeled.labels[0].size>0&&labeled.labels[0].x>90);
const revised=blueEdit({...opts,objects:green,refs:segments(green,names,{}),changes:labeled},'ss',[extra]).next;
assert.deepEqual(revised.labels,labeled.labels);
console.log('Provisional SS label created once, preserved on reapproval')
const bothNew={...update,rows:[{ss:'1552',unlabelled:true},{ss:'1553',surplus:true}]};
const withLabels=blueEdit(opts,'ss',[bothNew]).next;
assert.deepEqual(withLabels.labels.map(l=>l.text),['1552','1553']);
const sameLabels=blueEdit({...opts,objects:green,refs:segments(green,names,{}),changes:withLabels},'ss',[bothNew]).next;
assert.deepEqual(sameLabels.labels,withLabels.labels);

import {divideBlue} from '../dist/rakba-blue.js';
import {newStroke} from '../dist/drawn-line.js';
import {labelObject} from '../dist/map-labels.js';
{
 const parent=rect(10,10,180,120);
 const original=newStroke({},parent,true,'ss','#2255bb',.18);
 original.labels=[{key:'label/1',group:'ss',text:'1551',x:135,y:68,size:8,color:'#2255bb',angle:0,align:'center'}];
 function setup(changes){
  const objects=[...drawnObjects(changes),...changes.labels.map(l=>labelObject(l,1))];
  return {objects,refs:segments(objects,names,{}),names,bm:{scale:1,styles:{}},changes,vp:{width:500,height:500}}
 }
 const parts=[rect(10,10,70,120),rect(80,10,110,70),rect(80,80,110,50)].map(points=>({points}));
 const draft=divideBlue(setup(original),'ss',parent,parts);
 assert.equal(draft.initial,1);
 assert.deepEqual(draft.numbers(1),['1552','1551','1553']);
 const applied=JSON.parse(JSON.stringify(draft.finish(1)));
 assert.equal(original.copies.length,1);
 assert.equal(original.labels.length,1);
 assert.equal(applied.labels.length,3);
 assert.equal(applied.copies.filter(o=>o.closed)[0].points.length,7);
 const after=drawnObjects(applied);
 assert.deepEqual(outlines(after,500,500,true).map(p=>p.size).sort(),[8400,7700,5500].sort());
 assert(after.every(o=>o.draw.width===.18&&o.draw.ink==='#2255bb'));
 const again=divideBlue(setup(applied),'ss',parts[0].points,[rect(10,10,35,120),rect(45,10,35,120)].map(points=>({points})));
 assert.equal(again.finish(0).labels.length,4);
 assert.throws(()=>divideBlue(setup(original),'ss',parent,parts.slice(1)),/uncovered/);
 assert.throws(()=>divideBlue(setup(original),'ss',parent,[...parts,parts[1]]),/overlap/);
 assert.throws(()=>divideBlue(setup(original),'rs',parent,parts),/Blue/);
 console.log('Blue Batwara · three shares, label retention, closed junctions, save/reopen and repeat division passed')
}

// Sibling plot-number OCGs must participate in numbering and label retention.
{
 const ring=rect(10,10,180,120);
 const pieces=[rect(10,10,90,120),rect(100,10,90,120)].map(points=>({points}));
 const changes=newStroke({},ring,true,'b','#2255bb',.18);
 const names=new Map([['b','SS Boundaries'],['t','SS Plot Numbers'],['r','RS Labels'],['s','South SS Labels']]);
 const tag=(group,text,x)=>({type:'text',key:'t/'+group+'/'+text,group,text,points:rect(x,40,6,8)});
 const objects=[...drawnObjects(changes),tag('t','1551',133),tag('t','1552',230),tag('r','9000',40),tag('s','3333',43)];
 const setup={objects,refs:segments(objects,names,{}),names,bm:{scale:1,styles:{}},changes,vp:{width:500,height:500}};
 const draft=divideBlue(setup,'b',ring,pieces);
 assert.equal(draft.original,'1551');
 assert.deepEqual(draft.numbers(draft.initial),['1553','1551']);
 assert.deepEqual(draft.finish(1).labels.map(l=>l.text),['1553']);
}
