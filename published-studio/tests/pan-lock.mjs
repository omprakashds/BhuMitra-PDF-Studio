import assert from 'node:assert/strict';
import {lockedPlotConflict} from '../dist/gis.js';
import {identity} from '../dist/drawn-line.js';
const points=(...ps)=>ps.map(([x,y],at)=>({x,y,at}));
const box=points([0,0],[10,0],[10,10],[0,10]);
const lock={points:box,locked:true,foundLayer:'ss',name:'SS 1'};
const key='p/ss/1';
const obj={key,points:box,original:box,index:0,closed:true,type:'line',group:'ss',m:identity};
const check=(next,o=obj,p=lock,prev={})=>lockedPlotConflict([p],prev,next,[o]);
const moved={[key]:{0:{x:2,y:1}}};
assert.equal(check(moved),lock);
assert.equal(check(moved,obj,{...lock,locked:false}),null);
assert.equal(check(moved,{...obj,group:'rs'}),null);
const removed={[key]:{removed:{0:true}}};
assert.equal(check(removed),lock);
const copy=ps=>({key:'c1',draw:{group:'ss'},points:ps,closed:false});
assert.equal(check({copies:[copy(points([-1,5],[12,5]))]}),lock);
assert.equal(check({copies:[copy(points([10,5],[12,5]))]}),null);
const shared=points([10,2],[10,9],[14,9],[14,2]);
const other={...obj,points:shared,original:shared};
assert.equal(check({[key]:{0:{x:11,y:2}}},other),lock);
assert.equal(check({[key]:{2:{x:16,y:9}}},other),null);
assert.equal(check({...removed,copies:[copy(points([10,2],[10,5],[10,9]))]},other),null);
assert.equal(check({}, {...obj,original:points([1,1], [10,0],[10,10],[0,10])},lock,{[key]:{0:{x:0,y:0}}}),lock);
assert.deepEqual(lockedPlotConflict([lock],{},moved,[]),{unknown:true});

// A pan or pinch must never fire the deferred boundary selection.
import {navigation,dragThreshold} from '../dist/precision.js';
const events={},stage={getBoundingClientRect:()=>({x:21,y:30}),setPointerCapture(){}};
let view={tx:0,ty:0},taps=0,cancels=0;
const pan=navigation(stage,()=>({viewport:()=>view,setView:v=>view=v,zoomAt(){}}),()=>true,()=>cancels++,(_,k,f)=>events[k]=f);
function send(type,x,id=1,kind='touch'){
 const e={type:'pointer'+type,pointerType:kind,button:0,pointerId:id,clientX:x,clientY:42,target:{closest:()=>false},stopImmediatePropagation(){},preventDefault(){}};
 events[e.type](e);return e
}
function press(){pan(send('down',40),null,()=>taps++)}
press();send('move',44);assert.equal(taps,0);send('up',44);
assert.equal(taps,1);assert.equal(view.tx,0);
press();send('move',59);assert.equal(view.tx,19);send('move',40);send('up',40);
press();send('cancel',40);
press();send('down',65,2);send('up',65,2);send('up',40);
press();send('up',70);
assert.equal(taps,1);assert.equal(cancels,1);
assert(dragThreshold({pointerType:'touch'})>dragThreshold({pointerType:'mouse'}));
press();send('up',40);assert.equal(taps,2);
