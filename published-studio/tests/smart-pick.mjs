import assert from 'node:assert/strict';
import {smartPicks} from '../dist/smart-pick.js';
const path=(coords,closed=false)=>({type:'line',points:coords.map(([x,y])=>({x,y})),closed});
const box=(a,b)=>path([[a,0],[b,0],[b,100],[a,100]],true);
const narrow=box(0,14),border=path([[14,0],[14,100]]),other=box(14,70);
const objects=[other,border,narrow];
const snap=JSON.stringify(objects);
function tap(x,zoom=1,list=objects,face){
 return smartPicks(list,{x,y:50},17/zoom,4/zoom,1e5,face).map(o=>o.line)
}
assert.deepEqual(tap(7),[narrow,other,border]);
assert.deepEqual(tap(7,10),[narrow]);
assert.deepEqual(tap(14),[other,border,narrow]);
assert.deepEqual(tap(7,1,[border]),[border]);
assert.deepEqual(tap(7,1,[]),[]);
assert.deepEqual(tap(7,1,[narrow,box(-10,50)])[0],narrow);
const label={...box(4,10),type:'text',added:true};
assert.deepEqual(tap(7,1,[narrow,label]),[label,narrow]);
assert.deepEqual(tap(7,1,[border,narrow],()=>({line:border,points:box(6,14).points})),[border,narrow]);
assert.equal(JSON.stringify(objects),snap);

// Exercise the real Next object handler, including stale layer and dirty text guards.
import {readFileSync} from 'node:fs';
import {closestEdge} from '../dist/pdf-offset.js';
const editor=readFileSync('dist/pdf-editor.js','utf8');
const code=editor.slice(editor.indexOf(' function showPick(state)'),editor.indexOf(' function filter(){'));
const button={},input={},dialog={pickActive:true};
const run=Function('button','input','dialog','closestEdge',`
 const $=id=>id==='nextPick'?button:input;
 const changes={},busy=false,drag=null,fine=null,native=true,protectedRing=false,labels={active:()=>false};
 let edgeIndex,visible=[],selection,pieces=[],ring;
 function select(o){resetCycle();selection=o;ring=o?.points}
 function neighbourRing(){return null}
 function hint(){}
 ${code}
 return {tap(items,p={x:7,y:50}){showPick({items,index:0,list:visible,p})},edge:()=>edgeIndex,selected:()=>selection,change(){visible=[]},clear:resetCycle}
`)(button,input,dialog,closestEdge);
run.tap([{line:narrow},{line:other}]);
assert.equal(button.hidden,false);
button.onclick();assert.equal(run.selected(),other);
button.onclick();assert.equal(run.selected(),narrow);
run.change();button.onclick();assert.equal(run.selected(),narrow);
run.clear();assert.equal(button.hidden,true);
const text={type:'text',text:'246'};
run.tap([{line:text},{line:other}]);input.value='247';
button.onclick();assert.equal(run.selected(),text);
input.value='246';button.onclick();assert.equal(run.selected(),other);
run.tap([{line:narrow}]);assert.equal(button.hidden,true);
run.tap([{line:narrow}],{x:14,y:50});
assert.equal(run.edge(),1);
run.tap([{line:narrow}],{x:0,y:50});
assert.equal(run.edge(),3);
