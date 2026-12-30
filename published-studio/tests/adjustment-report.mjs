import assert from 'node:assert/strict';
import {adjustmentRows,adjustmentSheets,originalObjects} from '../dist/adjustment-report.js';
import {renderer} from '../dist/pdf-objects.js';
import {rectangle} from '../dist/print-boundary.js';
import {r as book} from '../dist/_next/static/chunks/colourNames-BoETVYye.js';

const box=(x,right,y=0,end=10)=>rectangle({x,y},{x:right,y:end});
const scale=Math.sqrt(4.0468564224);
const parent={id:'003',ring:box(0,100),rakba:98};
const idx=(...entries)=>({cells:entries.map(([,x,r])=>({points:box(x,r)})),labels:entries.map(([value,x,r])=>({value,x:(x+r)/2,y:5}))});
const previous=idx(['01',0,50],['2',50,100]);
const run=(current,rsPlots=[parent],old=previous)=>adjustmentRows({previous:old,current,rsPlots,scale});
const same=await run(previous);
assert.equal(same.review.length,0);
assert.equal(adjustmentSheets(same).length,1);
assert.deepEqual(same.rows[0],['003',98,'01',50,100,-2,'',0,'',0,50]);
const moved=await run(idx(['01',0,60],['2',60,100]));
assert.deepEqual(moved.rows[0].slice(5),[-2,'2 (10 dec)',10,'',0,60]);
assert.deepEqual(moved.rows[1].slice(7),[0,'01 (10 dec)',10,40]);
const merge=await run(idx(['01',0,100]));
assert.equal(merge.rows[1][2],'');
assert.deepEqual(merge.rows[1].slice(8),['SS 2 → KP 01 (50 dec)',50,0]);
const split=await run(previous,[parent],idx(['01',0,100]));
assert.equal(split.rows[1][3],0);
assert.equal(split.rows[1][7],50);
const mixed=await run(idx(['01',0,100],['3',100,135],['9',160,170]),
 [parent,{id:'4',ring:box(100,150),rakba:50}],idx(['01',0,50],['2',50,100],['3',100,150]));
assert.equal(mixed.skipped,1);
assert.equal(mixed.rows[0][10],100);
assert(mixed.review.some(r=>r[2]==='9'&&r[1]==='KP'));
assert(mixed.review.some(r=>r[0]==='4'&&r[3].includes('coverage')));
const sheets=adjustmentSheets(mixed);
assert.deepEqual(sheets.map(s=>s.name),['Adjustment Report','Needs Review','RS Coverage']);assert(sheets[0].rows.every(r=>r.length===11));
assert((await book(sheets).arrayBuffer()).byteLength>2000);
assert.equal((await run(idx(['2',0,50],['2',50,100]))).skipped,1);
assert.equal((await run({...previous,labels:previous.labels.slice(1)})).skipped,1);
assert.equal((await run(previous,[parent,{...parent,id:'4'}])).skipped,2);
assert.equal((await run(previous,[{...parent,rakba:null}])).rows[0][5],'');
await assert.rejects(adjustmentRows({previous,current:previous,rsPlots:[parent],scale:0}),/scale/);
// A moved, renamed PDF label must remain at its true original coordinates for Workflow A.
const objects=[],ctx={getTransform:()=>({a:1,b:0,c:0,d:1,e:12,f:17}),save(){},restore(){},fillText(){}};
renderer({'t/base/1/7':{text:'200',x:45,y:9}},objects).text(1,{ctx,current:{}},[{unicode:'7',width:500}],10);
const [source]=originalObjects(objects,'base');
assert.equal(source.text,'7');assert.equal(source.points[0].x,12);assert.equal(source.points[1].x,17);
assert.equal(objects[0].points[0].x,57);assert.equal(objects[0].text,'200');
console.log('SS–KP transfers, splits, merges, group isolation, workbook and label provenance passed');
const boundary=await run({...previous,labels:[{value:'01',x:50,y:5},previous.labels[1]]});
assert.equal(boundary.skipped,1);
assert(boundary.review.some(r=>r[3]==='Label on a plot boundary'));
// Two disconnected intersections between a U-shaped parcel and a strip.
const u=[[0,0],[100,0],[100,10],[75,10],[75,5],[25,5],[25,10],[0,10]].map(([x,y])=>({x,y}));
const concave=await run({cells:[{points:box(0,100,0,5)},{points:box(0,100,5,10)}],labels:[{value:'1',x:10,y:2},{value:'2',x:50,y:7}]},[parent],
 {cells:[{points:u},{points:box(25,75,5,10)}],labels:[{value:'1',x:10,y:2},{value:'2',x:50,y:7}]});
assert.equal(concave.skipped,0);
assert.equal(concave.rows[1][7],25);
import {fromMap,mapSources} from '../dist/map-adjustment.js';
const path=(group,points,original=points)=>({type:'line',group,points,original,closed:true});
const label=(group,text,x)=>({group,type:'text',text,original:text,points:box(x-1,x+1,4,6)});
const names=new Map([['red','CS_Merge'],['blue','SS'],['black','KP']]);
const map=[path('red',box(0,90),box(0,100)),label('red','1',50),
 path('blue',box(0,60),box(0,50)),path('blue',box(60,100),box(50,100)),label('blue','10',24),label('blue','11',80)];
const params={names,scale,bm:{},vp:{width:100,height:10}};
const automatic=await fromMap({...params,objects:map});
assert.deepEqual(automatic.rows[0],['1',100,'10',50,100,0,'11 (10 dec)',10,'',0,60]);
const three=await fromMap({...params,objects:[...map,path('black',box(0,100)),label('black','10',50)]});
assert.equal(three.rows[0][7],50);
assert.equal(three.rows[0][10],100);
assert.throws(()=>mapSources([...map,path('spare',box(10,50))],new Map([...names,['spare','Blue']])),/Multiple SS/);
await assert.rejects(fromMap({...params,objects:map,scale:0}),/scale/);
console.log('Map-only export using measured RS, original SS, edited Blue and separate black KP passed');

// Different RS parents must not hide an otherwise valid transfer.
const two=[{id:'124',ring:box(0,50),rakba:50},{id:'125',ring:box(50,100),rakba:50}];
const edge=await run(idx(['81',0,60],['82',60,100]),two,idx(['81',0,50],['82',50,100]));
assert.equal(edge.skipped,0);
assert.deepEqual(edge.rows[0],['124',50,'81',50,50,0,'82 (10 dec)',10,'',0,60]);
assert.deepEqual(edge.rows[1],['125',50,'82',50,50,0,'',0,'81 (10 dec)',10,40]);
// One whole parcel, with its number inside 124, covers all of 125 as well.
const spanning={cells:[{points:box(0,100)}],labels:[{value:'81',x:22,y:5}]};
const span=await run(spanning,two,spanning);
assert.equal(span.rows.filter(r=>r[2]==='81').length,1);
assert.equal(span.rows[0][10],100);
assert.deepEqual(span.coverage.filter(r=>r[0]==='125'),[['125','SS','81',50,100,'124'],['125','KP','81',50,100,'124']]);
// A label outside Red cannot invalidate the other measured plots in the same RS.
const outside=idx(['1865',0,70],['1866',70,150]);
const multi=await run(outside,[{id:'1246',ring:box(0,80),rakba:80},{id:'1247',ring:box(80,90),rakba:10},{id:'1248',ring:box(90,100),rakba:10}],outside);
assert.equal(multi.rows.find(r=>r[0]==='1246')[10],70);
assert.equal(multi.rows.find(r=>r[2]==='1866')[10],80);
assert.equal(multi.rows.find(r=>r[2]==='1866')[0],'');
assert.equal(multi.coverage.filter(r=>r[2]==='1866').length,6);
// Preserve measurements even if an outer edge changed without a known donor.
const gap=await run(idx(['01',0,50],['2',50,96]));
assert.equal(gap.rows.length,2);
assert.equal(gap.rows[0][10],50);
assert.equal(gap.rows[1][3],50);
assert.equal(gap.rows[1][10],46);
assert.equal(gap.rows[1][9],'');
assert(gap.review.some(r=>r[2]==='2'&&r[3].includes('4 dec')));
console.log('Whole-sheet transfers, outside labels, partial coverage and missing neighbours passed');
assert.deepEqual(adjustmentSheets(span).find(s=>s.name==='RS Coverage').rows.find(r=>r[0]==='125'),
 ['125',50,'81',50,50,0,100,100,'124','124','']);
const {changedPlots}=await import('../dist/adjustment-report.js');
assert.equal(changedPlots(same).rows.length,0);
assert.equal(changedPlots(merge).rows.length,2);
assert.equal(changedPlots(split).rows.length,2);
assert.equal(changedPlots(edge).rows.length,2);
assert.equal(changedPlots(span).rows.length,0);
const slide=await run(idx(['1',0,15],['2',15,35],['3',35,60],['4',60,100]),[parent],
 idx(['1',0,10],['2',10,30],['3',30,60],['4',60,100]));
assert.deepEqual(changedPlots(slide).rows.map(r=>r[2]),['1','2','3']);
assert.equal(changedPlots(slide).rows[1][4],100);
import {reportPath} from '../dist/map-adjustment.js';
const originalRing=box(0,50);
const doubleClose=path('blue',[...originalRing,originalRing[0]]);
assert.deepEqual(reportPath(doubleClose).points,originalRing);
assert.equal(doubleClose.points.length,5);
assert.deepEqual(reportPath(path('red',[originalRing[0],{x:14,y:5},...originalRing])).points,originalRing);
assert.equal(span.review.length,0);
assert.deepEqual(span.portions,[['125',50,50,50,'81 (50)','81 (50)']]);
const short=await run(idx(['81',0,95]),two,spanning);
assert.equal(short.portions.length,0);
assert(short.review.some(r=>r[0]==='125'));
const blank={cells:[{points:box(0,50)}],labels:[]};
const reverse={cells:[{points:box(0,50).reverse()}],labels:[]};
const paired=await run(reverse,[parent],blank);
assert.equal(paired.outlines.length,1);
assert.equal(paired.review.filter(r=>r[1]==='SS/KP').length,1);
assert.equal((await run({cells:[{points:box(50,100)}],labels:[]},[parent],blank)).outlines.length,2);

const separate=new Map([['red','RS Boundaries'],['blue','SS Boundaries'],['rt','RS Labels'],['bt','SS Plot Numbers']]);
const siblingMap=map.map(o=>o.type==='text'?{...o,group:o.group==='red'?'rt':'bt'}:o);
assert.deepEqual((await fromMap({...params,names:separate,objects:siblingMap})).rows,automatic.rows);
