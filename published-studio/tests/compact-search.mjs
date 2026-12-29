import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const page=readFileSync('dist/_next/static/chunks/page-B0C3LDIf.js','utf8');
const start=page.indexOf('function closeSearch(form)');
assert.ok(start>0);
const handlers=Function(page.slice(start)+'\nreturn compactSearch;')();
assert.equal(page.match(/\.\.\.compactSearch/g).length,2);
const states=new Set();
const input={value:'602',focus(){this.focused=true},select(){},blur(){this.focused=false}};
const button={focus(){},setAttribute(k,v){this[k]=v},closest(){return this}};
const currentTarget={classList:{contains:k=>states.has(k),add:k=>states.add(k),remove:k=>states.delete(k)},
 querySelector:k=>k==='button'?button:input,contains:t=>t===input||t===button};
const event={target:button,currentTarget,preventDefault(){this.prevented=true},stopPropagation(){}};
handlers.onClickCapture(event);
assert.ok(event.prevented && input.focused && states.has('expanded'));
handlers.onBlur({...event,relatedTarget:button});
assert.ok(states.has('expanded'));
event.prevented=false;
handlers.onClickCapture(event);
assert.ok(!event.prevented);
handlers.onSubmitCapture(event);
assert.ok(!states.has('expanded')&&!input.focused);
handlers.onClickCapture(event);
handlers.onKeyDown({...event,key:'Escape'});
assert.equal(button['aria-expanded'],'false');
assert.equal(input.value,'602');
const ids=new Set();
for(const file of ['pdf-editor.js','label-tools.js']){
 const source=readFileSync('dist/'+file,'utf8');
 for(const [,id] of source.matchAll(/<\w+[^>]*?data-id="(\w+)"/g)){
  assert.ok(!ids.has(id),'Repeated PDF tool ID '+id);
  ids.add(id);
 }
}
assert.ok(ids.has('align')&&ids.has('labelAlign'));

// The active layer and the manager must be available before opening More.
const dock=readFileSync('dist/pdf-editor.js','utf8');
const primary=dock.slice(dock.indexOf('dialog.innerHTML='),dock.indexOf('<section data-id="drawBar"'));
assert.match(primary,/class="layer-picker".*data-id="manage".*data-id="layer"/);
assert.match(dock,/\$\('manage'\)\.onclick=.*dialog\.manageLayers\(\)/);

assert.doesNotMatch(primary,/>Modify</);
assert.match(dock,/<option data-id="cad" disabled>Modify/);
assert.match(dock,/setProperty\('--active-ink',ink\)/);

// A layer change follows the PDF group, while ordinary refilters must keep
// the user's independent search choice. Exercise the editor and search bridge.
const bridgeStart=page.indexOf('followLayer:group=>');
const bridgeEnd=page.indexOf(',pieces:',bridgeStart);
assert(bridgeStart>0&&bridgeEnd>bridgeStart);
const layers=[{key:'RS',ids:['red']},{key:'SS',ids:['blue','blue-strokes']}];
let scope='base';
const follow=Function('Xi','Kf','return ({'+page.slice(bridgeStart,bridgeEnd)+'}).followLayer')(layers,v=>scope=v);
const filterCode=dock.slice(dock.indexOf('let lastSearchGroup;'),dock.indexOf(' function select(o)'));
const picker={value:'blue-strokes',parentElement:{style:{setProperty(){}},classList:{toggle(){}}},selectedOptions:[]};
const refilter=Function('$','layers','live',`
 const names=new Map(),bm={},objects=[],targets=()=>[],locked=()=>false,layerPen=()=>({ink:'#0000ff'});
 let pdfTargets,visible,task=null;
 const boundaryTask=role=>({group:role==='SS'?'blue-strokes':'red'});
 ${filterCode}
 return (next=null)=>{task=next;filter()}
`)(()=>picker,layers,()=>({followLayer:follow}));
refilter();
assert.equal(scope,'layer:SS');
scope='base';
refilter();
assert.equal(scope,'base');
picker.value='red';
refilter();
assert.equal(scope,'layer:RS');

picker.value='number-layer';
refilter({role:'SS',group:picker.value,items:[]});
assert.equal(scope,'layer:SS');
