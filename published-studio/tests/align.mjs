import assert from 'node:assert/strict';
import {segments,match,nearby,aligned,nearestLine} from '../dist/align.js';
import {renderer} from '../dist/pdf-objects.js';
import {permitPdf} from '../dist/gis.js';
import {rectangle} from '../dist/print-boundary.js';
import lib from '../dist/writer.js';
import {write} from '../dist/vector.js';
const vp={width:200,height:200},p=(x,y)=>({x,y}),m={a:1,b:0,c:0,d:1,e:0,f:0,inverse(){return this}};
const paths=[],g={ctx:{getTransform:()=>m},current:{strokeColor:'#ff0000'}};
renderer({},paths).path(1,g,[0,110,15,1,10,15],false);
g.current.strokeColor='#0000ff';
renderer({},paths).path(2,g,[0,10,20,1,110,20,1,110,80,1,10,80,4],false);
renderer({},paths).path(3,g,[0,10,20,1,5,100],false);
const {red,blue,types}=segments(paths,new Map(),{});
assert.equal(red.length,1);assert.equal(blue.length,5);
const pair=paths[1].points.slice(0,2);
const hit=nearby(pair,red,10);
assert.equal(hit.max,5);
assert.equal(nearby(pair,red,3),undefined);
assert.equal(nearby(pair,[...red,{a:p(10,25),b:p(110,25)}],10).ambiguous,true);
assert.equal(nearby(pair,[{a:p(10,20),b:p(10,40)}],10),undefined);
assert.equal(nearby(pair,[{a:p(10,15),b:p(20,15)}],10),undefined);
const ref=nearestLine(red,p(22,13),4);
assert.equal(match(pair,ref,3,true).points[0].y,15);
const {next,shapes}=aligned({},paths,types,blue[0],hit.points,vp);
assert.equal(next[paths[0].key],undefined);
assert.equal(shapes.length,2);
assert.equal(shapes[0].delta,500);
assert.equal(next[paths[2].key][1].y,15);
assert(!permitPdf({limits:{map:rectangle(p(0,19),p(190,190))}},{},next,paths));
assert.throws(()=>aligned({},paths,types,blue[0],[p(10,80),p(110,80)],vp));
const doc=await lib.PDFDocument.create(),page=doc.addPage([200,200]);
page.node.set(lib.PDFName.of('Contents'),doc.context.register(doc.context.flateStream('1 0 0 RG 110 15 m 10 15 l S 0 0 1 RG 10 20 m 110 20 l 110 80 l 10 80 l h S 10 20 m 5 100 l S')));
const pdf={pageNumber:1,userUnit:1,bm:{scale:1},getViewport:()=>({convertToViewportPoint:(x,y)=>[x,y],convertToPdfPoint:(x,y)=>[x,y]})};
const updated=paths.map(o=>({...o,points:o.points.map(v=>next[o.key]?.[v.at]||v)}));
const data=await write(await doc.save(),pdf,'all',next,updated,[]);
const file=await lib.PDFDocument.load(data),raw=Buffer.from(lib.decodePDFRawStream(file.getPage(0).node.Contents()).decode()).toString();
assert.match(raw,/110 15 m 10 15 l/);assert.match(raw,/10 15 m 110 15 l/);
assert.match(raw,/10 15 m 5 100 l/);
console.log('Automatic and manual alignment, same-layer red protection, shared blue points, lock and PDF export passed');

import {candidates,localLines} from '../dist/align.js';
const fragments=[{a:p(1,15),b:p(50,15)},{a:p(105,15),b:p(50,15)},{a:p(105,15),b:p(140,15)}];
const combined=candidates(pair,fragments,8);
assert.equal(combined.length,1);
assert.deepEqual(combined[0].points,[p(10,15),p(110,15)]);
assert.equal(candidates(pair,fragments,8,{p:p(70,15),r:3}).length,1);
assert.equal(candidates(pair,[fragments[0],{a:p(52,15),b:p(110,15)}],8).length,0);
const choices=candidates(pair,[...red,...red,{a:p(10,26),b:p(110,26)}],10);
assert.deepEqual(choices.map(h=>h.max),[5,6]);
const {adjacent}=segments(paths,new Map(),{});
assert.deepEqual(aligned({},paths,types,blue[0],hit.points,vp,adjacent).next,next);
const dense=Array.from({length:20000},(_,i)=>({a:p(0,i*10),b:p(150,i*10)}));
assert(localLines(dense,p(50,8002),6).length<100);
assert.equal(nearestLine(dense,p(50,8002),6),dense[800]);
const start=performance.now();
for(let i=0;i<1000;i++)assert.equal(nearby([p(12,10*i+2),p(100,10*i+2)],dense,4).target,dense[i]);
console.log('1,000 indexed matches in a synthetic 20,000-line sheet:',Math.round(performance.now()-start),'ms');

import {redPoint,viableMatches} from '../dist/align.js';
const horizontal={a:p(0,0),b:p(100,0)},vertical={a:p(0,0),b:p(0,80)};
const corner=redPoint(p(2,2),[horizontal,vertical],10);
assert.equal(corner.corner,true);
assert.deepEqual(corner.point,p(0,0));
const mid=redPoint(p(45,8),[horizontal],10);
assert.equal(mid.corner,false);
assert.deepEqual(mid.point,p(45,0));
assert.equal(redPoint(p(45,11),[horizontal],10),undefined);
assert.deepEqual(redPoint(p(46,11),[horizontal],10,mid).point,p(46,0));
assert.equal(redPoint(p(46,14),[horizontal],10,mid),undefined);
const other={a:p(0,10),b:p(100,10)},parallel=[horizontal,other];
assert(redPoint(p(38,5),parallel,10).ambiguous);
assert.equal(redPoint(p(38,5),parallel,10,mid).target,horizontal);
assert.equal(redPoint(p(38,9),parallel,10,mid).target,other);
const at=y=>[p(0,y),p(100,y)];
const previous=nearby(at(2),parallel,10);
assert.equal(nearby(at(5.2),parallel,10,previous).target,horizontal);
assert.equal(nearby(at(9),parallel,10,previous).target,other);
const junction=[{a:p(0,0),b:p(92,0)},{a:p(92,0),b:p(140,0)}];
assert.deepEqual(nearby(at(4),junction,12).points,at(0));
const viable=viableMatches([{points:[p(10,80),p(110,80)]},hit],h=>aligned({},paths,types,blue[0],h.points,vp,adjacent));
assert.equal(viable.options.length,1);
assert.deepEqual(viable.options[0].preview.next,next);
console.log('Corner and edge snap, stable target selection, ambiguity, continuous sides and invalid match fallback passed');

// Ordinary drags run outside the explicit alignment tool. Exercise that
// branch of the editor with real red targets and a movable blue rectangle.
{
 const {readFileSync}=await import('node:fs');
 const {redPoint}=await import('../dist/align.js');
 const {nodeId}=await import('../dist/pdf-objects.js');
 const editor=readFileSync('dist/pdf-editor.js','utf8');
 const start=editor.indexOf('  const lastSnap=drag.snap');
 const end=editor.indexOf("}else if(drag.moves&&selection.type==='text'",start);
 assert(start>0&&end>start);
 const run=Function('selection','refs','drag','e','nearby','redPoint','nodeId','alignment','auto',`
  const aligning=false,zoom=1,ortho=false,live=()=>({scale:1}),hint=()=>{},gis={areas(){}};
  const point=p=>drag.moves.get(nodeId(p)),q=point(drag.pts[0]);
  const $=k=>({checked:auto,value:k==='snap'?'Off':''});
  ${editor.slice(start,end)}}
  return !!(drag.snap||drag.redPoint)
 `);
 for(const pts of [pair,pair.slice(0,1)]){
  for(const [auto,altKey,expected] of [[true,false,true],[false,false,false],[true,true,false]]){
   const moves=new Map(pts.map(v=>[nodeId(v),p(v.x,17)]));
   const drag={moves,pts,motion:{fit:moves=>({moves}),lines:[]}};
   assert.equal(run(paths[1],{red,types},drag,{altKey,pointerType:'mouse'},nearby,redPoint,nodeId,
    (source,hit)=>aligned({},paths,types,source,hit.points,vp),auto),expected);
   assert.equal(drag.moves.get(nodeId(pts[0])).y,expected?15:17);
  }
 }
}

import {pointTargets,nudgePoint} from '../dist/align.js';
const manual=pointTargets(p(38,5),parallel,10);
assert.deepEqual(manual.map(h=>h.point),[p(38,0),p(38,10)]);
assert.equal(pointTargets(p(38,5),parallel,4).length,0);
assert.equal(pointTargets(p(2,2),[horizontal,vertical],8).filter(h=>h.kind==='Corner').length,1);
const through={a:p(30,-10),b:p(30,20)};
const manualJunction=pointTargets(p(31,2),[horizontal,through],6).find(h=>h.kind==='Junction');
assert.deepEqual(manualJunction.point,p(30,0));
assert(!pointTargets(p(31,2),[horizontal,{...through,o:{group:'other'}}],6).some(h=>h.kind==='Junction'));
assert.deepEqual(nudgePoint(p(4,3),1,0,.05,0),p(4.05,3));
assert.deepEqual(nudgePoint(p(4,3),1,0,.05,Math.PI/2),p(4,2.95));

// Exercise Auto-align and manual taps in the same scope as the editor's
// hit-test helper. A shadowed matcher used to return blue PDF objects here.
{
 const {readFileSync}=await import('node:fs');
 const {length}=await import('../dist/pdf-objects.js');
 const editor=readFileSync('dist/pdf-editor.js','utf8');
 const section=(a,b)=>editor.slice(editor.indexOf(a),editor.indexOf(b,editor.indexOf(a)));
 const matcher=editor.match(/nearestLine,candidates(?: as (\w+))?,aligned/)[1]||'candidates';
 const make=Function(matcher,'nearestLine','aligned','viableMatches','length','refs','objects','vp','visible','auto',`
  const bm={},changes={},guardObjects=[],zoom=1,gis={permitPdf:()=>true};
  const $=key=>({checked:auto,value:refs.blue[0].o.group});
  let suggestions=[],which=0,choice=null,blueEdge=null,hoverEdge=null,edgeIndex,vertex;
  function clearMatch(){blueEdge=choice=null}
  function draw(){} function hint(){} function filter(){}
  ${section(' let hitList,hitBounds;', ' function dividedFace(')}
  ${section(' function setBlue(edge)', ' function paintAlign(')}
  return {tap(p){chooseAlign(p,4);return choice}}
 `);
 for(const count of [3,1500])for(const auto of [false,true]){
  const tool=make(candidates,nearestLine,aligned,viableMatches,length,{red,blue,types},paths,vp,Array(count).fill(paths[1]),auto);
  const first=tool.tap(p(45,20));
  if(!auto)assert.equal(first,null);
  const result=auto?first:tool.tap(p(45,15));
  assert.equal(result?.target.o,paths[0]);
  assert.deepEqual(result.next,next);
 }
}
