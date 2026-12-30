import assert from 'node:assert/strict';
import {smallParts,previewJoin} from '../dist/small-parts.js';
import {splitAreas,decimal} from '../dist/live-area.js';
import {replacePaths} from '../dist/linework.js';
const path=(coords,closed=false)=>({type:'line',group:'ss',key:'test',index:0,closed,points:coords.map(([x,y])=>({x,y}))});
const box=path([[0,0],[1000,0],[1000,1000],[0,1000]],true);
const scale=Math.sqrt(44.79303*40.468564224/1e6);
const values=[27.5908,.70331,.0054,.00544,16.48808];
const sample=values.map(n=>({pixels:n*1e6/44.79303,parent:box.points}));
assert.deepEqual(smallParts(sample,scale),[2,3]);
assert.deepEqual(smallParts(sample,0),[2,3]);
assert.deepEqual(smallParts([{pixels:1,parent:1},{pixels:1,parent:1},{pixels:1e6,parent:2}],scale),[]);
const d=Math.sqrt(2*sample[2].pixels);
const divider=path([[0,d],[d,0]]);
const lines=[box,divider],before=JSON.stringify(lines);
const parts=splitAreas(divider,lines);
const [i]=smallParts(parts,scale);
assert(Math.abs(decimal(parts[i].pixels,scale)-.0054)<1e-9);
const repair=previewJoin(parts,i,divider,lines);
assert.equal(repair.sum,1e6);
assert.equal(repair.trim.paths.length,0);
assert.equal(JSON.stringify(lines),before);
const prior={},next=replacePaths(prior,[divider],repair.trim.paths);
assert.deepEqual(prior,{});
assert.equal(next.test.removed[0],true);
assert(!previewJoin(parts,i,divider,[divider,{...box,group:'rs'}]));
assert(!previewJoin(parts,i,divider,[divider]));
const bent=path([[0,15],[15,0],[1000,500]]);
const multi=splitAreas(bent,[box,bent]);
assert.equal(multi.length,3);
const plan=previewJoin(multi,0,bent,[box,bent]);
assert.equal(plan.sum,753750);
assert.deepEqual(plan.trim.paths[0].points.map(({x,y})=>({x,y})),[{x:15,y:0},{x:1000,y:500}]);
assert.equal(multi[1].pixels+plan.sum,1e6);
assert.equal(previewJoin(multi,0,bent,[box,bent,path([[0,15],[15,0]])]),null);
console.log('Small parts: two flags, local scale, coverage, duplicate divider, multi-part trim and immutable preview passed');

// Drive the preview controls with a minimal dialog. Opening and cancel must be read-only.
const {reviewSmall}=await import('../dist/small-parts.js');
const controls={select:{add(o){this.value=o.value}},div:{},output:{},p:{}};
const keep={},confirm={},modal={
 querySelector:k=>controls[k],querySelectorAll:()=>[keep,confirm],setAttribute(){},addEventListener(){},
 showModal(){this.open=true},close(){this.open=false;this.onclose()},remove(){}
};
globalThis.document={createElement:()=>modal,body:{append(){}}};
globalThis.Option=class {constructor(text,value){this.value=value}};
let saved=0;
function review(proposal){
 reviewSmall(parts,[i],scale,decimal,()=>proposal,p=>{assert.equal(p,repair);saved++;return true})
}
review(repair);
assert.match(controls.div.innerHTML,/Before.*After/);
keep.onclick();assert.equal(saved,0);
review(null);assert(confirm.hidden);confirm.onclick();assert.equal(saved,0);
review(repair);assert(!confirm.hidden);confirm.onclick();assert.equal(saved,1);assert(!modal.open);
