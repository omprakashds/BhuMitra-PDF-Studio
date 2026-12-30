import assert from 'node:assert/strict';
import {anchorJunctions,impactPlan,impactText,verifyImpact} from '../dist/boundary-impact.js';
import {motion,splitMotion} from '../dist/point-motion.js';
import {nodeId} from '../dist/pdf-objects.js';
import {splitAt} from '../dist/path-edit.js';

const p=(x,y)=>({x,y});
const line=(...points)=>({type:'line',group:'SS',points});
const vp={width:500,height:500},types=new Map();
const a=p(50,0),b=p(50,100),divider=line(a,b);
const outer={...line(p(0,0),p(100,0),p(100,100),p(0,100)),closed:true};
const red=line(p(5,5),p(90,90));
types.set(red,'red');types.set(divider,'blue');
const visible=[outer,divider,red],initial=JSON.stringify(visible);
const plan=motion({selection:divider,visible,types,pts:[a,b],vp});
const {moves}=plan.fit(new Map([[nodeId(a),p(60,0)],[nodeId(b),p(60,100)]]));
const labels=[{text:'246',points:[p(5,5),null,p(15,15)]},{text:'247',points:[p(70,70),null,p(80,80)]}];
const preview=impactPlan(visible,divider,types,moves,null,labels);
const rows=preview.read(moves).sort((r,s)=>r.name.localeCompare(s.name));
assert.deepEqual(rows.map(r=>[r.name,r.before,r.after,r.delta]),[['246',5000,6000,1000],['247',5000,4000,-1000]]);
const format=impactText(rows,Math.sqrt(40.468564224/1000));
assert.deepEqual(format.items,[['246','5','6','+1'],['247','5','4','−1']]);
assert.equal(format.total[3],'0');
assert.equal(impactText(rows,0).unit,'px²');
const moved=(lines,moves)=>new Map(lines.map(o=>[o.carrier||o,o.points.map(q=>moves.get(nodeId(q))||q)]));
assert(verifyImpact(preview.graph,rows,moved(plan.lines,moves)));
assert(!verifyImpact(preview.graph,rows,new Map([[divider,[p(60,0),p(60,94)]]])));
assert.equal(JSON.stringify(visible),initial);
const branch=line(p(50,30),p(100,30));
const sheet=[outer,divider,branch];
const start=splitAt(divider,0,p(50,50)),end=splitAt(divider,0,p(65,50));
const split=splitMotion(divider,start,sheet,types,{},vp)(end);
const bent=impactPlan(sheet,divider,types,split.moves,start.corner);
const shares=bent.read(split.moves);
assert.equal(shares.length,3);
assert.equal(shares.reduce((sum,r)=>sum+r.after,0),10000);
const edits=moved(split.others,split.moves);
edits.set(divider,end.points);
assert(verifyImpact(bent.graph,shares,edits));
edits.delete(branch);
assert(!verifyImpact(bent.graph,shares,edits));
console.log('Shared divider, SS identity, decimal gains/losses, no scale, midpoint, T junction and open neighbour checks passed')
// Run the actual editor release handler without a DOM. It must never open a dialog.
import {readFileSync} from 'node:fs';
const editor=readFileSync(new URL('../dist/pdf-editor.js',import.meta.url),'utf8');
const finish=editor.slice(editor.indexOf(' function finishImpact('),editor.indexOf(' const point=p=>',editor.indexOf(' function finishImpact(')));
const release=Function('readImpact','verifyImpact','anchorJunctions',`
 const closed=false,busy=false,changes={},bm={changes},impactBadge={},choice={},fine={};
 function draw(){} function hint(){} function clearFine(){} function clearMatch(){}
 ${finish}
 return finishImpact
`)(s=>s?.motion?{...s,replacements:moved(s.motion.lines,s.moves)}:s,verifyImpact,anchorJunctions);
let saves=0;
const step={graph:preview.graph,faces:rows,rows,replacements:moved(plan.lines,moves)};
release(step,()=>saves++);
assert.equal(saves,1);
release({...step,replacements:new Map([[divider,[p(60,0),p(60,94)]]])},()=>saves++);
assert.equal(saves,1);
release(null,()=>saves++);
assert.equal(saves,2);
// A short crossing clips the opposite corner by 0.5 square pixels.
import {measuredRows} from '../dist/boundary-impact.js';
const left={...line(p(0,0),a,b,p(0,100)),closed:true};
const right={...line(a,p(100,0),p(100,100),b),closed:true};
const network=[left,right,line(p(0,1),p(1,0))];
const check=impactPlan(network,left,types,moves,null,[],[left,right]);
const faces=check.read(moves),repl=moved([left,right],moves);
assert(faces.some(f=>f.before===4999.5));
const measured=measuredRows(faces,repl);
assert.equal(measured.find(r=>r.outline===left).after,6000);
assert.equal(measured.reduce((total,r)=>total+r.after,0),10000);
assert(verifyImpact(check.graph,faces,repl));

// The horizontal stroke crosses the divider without an explicit vertex.
// The preview holds the junction in place, so the written PDF must too.

const cross=line(p(0,40),p(100,40));
const grid=[outer,divider,cross,red];
const drag=motion({selection:divider,visible:grid,types,pts:[a],vp});
const wanted=drag.fit(new Map([[nodeId(a),p(67,4)]])).moves;
const scene=impactPlan(grid,divider,types,wanted);
const parcels=scene.read(wanted);
assert.equal(parcels.length,2);
assert(!verifyImpact(scene.graph,parcels,moved(drag.lines,wanted)));
const pinned=anchorJunctions(drag.lines,wanted,parcels);
assert(pinned);
assert(verifyImpact(scene.graph,parcels,moved(pinned,wanted)));
assert.deepEqual(pinned.find(o=>o.carrier===divider).points,[a,p(50,40),b]);
assert.deepEqual(divider.points,[a,b]);
assert(!pinned.includes(red));
assert(!verifyImpact(scene.graph,parcels,new Map([[divider,[p(67,4),p(50,40),b]]])));
const action={motion:drag,moves:wanted,graph:scene.graph,faces:parcels,rows:parcels};
release(action,()=>saves++);
assert.equal(saves,3);
assert.deepEqual(action.motion.lines,pinned);
console.log('Release preserves the requested corner, implicit crossing and closed neighbours')

// A stroke finished from Pan used to display grips but keep Pan active.
const lineFinish=editor.slice(editor.indexOf(' function finishLine('),editor.indexOf(" $('finishLine').onclick"));
const finishDrawing=Function('commit',`
 let sketch={points:[{x:0,y:0},{x:20,y:20}],group:'SS'},busy=false,chosen,selection,edgeIndex,vertex,pin;
 const dialog={pickActive:false},gis={allow:()=>true},bm={},changes={};
 const checkPath=()=>{},penValue=()=>({}),newStroke=()=>({copies:[{key:'saved'}]});
 const stopLine=()=>{sketch=null},updateMode=()=>{},hint=msg=>{throw Error(msg)};
 ${lineFinish}
 finishLine(false);
 return [dialog.pickActive,selection?.key,!!sketch]
`);
assert.deepEqual(finishDrawing(()=>true),[true,'saved',false]);
assert.deepEqual(finishDrawing(()=>false),[false,undefined,true]);

// A midpoint on a long PDF stroke must leave an implicit crossing in place.
const midEdit=splitMotion(divider,start,grid,types,{},vp);
const midResult=midEdit(end),midInfo=impactPlan(grid,divider,types,midResult.moves,start.corner);
const midFaces=midInfo.read(midResult.moves);
assert.deepEqual(midResult.points,[a,p(50,40),p(65,50),b]);
assert.equal(midResult.limited,false);
assert(!verifyImpact(midInfo.graph,midFaces,new Map([[divider,end.points]])));
assert(verifyImpact(midInfo.graph,midFaces,new Map([[divider,midResult.points]])));
assert.deepEqual(divider.points,[a,b]);

// A T branch can be dragged through an adjoining parcel without folding
// any individual stroke. Stop before the crossing and allow dragging back.
const tip=p(50,60),arm=line(tip,p(100,60)),network2=[...grid,arm];
types.set(arm,'blue');
const interactive=motion({selection:arm,visible:network2,types,pts:[tip],vp,checkFaces:true});
const target=y=>new Map([[nodeId(tip),p(50,y)]]);
assert.equal(interactive.fit(target(25),true).moves,null);
const limited=interactive.fit(target(25));
assert(limited.limited);
const y=limited.moves.get(nodeId(tip)).y;
assert(y>40&&y<40.01);
const checkT=impactPlan(network2,arm,types,limited.moves);
assert(verifyImpact(checkT.graph,checkT.read(limited.moves),moved(interactive.lines,limited.moves)));
assert.deepEqual(interactive.fit(target(75)).moves.get(nodeId(tip)),p(50,75));
assert.deepEqual(arm.points,[tip,p(100,60)]);
console.log('Implicit crossing held during midpoint edit, T junction limited before crossing and exact target protected')
