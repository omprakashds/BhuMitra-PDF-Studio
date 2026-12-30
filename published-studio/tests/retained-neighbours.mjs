import assert from 'node:assert/strict';
import {mergeRS,mergeRing,applyPlan,plan,source,retain,restore} from '../dist/plot-studio.js';
import {segments} from '../dist/align.js';
import {indexLayer} from '../dist/parcel-align.js';
import {newStroke,drawnObjects} from '../dist/drawn-line.js';
import {labelObject} from '../dist/map-labels.js';
import {area,edges,validLoop} from '../dist/pdf-objects.js';
import {audit} from '../dist/gis.js';
const point=(x,y)=>({x,y}),rect=(x,y,w,h)=>[point(x,y),point(x+w,y),point(x+w,y+h),point(x,y+h)];
const vp={width:600,height:600},names=new Map([['ss','Blue SS'],['rs','Red RS']]);
function open(changes){
 const objects=[...drawnObjects(changes),...changes.labels.map(l=>labelObject(l,1))];
 const refs=segments(objects,names,{}),bm={scale:1,changes,styles:{}};
 const blue=indexLayer(objects,refs,names,bm,vp,'ss','blue',new Set());
 return {blue,opts:{objects,refs,names,bm,vp,trace:true,changes,factor:.01}}
}
function make(paths,ids){
 let c={labels:ids.map(([text,x,y])=>({key:'label/'+text,group:'ss',text,x,y,angle:0,size:2,align:'center',color:'#2255bb'}))};
 for(const ps of paths)c=newStroke(c,ps,ps.length>2,'ss','#2255bb',.18);
 return open(c)
}
const test=(m,ring,rows=[])=>plan({...m.opts,excel:rows.length?{}:null},m.blue,ring,rows,{kind:'RS',id:'2',group:'rs',points:ring});
const all=rect(10,10,200,100),first=rect(10,10,100,100);
const grid=[first,rect(110,10,100,50),rect(110,60,100,50)];
const labels=[['5',60,60],['6',170,35],['7',170,85]];
const map=make(grid,labels),before=JSON.stringify(map.opts.changes);
const bent=[point(10,10),point(120,10),point(140,60),point(120,110),point(10,110)];
const p=test(map,bent,[{rs:'2',row:3,ss:'5',target:120},{rs:'3',row:4,ss:'6',target:50}]);
assert.deepEqual(p.errors,[]);
assert.equal(p.neighbours.length,2);
assert(p.neighbours.every(n=>validLoop(n.points)&&n.before===5000&&n.after===4000));
assert.equal(p.adjacentRows.find(r=>r.ss==='6').role,'Neighbour');
assert(!p.links.some(r=>r.ss==='6'));
assert.equal(JSON.stringify(map.opts.changes),before);
const saved=applyPlan(map.opts,p),reopened=open(JSON.parse(JSON.stringify(saved)));
assert.deepEqual(saved.land.green[0].points,bent);
assert.deepEqual(['5','6','7'].map(n=>source(reopened.blue,n,'SS').area),[12000,4000,4000]);
assert.equal(reopened.blue.cells.length,3);
const check=audit(reopened.blue.cells.map(c=>c.points),all,true);
assert.equal(check.gap+check.overlap+check.beyond,0);
assert.equal(drawnObjects(saved).flatMap(o=>edges(o)).filter(([a,b])=>a.y===60&&b.y===60).length,1);
assert.deepEqual(restore(saved,map.opts.changes),JSON.parse(before));
assert.equal(JSON.stringify(map.opts.changes),before);
const held=open(retain(map.opts.changes,[source(map.blue,'6','SS')]));
assert.throws(()=>applyPlan(held.opts,test(held,bent)),/retained/);
const shifted=test(map,rect(10,10,170,100));
assert.deepEqual(shifted.errors,[]);
assert.deepEqual(shifted.moves,[]);
const moved=open(applyPlan(map.opts,shifted));
assert.deepEqual(['5','6','7'].map(n=>source(moved.blue,n,'SS').area),[17000,1500,1500]);
const smaller=test(map,rect(10,10,80,100),[{rs:'3',ss:'955',row:4,target:20}]);
assert.deepEqual(smaller.errors,[]);
assert.equal(smaller.neighbours.find(n=>n.created).id,'8');
assert.equal(source(open(applyPlan(map.opts,smaller)).blue,'8','SS').area,2000);
const divided=test(map,rect(40,10,40,100));
assert(divided.errors.some(m=>m.includes('split')));
assert.throws(()=>applyPlan(map.opts,divided));
const hole=test(map,rect(45,45,30,30));
assert(hole.errors.length);
const loose=make([all,[point(110,10),point(110,110)],[point(120.2,60),point(210,60)]],labels);
const joined=test(loose,rect(10,10,110,100));
assert.deepEqual(joined.errors,[]);
assert.equal(joined.staged.joins,1);
const fixed=open(applyPlan(loose.opts,joined));
assert.equal(source(fixed.blue,'6','SS').area,4500);
assert.equal(source(fixed.blue,'7','SS').area,4500);
console.log('Retained RS · bent shared sides, reopened SS, coverage, label relocation, missing IDs, locks, loose endpoints, split and hole review passed');
import {neighbourRing} from '../dist/neighbours.js';
const lower=reopened.blue.lines.find(o=>!o.closed&&o.points.some(p=>p.x===210&&p.y===110));
assert.equal(area(neighbourRing(saved,reopened.blue.lines,lower,point(209.9,90))),4000);
const dangling=make([first,[point(50,60),point(152,60)]],[labels[0]]);
const stopped=test(dangling,first);
assert(stopped.errors.some(m=>m.includes('loose end')));
assert.throws(()=>applyPlan(dangling.opts,stopped));
const locked=make(grid,labels);
locked.opts.bm.styles.ss={lock:true};
assert.throws(()=>applyPlan(locked.opts,test(locked,bent)),/Unlock/);
console.log('Reopened neighbour selection, dangling stubs and layer lock passed');
// Run the Excel retention dialog with real vector objects and simulated controls.
import {studio} from '../dist/plot-studio-ui.js';
class Element {
 constructor(){this.style={};this.children=[];this.byId=new Map();this.textContent=''}
 append(...children){this.children.push(...children)}
 replaceChildren(){this.children=[]}
 get lastChild(){return this.children.at(-1)}
 get content(){return [this.textContent,...this.children.map(n=>n?.content??n)].join(' ')}
 querySelector(k){if(!this.byId.has(k))this.byId.set(k,new Element());return this.byId.get(k)}
 setAttribute(){}
 get parentElement(){return this}
 closest(){return this}
 replaceWith(){}
 querySelectorAll(){return []}
 add(option){(this.options??=[]).push(option);this.value??=option.value}
 click(){if(!this.disabled)return this.onclick?.()}
 showModal(){this.open=true}
 close(){this.open=false;this.onclose?.()}
 remove(){}
}
globalThis.document={body:new Element(),createElement:()=>new Element(),createElementNS:()=>new Element()};
globalThis.Option=class{constructor(text,value){this.value=value}};
const red=newStroke(map.opts.changes,bent,true,'rs','#cc2222',.18);
red.labels=[...red.labels,{...red.labels[0],group:'rs',key:'label/rs2',text:'2',color:'#cc2222'}];
const context=open(red).opts,excel={rows:[{row:3,rs:'2',ss:'5',target:120},{row:4,rs:'3',ss:'6',target:50}]};
let committed;
const openDialog=async()=>{
 await studio({...context,kind:'RS',action:'copyRS',ids:'2',excel,redGroup:'rs',blueGroup:'ss',scale:1,apply:async next=>{committed=next}});
 return document.body.lastChild
};
const dialog=await openDialog();
assert.equal(dialog.querySelector('output').textContent,'');
assert.match(dialog.querySelector('#review').content,/2 closed SS neighbours/);
assert.match(dialog.querySelector('#review').content,/Neighbour areas/);
assert.equal(committed,undefined);
dialog.querySelector('#cancel').click();
assert.equal(committed,undefined);
const second=await openDialog();
await second.querySelector('#apply').click();
assert.equal(committed.land.held[0].id,'2');
assert.equal(committed.land.green.at(-1).neighbours.length,2);
assert.deepEqual(committed.copies.filter(o=>o.draw?.group==='rs'),red.copies.filter(o=>o.draw?.group==='rs'));
assert.equal(excel.rows[1].ss,'6');
console.log('Excel retention preview, cancellation, confirmation and immutable Red passed');

// The midpoint of a long PDF line can be several parcels away from the cut.
const tiles=[],numbers=[],strokes=[];
for(let y=10;y<500;y+=100)for(let x=10;x<500;x+=100){
 tiles.push(rect(x,y,100,100));numbers.push([String(numbers.length+1),x+50,y+50])
}
for(let i=10;i<=510;i+=100)strokes.push([point(10,i),point(510,i)],[point(i,10),point(i,510)]);
for(const paths of [tiles,strokes]){
 const sheet=make(paths,numbers),original=JSON.stringify(sheet.opts.changes);
 for(const ring of [rect(205,205,110,110),rect(215,215,90,90),rect(215,215,100,100),
  [point(212.432,204.125),point(319.21,213.321),point(309,317),point(204,308)]]){
  const planRS=test(sheet,ring);
  assert.deepEqual(planRS.errors,[]);
  assert.equal(JSON.stringify(sheet.opts.changes),original);
  const saved=applyPlan(sheet.opts,planRS);
  const again=open(JSON.parse(JSON.stringify(saved))).blue;
  assert.equal(again.cells.length,25);
  for(const [n] of numbers)assert(source(again,n,'SS').area>0);
  const parcel=source(again,'13','SS');
  assert(Math.abs(parcel.area-area(ring))<1e-5);
  assert(audit([parcel.points],ring,true,true).gap<1e-5);
  const coverage=audit(again.cells.map(c=>c.points),rect(10,10,500,500),true,true);
  assert(coverage.gap+coverage.excess+coverage.beyond<1e-5)
 }
 const protectedSheet=open(retain(sheet.opts.changes,[source(sheet.blue,'8','SS')]));
 assert(test(protectedSheet,rect(215,215,90,90)).errors.length)
}
console.log('Long shared strokes, inset and rotated RS, immutable neighbours and reopened coverage passed');
const operator={...map,opts:{...map.opts,operator:true}};
const strip=rect(40,10,40,100),cut=test(operator,strip);
assert.deepEqual(cut.errors,[]);
assert(cut.warnings.length);
assert.throws(()=>applyPlan(operator.opts,cut));
const result=applyPlan(operator.opts,cut,true),rebuilt=open(result);
assert.deepEqual(['5','8','9'].map(n=>source(rebuilt.blue,n,'SS').area),[4000,3000,3000]);
assert.deepEqual(restore(result,map.opts.changes),map.opts.changes);
const fresh=test(operator,rect(10,10,20,100));
assert.equal(fresh.id,'8');
assert.equal(source(open(applyPlan(operator.opts,fresh,true)).blue,'8','SS').area,2000);
for(const m of [held,locked]){
 const opts={...m.opts,operator:true};
 assert.throws(()=>applyPlan(opts,test({...m,opts},bent),true),/retained|Unlock/);
}
for(const x of [110.2,105]){
 const warnings=[];
 const union=mergeRing([{points:first},{points:rect(x,10,100,100)}],operator.opts,warnings);
 assert(warnings.length);
 assert(Math.abs(area(union)-(x+90)*100)<1e-6);
}
const redCut=newStroke(map.opts.changes,strip,true,'rs','#cc2222',.18);
redCut.labels=red.labels;
let applied;
await studio({...open(redCut).opts,kind:'RS',action:'copyRS',ids:'2',excel,redGroup:'rs',blueGroup:'ss',scale:1,apply:async next=>{applied=next}});
const preview=document.body.lastChild;
assert.equal(preview.querySelector('#apply').textContent,'Apply with warnings');
assert.equal(applied,undefined);
await preview.querySelector('#apply').click();
assert.equal(applied.land.held[0].id,'2');
assert.equal(source(open(applied).blue,'9','SS').area,3000);
const parents=[first,grid[1]].map((points,i)=>({points,kind:'RS',id:String(i+1),group:'rs'}));
const partialRows=[{rs:'1',ss:'5',target:20,row:3}];
const incomplete=mergeRS({...operator.opts,excel:{}},map.blue,parents,partialRows);
assert.deepEqual(incomplete.errors,[]);
assert(incomplete.warnings.some(w=>w.includes('Excel row')));
assert.throws(()=>applyPlan(operator.opts,incomplete),/Confirm/);
const combined=open(applyPlan(operator.opts,incomplete,true));
assert.equal(source(combined.blue,'5','SS').area,15000);
assert.equal(partialRows[0].target,20);
assert.equal(JSON.stringify(map.opts.changes),before);
// Each end of the shortened divider must be a real editable node,
// including the far end on a single long, originally unsplit stroke.
const network=make([
 [point(10,10),point(210,10)],[point(210,10),point(210,110)],
 [point(210,110),point(10,110)],[point(10,110),point(10,10)],
 [point(110,10),point(110,110)],[point(110,60),point(210,60)]
],labels);
const netOpts={...network.opts,operator:true},outline=rect(10,10,110,100);
const originalNet=JSON.stringify(network.opts.changes);
for(const proposal of [
 test({...network,opts:netOpts},outline),
 mergeRS(netOpts,network.blue,[10,65].map((x,i)=>({id:String(i+1),kind:'RS',group:'rs',points:rect(x,10,55,100)})))
]){
 assert.deepEqual(proposal.errors,[]);
 assert.equal(proposal.staged.junctions.filter(p=>p.x===120&&p.y===60).length,1);
 const next=applyPlan(netOpts,proposal,true),again=open(JSON.parse(JSON.stringify(next)));
 const lines=again.blue.lines;
 for(const x of [120,210]){
  const hits=lines.filter(o=>o.points.some(p=>p.x===x&&p.y===60));
  assert.equal(hits.length,2);
  assert.equal(hits.flatMap(o=>edges(o)).filter(pair=>pair.some(p=>p.x===x&&p.y===60)).length,3)
 }
 const closed=lines.find(o=>o.closed&&o.points.some(p=>p.x===120&&p.y===60));
 assert.equal(area(neighbourRing(next,lines,closed,point(120.1,40))),4500);
 assert.equal(neighbourRing(next,lines,closed,point(119.9,40)),null);
 assert.deepEqual(['5','6','7'].map(n=>source(again.blue,n,'SS').area),[11000,4500,4500]);
 assert.equal(JSON.stringify(network.opts.changes),originalNet);
 assert.deepEqual(restore(next,netOpts.changes),netOpts.changes);
}
console.log('Retention and merge persist both T junctions, closed neighbours, side selection and undo');
// A rounding gap may be invisible to face extraction but still miss a vertex.
const tiny=make([all,[point(110,10),point(110,110)],[point(120.0000005,60),point(210,60)]],labels);
const repaired=test(tiny,outline);
assert.deepEqual(repaired.errors,[]);
const snapped=open(applyPlan(tiny.opts,repaired));
assert.equal(snapped.blue.lines.filter(o=>o.points.some(p=>p.x===120&&p.y===60)).length,2);

// Retaining or merging can leave the *other* end of an external divider
// 0.3 units short. This must be a persisted T, not a preview-only closure.
const remote=make([all,[point(110,10),point(110,110)],[point(110,60),point(209.7,60)]],labels);
const review={...remote,opts:{...remote.opts,operator:true}};
for(const plan of [test(review,outline),mergeRS(review.opts,review.blue,[10,65].map((x,i)=>({id:String(i+1),kind:'RS',group:'rs',points:rect(x,10,55,100)})))]){
 assert.deepEqual(plan.errors,[]);
 assert.equal(plan.staged.connections.length,1,JSON.stringify(plan.warnings));
 assert.equal(plan.neighbours.filter(n=>n.repaired).length,2);
 const corrected=applyPlan(review.opts,plan,true);
 const after=open(JSON.parse(JSON.stringify(corrected))).blue;
 assert.equal(after.lines.filter(o=>o.points.some(p=>p.x===210&&p.y===60)).length,2);
 assert.deepEqual(['5','6','7'].map(n=>source(after,n,'SS').area),[11000,4500,4500]);
 assert.deepEqual(restore(corrected,review.opts.changes),review.opts.changes)
}
import {detachedTips} from '../dist/neighbours.js';
const through=make([all,[point(110,10),point(110,110)],[point(110,60),point(210,60)]],labels);
assert.deepEqual(detachedTips(through.opts.refs,remote.opts.refs),[{x:209.7,y:60,group:'ss'}]);
const lost=make([all,[point(110,60),point(210,60)]],labels);
assert.deepEqual(detachedTips(through.opts.refs,lost.opts.refs),[{x:110,y:60,group:'ss'}]);
assert.deepEqual(detachedTips(lost.opts.refs,through.opts.refs),[]);
const gapReview=(ps,ids=labels)=>{
 const m=make(ps,ids);m.opts.operator=true;return test(m,outline)
};
const divider=[point(110,10),point(110,110)];
const tooFar=gapReview([all,divider,[point(110,60),point(208,60)]]);
assert.equal(tooFar.staged.connections.length,0);
assert(tooFar.staged.openEnds.length&&tooFar.warnings.length);
const straight=gapReview([all,divider,[point(110,60),point(165,60)],[point(165.3,60),point(210,60)]]);
assert.equal(straight.staged.connections.length,1);
assert.equal(straight.neighbours.length,2);
const uncertain=gapReview([all,divider,[point(110,60),point(209.7,60)]],labels.slice(0,2));
assert.equal(uncertain.staged.connections.length,0);
const separated=gapReview([all,divider,[point(110,60),point(209.7,60)],
 [point(300,300),point(350,300)],[point(350.3,300),point(450,300)]]);
assert.equal(separated.staged.connections.length,1);
assert(separated.staged.connections[0].every(p=>p.x<=210));
console.log('Local short gaps, remote T, incomplete labels, unrelated strokes and detachments passed');
const shiftedTip=open({...through.opts.changes,[through.opts.changes.copies.at(-1).key]:{1:point(209.8,64)}});
assert.deepEqual(detachedTips(through.opts.refs,shiftedTip.opts.refs),[{x:209.8,y:64,group:'ss'}]);
const protectedEdge={kind:'SS',id:'20',group:'ss',points:rect(210,10,80,100),label:point(240,60)};
const guarded=open(retain(remote.opts.changes,[protectedEdge]));
guarded.opts.operator=true;
assert.equal(test(guarded,outline).staged.connections.length,0);

// Retaining a single RS from the reminder or Excel must never apply a Blue overlay.
import {retentionList} from '../dist/plot-studio.js';
const batch=retentionList([['Survey','Plot Number'],['rs','2, 3, 2'],['SS','2.0'],['SS','१२/३'],['KP','4']]);
assert.deepEqual(batch.entries.map(p=>p.kind+p.id),['RS2','RS3','SS2','SS12/3']);
assert.equal(batch.issues.length,1);
assert.throws(()=>retentionList([['RS','SS'],['1','3']]),/template/);
let kept;
const keepOpts={...context,kind:'RS',action:'hold',ids:'2',excel,redGroup:'rs',blueGroup:'ss',scale:1,apply:async next=>{kept=next}};
await studio(keepOpts);
const single=document.body.lastChild;
assert.equal(kept,undefined);
assert.equal(single.querySelector("#autoBlue").checked,true);
assert.match(single.querySelector("#review").content,/1 \/ 1 RS outlines/);
await single.querySelector("#apply").click();
assert.equal(kept.land.green.at(-1).retainedRS.id,"2");
assert.notDeepEqual(kept.copies,context.changes.copies);
await studio(keepOpts);
const only=document.body.lastChild;
only.querySelector("#autoBlue").checked=false;
only.querySelector("#autoBlue").onchange();
await only.querySelector('#apply').click();
assert.deepEqual(kept.labels,context.changes.labels);
assert.deepEqual(kept.copies,context.changes.copies);
assert.equal(kept.land.held[0].kind,'RS');
assert.equal(kept.land.held[0].id,'2');
assert.equal(kept.land.green[0].linked,true);
// One confirmation for two RS outlines. The second trim sees the first draft.
let pair=newStroke(map.opts.changes,first,true,'rs','#cc2222',.18);
pair=newStroke(pair,rect(110,10,100,100),true,'rs','#cc2222',.18);
pair.labels=[...pair.labels,...['2','3'].map((text,i)=>({...pair.labels[0],group:'rs',key:'label/rs'+text,text,x:60+i*100,y:50,color:'#cc2222'}))];
let batchResult;
await studio({...keepOpts,...open(pair).opts,ids:'2,3',apply:async value=>{batchResult=value}});
const multi=document.body.lastChild;
await new Promise(resolve=>setTimeout(resolve,30));
assert.match(multi.querySelector('#review').content,/2 \/ 2 RS outlines/);
assert.equal(batchResult,undefined);
await multi.querySelector('#apply').click();
assert.deepEqual(batchResult.land.green.filter(g=>g.retainedRS).map(g=>g.retainedRS.id),['2','3']);
assert.equal(pair.land,undefined);

import {workedPlan,retainWorked,touchesHeld} from '../dist/plot-studio.js';
{
 const convert=(m,plot)=>{
  const opts={...m.opts,operator:true},p=workedPlan(opts,m.blue,plot);
  const draft=applyPlan(opts,p,true);
  const next=retainWorked(draft,p,plot,open(draft).blue);
  return open(JSON.parse(JSON.stringify(next)))
 };
 const plot={id:'draw1',name:'Drawn',points:bent,landClass:'government'};
 const converted=convert(map,plot);
 const c=converted.opts.changes,h=c.land.held[0];
 assert.equal(h.id,'5');assert.equal(h.landClass,plot.landClass);
 assert.deepEqual(h.points,bent);
 assert.equal(c.land.green.length,1);
 assert.equal(c.land.green[0].workedId,plot.id);
 assert.deepEqual(converted.blue.cells.map(f=>f.size).sort(),reopened.blue.cells.map(f=>f.size).sort());
 assert.equal(JSON.stringify(map.opts.changes),before);
 assert.throws(()=>convert(converted,plot),/Already retained/);
 assert.throws(()=>convert(map,{...plot,locked:true}));
 assert.throws(()=>convert(map,{...plot,points:rect(-1,10,100,90)}));
 assert.throws(()=>convert(converted,{...plot,id:'overlap'}),/retained/i);
 const parent=make([all],[['5',50,60]]);
 const one=convert(parent,{...plot,points:first});
 const two=convert(one,{id:'draw2',name:'Imported',onSheet:'transfer',points:rect(110,10,100,100)});
 assert.deepEqual(two.opts.changes.land.held.map(h=>h.id),['5','6']);
 assert.equal(two.opts.changes.land.held[1].sourceSheet,'transfer');
 assert.deepEqual(two.blue.cells.map(c=>c.size),[10000,10000]);
 assert.equal(retain(c,[h],true).land.held.length,0);
 assert.equal(touchesHeld(c,{...c,labels:c.labels.filter(l=>l.text!=='5')},converted.opts.objects),true);
 console.log('Worked to Blue: exact retained outline, neighbours, imported siblings, numbering and release passed')
}
{
 let received;
 const worked=[{id:'a',name:'Hand drawn',points:first},{id:'b',name:'Imported',points:rect(110,10,100,100)}];
 const original=JSON.stringify(context.changes);
 const launch=async items=>{
  await studio({...context,worked:items,blueGroup:'ss',scale:1,apply:async value=>{received=value}});
  await new Promise(resolve=>setTimeout(resolve,30));
  return document.body.lastChild
 };
 const proposal=await launch(worked);
 assert.equal(proposal.querySelector('output').textContent,'');
 assert.match(proposal.querySelector('#review').content,/Hand drawn → SS 5/);
 assert.match(proposal.querySelector('#review').content,/Imported → SS 6/);
 proposal.querySelector('#cancel').click();
 assert.equal(received,undefined);
 const invalid=await launch([worked[0],worked[0]]);
 assert.equal(invalid.querySelector('#apply').disabled,true);
 invalid.querySelector('#cancel').click();
 const confirmed=await launch(worked);
 await confirmed.querySelector('#apply').click();
 assert.deepEqual(received.land.held.map(h=>h.workedId),['a','b']);
 assert.deepEqual(received.copies.filter(c=>c.draw?.group==='rs'),context.changes.copies.filter(c=>c.draw?.group==='rs'));
 assert.equal(JSON.stringify(context.changes),original);
 console.log('Worked preview, cancel, failed batch and one confirmed Blue conversion passed')
}

// A retained plot locks its land and number, not all adjoining PDF paths.
{
 const h=source(map.blue,'5','SS');
 const c=retain(map.opts.changes,[h]),snapshot=JSON.stringify(c);
 const objects=map.opts.objects;
 const blocked=next=>touchesHeld(c,next,objects);
 const add=(points,closed=false)=>newStroke(c,points,closed,'ss','#2255bb',.18);
 const junction=point(110,35);
 const divided=add([junction,point(210,35)]);
 assert(!blocked(divided));
 const reopened=open(divided);
 assert.deepEqual(reopened.blue.cells.map(f=>f.size).sort((a,b)=>a-b),[2500,2500,5000,10000]);
 assert.deepEqual(divided.land.held[0],h);
 assert(!blocked(add([point(110,10),point(120,0)])));
 assert(!blocked(add(rect(110,10,30,30),true)));
 assert(blocked(add([point(50,0),point(50,120)])));
 assert(blocked(add([junction,point(90,35)])));
 assert(blocked(add([point(10,10),point(110,110)])));
 const [heldCopy,adjacent]=c.copies;
 assert(!blocked({...c,[adjacent.key]:{1:point(218,10)}}));
 assert(blocked({...c,[adjacent.key]:{0:point(115,10)}}));
 assert(blocked({...c,[heldCopy.key]:{1:point(120,10)}}));
 assert(blocked({...c,copies:c.copies.slice(1)}));
 assert(blocked({...c,labels:c.labels.filter(l=>l.text!=='5')}));
 assert.equal(JSON.stringify(c),snapshot);
 console.log('Retained SS: neighbour edits, touching corners, T joins and reopening pass. Interior cuts, moves and renumbering blocked.')
}
