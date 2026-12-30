import assert from 'node:assert/strict';
import {decimal,measurement,changeText,splitAreas,surveyArea,cutContext} from '../dist/live-area.js';
import {area,validLoop} from '../dist/pdf-objects.js';
const line=(a,closed=false,group='ss')=>({points:a.map(([x,y])=>({x,y})),closed,group,type:'line'});
const box=line([[10,10],[110,10],[110,110],[10,110]],true);
const cut=line([[44,10],[44,110]]);
const parts=(edge,others=[box])=>splitAreas(edge,[edge,...others]);
const sizes=ps=>ps.map(p=>p.pixels).sort((a,b)=>a-b);
const original=JSON.stringify([box,cut]);
const mpp=Math.sqrt(40.468564224/100);
assert.equal(measurement(100,mpp),'1 decimal');
assert.equal(decimal(100,0),null);
assert.equal(measurement(100,0),'100 px²');
assert.equal(changeText(100,110,mpp),'−0.1 decimal');
assert.equal(changeText(110,100,mpp),'+0.1 decimal');
assert.equal(changeText(100,100,mpp),'');
assert.deepEqual(sizes(parts(cut)),[3400,6600]);
assert.deepEqual(sizes(parts(line([[44,0],[44,115]]))),[3400,6600]);
assert.deepEqual(sizes(parts(line([[44,10],[44,109.98]]))),[]);
assert.deepEqual(sizes(parts(line([[44,10],[44,110]],false,'rs'))),[]);
assert.deepEqual(sizes(parts(line([[10,10],[110,10]]))),[]);
assert.deepEqual(sizes(parts(line([[10,10],[110,110]]))),[5000,5000]);
assert.deepEqual(sizes(parts(line([[30,10],[70,60],[30,110]]))),[4000,6000]);
const segments=box.points.map((p,i)=>({...box,closed:false,points:[p,box.points[(i+1)%4]]}));
assert.deepEqual(sizes(parts(cut,segments)),[3400,6600]);
const far=line([[180,180],[220,180],[220,220],[180,220]],true);
assert.deepEqual(cutContext(parts(cut),cut,[cut,box,far]),[cut,box]);
const crossing=line([[10,50],[110,50]]);
const four=parts(crossing,[box,cut]);
assert.deepEqual(sizes(four),[1360,2040,2640,3960]);
assert(four.every(f=>validLoop(f.points)&&area(f.points)===f.pixels));
assert.equal(four.reduce((a,b)=>a+b.pixels,0),area(box.points));
assert.deepEqual(parts(cut,[box,line([[30,30],[32,30],[32,41],[30,41]],true)]),[]);
assert.equal(JSON.stringify([box,cut]),original);
assert.deepEqual(surveyArea({activePlot:{name:'2',points:box.points}}),[{name:'2',pixels:10000}]);
assert.deepEqual(surveyArea({open:'plot',plots:[{id:'plot',points:box.points}]}),[{name:'If closed',pixels:10000}]);
assert.deepEqual(surveyArea({batwara:true,pieces:[{area:2100,label:'A'},{area:7900,label:'B'}]}),[{name:'A',pixels:2100},{name:'B',pixels:7900}]);
console.log('Decimal and scale fallback, adjacent cuts, open and overlapping edges, holes, repeated division, Draw and Batwara passed');
const closing={...line([[10,20],[110,20]]),draw:{group:'ss'}};
const sides=[line([[10,10],[10,110],[110,110],[110,10]])];
assert.deepEqual(sizes(parts(closing,sides)),[9000]);
assert.deepEqual(sizes(parts({...closing,points:[{x:10,y:20},{x:109,y:20}]},sides)),[]);
assert.equal(sizes(parts(cut,[box,far])).length,2);
console.log('New boundary closed by a single segment at two T junctions passed');
import {fitCut,previewCut,cutReadings} from '../dist/live-area.js';
const visible=[box],shares=previewCut(cut.points,'ss',visible);
assert.deepEqual(sizes(shares),[3400,6600]);
for(const [i,f] of four.entries())assert.equal(cutReadings(four,i,mpp).total,area(f.parent));
for(const i of [0,1]){
 const stats=cutReadings(shares,i,mpp,25.5);
 assert.equal(stats.remaining,shares[1-i].pixels);
 const fit=fitCut(cut.points,shares,i,mpp,25.5,'ss',visible);
 const result=previewCut(fit.points,'ss',visible);
 assert(Math.abs(cutReadings(result,fit.chosen,mpp,25.5).delta)<1e-6);
 assert.equal(Math.sign(result[fit.chosen].at.x-fit.points[0].x),Math.sign(shares[i].at.x-44))
}
for(const value of [0,-1,110,''])assert.throws(()=>fitCut(cut.points,shares,0,mpp,value,'ss',visible));
assert.throws(()=>fitCut(cut.points,shares,0,0,10,'ss',visible));
assert.equal(JSON.stringify([box,cut]),original);
for(const x of [43,45]){
 const tilted=line([[44,10],[x,110]]);
 const split=previewCut(tilted.points,'ss',visible);
 assert(split[0].at.x<split[1].at.x);
 const fit=fitCut(tilted.points,split,0,mpp,28.76543,'ss',visible);
 assert.equal(fit.chosen,0);
 assert(Math.abs(cutReadings(previewCut(fit.points,'ss',visible),0,mpp,28.76543).delta)<1e-6)
}

// Measure uses unrotated sheet coordinates, and keeps each leg as an
// ordinary editable measurement when projects are saved and reopened.
import * as measures from '../dist/_next/static/chunks/measureTool-DRpNz0se.js';
{
 const a={x:0,y:0},b={x:3,y:0},c={x:3,y:4};
 const data=new Float32Array([0,0,3,0,.5,3,0,3,4,.5]);
 const sides=measures.nearVectors(data,b,1);
 assert.equal(sides.length,2);
 assert.deepEqual(measures.surveySnap({x:3.1,y:.1},sides,[],[],.2).point,b);
 assert.deepEqual(measures.surveySnap({x:1,y:.1},sides,[],[],.2).point,{x:1,y:0});
 const guide=measures.v(a,b,{x:1,y:2});
 assert.equal(measures.surveySnap({x:1,y:.1},sides,[],[guide],.2).kind,'crossing');
 assert.equal(measures.surveySnap({x:1,y:2.1},sides,[],[guide],.2).kind,'guide');
 const pair=measures.angleRays({edge:[a,b],at:a},{edge:[b,c],at:c});
 assert.equal(measures.i(...pair).inner,90);
 assert.equal(measures.angleRays({edge:[a,b],at:a},{edge:[a,b],at:b}),null);
 const north={kind:'sheet',angle:0};
 assert.equal(measures.a(a,b,north),90);
 assert.equal(measures.b(93),"S 87°00′ E");
 const items=[{id:'first',kind:'distance',pts:[a,b]},{id:'second',kind:'distance',previous:'first',pts:[b,c]}];
 const copy=measures.S(measures.E({measures:items,guides:[]}).measures,()=>0);
 assert.equal(measures.routeFor(copy,copy[1]).length,2);
 assert.equal(measures.routeFor([copy[1]],copy[1]).length,1);
 const moved=measures.moveStation(copy,'first',1,{x:4,y:1});
 assert.deepEqual(moved[1].pts[0],moved[0].pts[1]);
 assert.deepEqual(copy[0].pts[1],b);
 assert.deepEqual(measures.cutAcross([a,b],[a,b,c]),[{x:-1,y:0},{x:4,y:0}]);
}
