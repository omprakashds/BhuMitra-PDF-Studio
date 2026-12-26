import assert from 'node:assert/strict';
import {numbers,indexLayer,inspect,buildBatch,planBatch} from '../dist/parcel-align.js';
import {rectangle} from '../dist/print-boundary.js';
import {segments} from '../dist/align.js';
import {identity} from '../dist/drawn-line.js';
import {lockedChange} from '../dist/layers.js';
const vp={width:800,height:500},names=new Map([['r','Red'],['b','Blue']]);
const bm={styles:{r:{lock:true}}};
const box=(x,y,w=100,h=100)=>rectangle({x,y},{x:x+w,y:y+h});
const line=(group,id,pts,closed=true)=>({type:'line',index:0,group,key:'p/'+group+'/'+id,m:identity,points:pts.map((p,at)=>({...p,at})),closed});
const label=(group,text,x,y)=>({type:'text',group,text,points:box(x-1,y-1,2,2)});
const paths=[line('r',1,box(10,10)),line('r',2,box(110,10)),label('r','५७९',60,60),label('r','580',160,60),line('b',1,box(12,12)),line('b',2,box(112,12))];
const labelled=paths.concat(label('b','84',60,55),label('b','85',160,55));
function setup(extra=[],all=labelled){
 const objects=all.concat(extra),refs=segments(objects,names,bm.styles);
 const layer=(g,t)=>indexLayer(objects,refs,names,bm,vp,g,t);
 const red=layer('r','red'),blue=layer('b','blue');
 return {row:id=>inspect(id,red,blue),blue}
}
assert.deepEqual(numbers('५७९,580; 579 580/1\n23a'),['579','580','580/1','23a']);
const {row,blue}=setup(),rows=['579','580'].map(row);
assert.deepEqual(rows.map(r=>r.status),['Ready','Ready']);
const changes={labels:[]},next=buildBatch(rows,blue,changes,vp);
assert.deepEqual(changes,{labels:[]});
assert(!lockedChange(changes,next,bm.styles));
assert(lockedChange(changes,next,{b:{lock:true}}));
assert.deepEqual(next['p/b/1'][0],{x:10,y:10});
assert.deepEqual(next['p/b/2'][0],{x:110,y:10});
assert.equal(row('22').status,'No red label');
assert.equal(setup([label('r','579',332,70)]).row('579').status,'Duplicate red labels');
assert.match(setup([line('b',3,[{x:45,y:12},{x:45,y:112}],false)]).row('579').status,/subdivision/);
assert.match(setup([label('b','8',45,65),label('b','8/1',85,65)]).row('579').status,/subdivision/);
bm.styles.b={lock:true};assert.equal(setup().row('579').status,'Blue layer locked');delete bm.styles.b;
assert.throws(()=>buildBatch([rows[0],{moves:new Map([['12000:12000',{x:30,y:10}]])}],blue,{},vp),/Conflicting/);
const singles=labelled.flatMap(o=>o.type==='line'?o.points.map((a,i)=>line(o.group,o.key+i,[a,o.points[(i+1)%4]],false)):o);
assert.equal(setup([],singles).row('579').status,'Ready');
console.log('Red search, blue subdivisions, shared corners, conflicts and locked layers passed');
assert.throws(()=>buildBatch([rows[0]],blue,{},vp,[rows[1]]),/excluded plot 580/);
const split=setup([line('b',3,[{x:45,y:12},{x:45,y:112}],false)]);
assert.throws(()=>buildBatch([split.row('580')],split.blue,{},vp,[split.row('579')]),/excluded plot 579/);
const many=[];
for(let i=0;i<100;i++){
 const x=(i%10)*40+8,y=Math.floor(i/10)*40+8;
 many.push(line('r',i,box(x,y,40,40)),line('b',i,box(x+1,y+1,40,40)),label('r',String(i+1),x+20,y+20),label('b',String(i+501),x+20,y+15))
}
const batch=setup([],many),ready=Array.from({length:100},(_,i)=>batch.row(String(i+1)));
assert.equal(ready.filter(r=>r.moves).length,100);
assert.equal(Object.keys(buildBatch(ready,batch.blue,{},vp)).length,100);
console.log('100 adjacent parcels aligned in one transaction');
const one=setup([label('b','१२ ⁄ २',40,60)],paths);
assert.equal(one.row('579').status,'Ready');
assert.equal(one.row('579').blueLabels[0].value,'12/2');
assert.equal(one.row('580').status,'No blue plot label');
assert.throws(()=>buildBatch([one.row('580')],one.blue,{},vp),/Check the selected/);
assert.throws(()=>buildBatch([one.row('579')],one.blue,{},vp,[one.row('580')]),/excluded plot/);
const onEdge=setup([label('b','8',110,60)]);
for(const id of ['579','580'])assert.match(onEdge.row(id).status,/on boundary/);
assert.equal(setup([label('b','579',60,60)],paths).row('579').status,'Ready');
assert.match(setup([label('b','8',62,60)]).row('579').status,/multiple blue labels/);
assert.match(setup([label('b','8',11,60)],paths).row('579').status,/do not match/);
console.log('Exactly one blue plot label required per RS boundary');
// Separate label groups and one Tj per digit inside a single text run.
names.set('rt','Red - Default');names.set('bt','Blue - Default');
function digits(group,text,x,y){
 const textRun={};
 return [...text].map((c,i)=>({...label(group,c,x+2*i,y),textRun}))
}
const layered=[paths[0],line('b',5,[...box(12,12).slice(0,1),{x:58,y:13},...box(12,12).slice(1)].reverse()),...digits('rt','1165',55,42),...digits('bt','1400',55,60)];
const actual=setup([],layered),match=actual.row('1165');
assert.equal(match.status,'Ready');
assert.equal(match.blueLabels[0].value,'1400');
assert.equal(buildBatch([match],actual.blue,{},vp)['p/b/5'][3].y,10);
assert.match(setup(digits('bt','82',56,82),layered).row('1165').status,/multiple blue labels/);
assert.match(setup([],layered.filter(o=>o.group!=='bt')).row('1165').status,/No readable blue/);
console.log('Sibling label layers, split digits, differing point counts and reversed paths passed');
// Approximate screen coordinates for RS 46 and blue 86, including the
// adjoining plot below their displaced common edge.
const pt=(x,y)=>({x:x-500,y:y-180});
const target=[pt(703,284),pt(754,303),pt(850,353),pt(779,493),pt(650,432)];
const source=[pt(708,268),pt(865,338),pt(839,409),pt(804,477),pt(658,406)];
const neighbor=[source[4],source[3],pt(753,570),pt(625,493)];
const fixture=[line('r',46,target),line('b',86,source),line('b',87,neighbor),label('r','46',244,190),label('b','86',205,190)];
const sample=setup([],fixture),candidate=sample.row('46');
assert.equal(candidate.status,'Ready');
const result=buildBatch([candidate],sample.blue,{},vp);
assert.deepEqual(result['p/b/87'][0],target.at(-1));
assert.deepEqual(result['p/b/87'][1],target.at(-2));
assert(!result['p/r/46']);
assert.equal(setup([label('b','87',230,227)],fixture).row('46').moves,undefined);
assert.equal(setup([line('b',10,[pt(680,360),pt(815,380)],false)],fixture).row('46').moves,undefined);
console.log('Offset perimeter and shared edge on reconstructed RS 46 passed');
import {area,nodeId,length,projectPoint} from '../dist/pdf-objects.js';
import {write} from '../dist/vector.js';
import lib from '../dist/writer.js';
const doc=await lib.PDFDocument.create(),sheet=doc.addPage([800,500]);
const path=points=>points.map(({x,y},i)=>x+' '+y+(i?' l':' m')).join(' ')+' h S';
sheet.node.set(lib.PDFName.of('Contents'),doc.context.register(doc.context.flateStream('1 0 0 RG '+path(target)+' 0 0 1 RG '+path(source)+' '+path(neighbor))));
const edited=fixture.slice(0,3).map(o=>({...o,group:'base',original:o.points,removed:!!result[o.key]?.removed?.[0],points:o.points.map(p=>result[o.key]?.[p.at]||p)}));
for(const copy of result.copies||[])edited.push({...copy,type:'line',group:'base'});
const page={pageNumber:1,userUnit:1,bm:{scale:1},getViewport:()=>({convertToPdfPoint:(x,y)=>[x,y],convertToViewportPoint:(x,y)=>[x,y]})};
const bytes=await write(await doc.save(),page,'all',result,edited,[]);
const exported=await lib.PDFDocument.load(bytes);
const raw=Buffer.from(lib.decodePDFRawStream(exported.getPage(0).node.Contents()).decode()).toString();
assert(raw.includes(path(target)));
assert.equal(raw.match(/254 123 l/g).length,2);
assert.match(raw,/150 252 m 279 313 l/);
console.log('Verified red bend, matching blue bend and neighbouring common edge in vector PDF');
// Digitized from the two review screenshots, in preview coordinates.
const coords=points=>points.map(([x,y])=>pt(x,y));
const outlines52=[
 coords([[669,279],[700,280],[727,282],[762,286],[786,293],[826,308],[852,326],[842,354],[784,471],[719,460],[707,453],[652,444],[622,437],[640,386],[659,319]]),
 coords([[681,249],[714,250],[754,257],[790,265],[864,294],[875,307],[784,474],[616,421]])
];
const outlines6=[
 coords([[774,257],[800,271],[823,284],[777,372],[749,425],[717,476],[694,456],[678,440],[710,376],[742,320]]),
 coords([[778,252],[785,265],[795,271],[815,269],[830,278],[821,294],[811,311],[803,326],[794,342],[784,361],[748,429],[729,460],[717,476],[696,458],[678,440],[690,410],[716,366],[742,319]])
];
const neighbors=outlines6[1].slice(5,10).map((u,i)=>line('b','branch'+i,[u,{x:u.x+24,y:u.y+12}],false));
for(const [id,num,[r,b],x,y,others] of [['52','89',outlines52,743,353,[]],['6','50',outlines6,734,360,neighbors]]){
 const objects=[line('r',id,r),line('b',num,b),label('r',id,x-500,y-180),label('b',num,x-500,y-180),...others];
 const sheet=setup([],objects),entry=sheet.row(id);
 assert.equal(entry.status,'Ready');
 const patch=buildBatch([entry],sheet.blue,{},vp);
 const moved=patch.copies?.find(c=>c.source==='p/b/'+num)?.points||b.map((q,i)=>patch['p/b/'+num]?.[i]||q);
 assert(Math.abs(area(moved)-area(r))<.001);
 assert(r.every(q=>moved.some((p,i)=>length(q,projectPoint(q,p,moved[(i+1)%moved.length]))<1e-5)));
 for(const o of others){
  const q=o.points[0],v=patch[o.key]?.[0]||q;
  assert(moved.some(p=>nodeId(p)===nodeId(v)))
 }
 assert.equal(setup([label('b','92',x-503,y-180)],objects).row(id).moves,undefined);
 assert(!patch['p/r/'+id]);
 console.log('Verified plot',id,'to blue',num,'including',others.length,'attached lines');
}
const mismatch=setup([], [paths[0],paths[2],line('b',93,box(44,15,110,110)),label('b','93',64,55)]);
assert.equal(mismatch.row('579').moves,undefined);
const extra=outlines6[0].flatMap((p,i,ps)=>{
 const q=ps[(i+1)%ps.length];
 return [p,{x:(p.x+q.x)/2+.35,y:(p.y+q.y)/2-.35}]
});
const narrow=setup([],[line('r',6,extra),line('b',50,outlines6[1]),label('r','6',234,180),label('b','50',234,180),...neighbors]);
const fitted=narrow.row('6');
assert.equal(fitted.status,'Ready');
assert(buildBatch([fitted],narrow.blue,{},vp).copies.length);
// Approximate RS 59 / blue 105, including a short return at the lower right.
const red59=coords([[749,251],[809,276],[873,305],[931,332],[962,343],[955,397],[944,476],[913,463],[901,455],[874,444],[842,422],[793,391],[775,377],[767,376],[714,335]]);
const blue105=coords([[750,251],[809,276],[873,305],[961,340],[954,384],[940,474],[911,462],[873,438],[833,415],[793,388],[755,359],[714,333]]);
const spur=pt(944,476),tip=pt(953,481);
const attached=line('b',106,[blue105[3],pt(1000,370),tip,spur,blue105[5],blue105[4]]);
const base59=[line('r',59,red59),label('r','59',347,160),line('b',105,blue105),label('b','105',354,168)];
const build59=(a)=>setup(a,base59);
for(const data59 of [build59([]),build59([attached])]){
 const test59=data59.row('59');
 assert.equal(test59.status,'Ready');
 const patch=buildBatch([test59],data59.blue,{},vp);
 assert(!patch['p/r/59']);
 assert.equal(nodeId(test59.moves.get(nodeId(blue105[5]))),nodeId(spur));
 if(data59.blue.lines.length>1){
  assert.equal(test59.adjusted.length,1);
  const side=patch.copies?.find(c=>c.source===attached.key)?.points||attached.points.map((p,i)=>patch[attached.key]?.[i]||p);
  assert(side.some(p=>nodeId(p)===nodeId(tip)));
  assert(side.some(p=>nodeId(p)===nodeId(spur)));
  assert(side.some(p=>nodeId(p)===nodeId(test59.adjusted[0].to)));
  assert(side.every((v,i)=>length(v,side[(i+1)%side.length])>.002));
 }
}
const fork=line('b',107,[spur,pt(950,493)],false);
assert(!build59([attached,fork]).row('59').moves);
assert(!build59([attached,label('b','106',330,156)]).row('59').moves);
console.log('59/105 passes, far endpoint preserved, branching and subdivision guards passed');
// Different source split positions, identical intended bend, opposite traversal.
const bend={x:114,y:60};
const pair=rows.map((r,i)=>{
 const red=r.red.slice(),u=r.blue.find(p=>p.x===112&&p.y===12),v=r.blue.find(p=>p.x===112&&p.y===112);
 const j=red.findIndex((p,k)=>p.x===110&&red[(k+1)%4].x===110);
 red.splice(j+1,0,bend);
 const splitAt={x:112,y:60+i*3},moves=new Map(r.moves);
 moves.set(nodeId(splitAt),bend);
 return {...r,id:String(115+i),red,moves,inserts:[{u,v,ps:[splitAt]}]}
});
const solved=planBatch(pair,pair,blue,{},vp);
assert.equal(solved.ready.length,2,[...solved.issues.values()].join());
assert.equal(solved.next.copies.length,2);
for(const copy of solved.next.copies)assert.equal(copy.points.filter(p=>nodeId(p)===nodeId(bend)).length,1);
assert.equal(pair[1].inserts[0].ps[0].y,63);
const adjacent=[one.row('579'),one.row('580')];
assert.deepEqual(planBatch(adjacent,adjacent.slice(0,1),one.blue,{},vp).blocked,['580']);
const consent=planBatch(adjacent,adjacent.slice(0,1),one.blue,{},vp,()=>true,true);
assert.equal(consent.ready.length,1);
assert.deepEqual(consent.neighbours,['580']);
assert.equal(planBatch(rows,[rows[0]],blue,{},vp,()=>true,true).ready.length,0);
const isolated=setup([line('r',3,box(410,10)),line('b',3,box(412,12)),label('r','721',460,60),label('b','901',460,60)]);
const third=isolated.row('721'),bad={...pair[1],red:box(300,210),moves:new Map(pair[1].moves)};
bad.moves.set(nodeId({x:112,y:12}),{x:300,y:210});
const mixed=[pair[0],bad,third],partial=planBatch(mixed,mixed,isolated.blue,{},vp);
assert.deepEqual(partial.ready.map(r=>r.id),['721']);
assert.deepEqual(Object.keys(partial.next),['p/b/3']);
assert.match(partial.issues.get(bad),/115, 116/);
const combined=[...rows,third],locked=planBatch(combined,combined,isolated.blue,{},vp,draft=>!draft['p/b/3']);
assert.equal(locked.ready.length,2);
assert.equal(locked.issues.size,1);
assert.equal(planBatch(ready,ready,batch.blue,{},vp).ready.length,100);
console.log('Shared bend reconciliation, neighbour consent, unchecked protection, conflict and lock isolation passed');
import {freeMatch} from '../dist/free-boundary.js';
{
// Plot 6 has an endpoint touching the middle of the neighbour's longer line.
const V=(x,y)=>({x,y}),T=V(112,62),originalBlue=box(12,12);
const touching=[line('r',6,box(10,10)),label('r','6',60,60),line('b',50,originalBlue),label('b','50',60,60),line('b','spur',[T,V(154,62)],false)];
const joint=setup([],touching),six=joint.row('6');
assert.equal(six.status,'Ready');
assert.equal(six.blue.length,5);
const patched=buildBatch([six],joint.blue,{},vp);
const replacement=patched.copies.find(c=>c.source==='p/b/50');
assert(replacement.points.some(p=>nodeId(p)===nodeId(patched['p/b/spur'][0])));
assert.equal(touching[2].points.length,4);
const handles=six.blue.map((p,i)=>({from:p,to:p,corner:i}));
const at=handles.findIndex(h=>nodeId(h.from)===nodeId(T));
handles[at].to=V(126,58);
const manual=freeMatch(six,handles,joint.blue);
const edited=buildBatch([manual],joint.blue,{},vp);
assert.deepEqual(edited['p/b/spur'][0],V(126,58));
assert(edited.copies[0].points.some(p=>p.x===126&&p.y===58));
const bendHandles=rows[0].blue.map((p,i)=>({from:p,to:p,corner:i}));
bendHandles.splice(1,0,{from:V(62,12),to:V(62,8),side:0});
const bent=freeMatch(rows[0],bendHandles,blue);
assert(buildBatch([bent],blue,{},vp).copies[0].points.some(p=>p.x===62&&p.y===8));
assert.equal(planBatch([bent],[bent],blue,{},vp,()=>false).ready.length,0);
const nearRoad=setup([],touching.slice(0,4).concat(line('b','near',[V(112.1,62),V(154,62)],false)));
assert.equal(nearRoad.row('6').blue.length,4);
console.log('Unsplit junction, shared manual corner, midpoint, lock and separate nearby road passed');
}
{
 const [red,outline]=outlines6,[u,v]=outline;
 const j={x:(u.x+v.x)/2,y:(u.y+v.y)/2};
 const segmented=[u,j,...outline.slice(1)];
 const map=setup([],[line('r',6,red),line('b',50,segmented),label('r','6',234,180),label('b','50',234,180),...neighbors,line('b','long',[u,v],false)]);
 const r=map.row('6');
 assert.equal(r.status,'Ready');
 const delta=buildBatch([r],map.blue,{},vp);
 const linked=delta.copies.find(c=>c.source==='p/b/long');
 assert(linked&&linked.points.some(p=>nodeId(p)===nodeId(r.moves.get(nodeId(j)))));
 console.log('RS 6 and SS 50 with an unsplit overlapping stroke passed')
}
import {review as guided} from '../dist/reconcile.js';
{
 const pt=(x,y)=>({x,y});
 const source=box(20,20),red=box(20,20,108,100);
 const shapes=[line('r',411,red),line('b',755,source),label('r','411',60,70),label('b','755',65,60)];
 const test=(paths,base=shapes)=>{
  const sheet=setup(paths,base),r=sheet.row('411');
  assert.equal(r.status,'Ready');
  r.chosen=true;
  return {sheet,r,p:guided([r],sheet.blue,{},vp,()=>true,'guided')}
 };
 // A nearby stroke ends just outside SS 755, inside the expanded RS.
 const loose=line('b',756,[pt(121,60),pt(180,60)],false);
 const {p,r,sheet}=test([loose]);
 assert.equal(p.ready.length,1,[...p.issues.values()].join());
 assert.equal(p.ready[0].connections.length,1);
 assert.deepEqual(p.next['p/b/756'][0],pt(128,60));
 assert.equal(p.next['p/b/756'][1],undefined);
 assert(p.next.copies[0].points.some(v=>nodeId(v)===nodeId(pt(128,60))));
 assert.equal(area(p.project(r.blue)),area(red));
 assert.equal(loose.points[0].x,121);
 assert.equal(guided([r],sheet.blue,{},vp,()=>false,'guided').ready.length,0);
 const road=line('b',757,[pt(124,10),pt(124,150)],false);
 assert.equal(test([road]).p.ready.length,0);
 // A real T junction on a straight side keeps its original direction.
 const diagonal=line('b',758,[pt(120,60),pt(180,90)],false);
 const out=test([diagonal]).p;
 assert.equal(out.ready.length,1);
 assert.deepEqual(out.next['p/b/758'][0],pt(128,64));
 assert.equal(out.next['p/b/758'][1],undefined);
 const short=line('b',759,[pt(120,60),pt(123,60),pt(170,65)],false);
 const over=test([short]).p;
 assert.equal(over.ready.length,1,[...over.issues.values()].join());
 assert(over.next['p/b/759'][1].x>128);
 assert.equal(over.next['p/b/759'][2],undefined);
 // Closed neighbouring polygon expands exactly as the chosen one shrinks.
 const a={...rows[0],chosen:true},b={...rows[1]};
 const together=guided([a,b],blue,{},vp,()=>true,'guided');
 assert.equal(together.ready.length,1);
 assert.deepEqual(together.neighbours,['580']);
 assert.deepEqual(together.next['p/b/2'][0],pt(110,10));
 assert.equal(together.next['p/b/2'][1],undefined);
 b.keep='Keep SS';
 assert.equal(guided([a,b],blue,{},vp,()=>true,'guided').ready.length,0);
 console.log('RS 411 / SS 755 expansion, outgoing trim, short bend, through road, adjacent polygon and protections passed');
}
{
 const parcels=[];
 for(let i=0;i<5;i++){
  const x=40+40*i;
  parcels.push(line('b',751+i,box(x,40,40,40)),label('b',String(751+i),x+20,60),
    line('r',407+i,box(x,39,i===4?44:40,40)),label('r',String(407+i),x+20,65))
 }
 const road=line('b','through',[{x:242,y:30},{x:242,y:90}],false);
 const sheet=setup([road],parcels),items=Array.from({length:5},(_,i)=>({...sheet.row(String(407+i)),chosen:true}));
 assert(items.every(r=>r.moves));
 const result=guided(items,sheet.blue,{},vp,()=>true,'guided');
 assert.deepEqual([...result.accepted].map(p=>p.id),['407','408','409','410']);
 assert.match(result.issues.get(items[4]),/cross/);
 assert.equal(result.adjacent[0].id,"755");
 assert.equal(result.next[road.key],undefined);
 assert.equal(result.next['p/b/755'][0].y,39);
 assert.equal(result.next['p/b/755'][1],undefined);
 assert(result.neighbours.includes('411'));
 console.log('Five adjoining targets with one independent through road retained four valid corrections');
}
