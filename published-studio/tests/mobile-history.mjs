import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const source=readFileSync('dist/pdf-editor.js','utf8');
const section=(a,b)=>source.slice(source.indexOf(a),source.indexOf(b,source.indexOf(a)));
const controls={undo:{},redo:{},select:{},area:{}};
for(const c of Object.values(controls))c.setAttribute=(k,v)=>c[k]=v;
const flags=new Set(),classList={toggle:(k,v)=>v?flags.add(k):flags.delete(k)};
const bar={firstChild:{},parentElement:{classList}};
let pdfMode;
const state=Function('bar','$','body','dialog',`
let native=true,measuring=false,busy=false,fine=null,drag=null,sketch=null,history=[1],redo=[],changes=2;
function hint(){} function draw(){syncHistory()}
function step(from,to){to.push(changes);changes=from.pop();syncHistory()}
${section(' function updateMode()', ' function survey()')}
${section(' function syncHistory()', ' function paintLine()')}
${section(" $('undo').onclick=", " $('reset').onclick=")}
return {measure(value){measuring=value;updateMode()},preview(value){fine=value},mode(n){native=n;updateMode();syncHistory()},line(l){sketch=l;syncHistory()},value:()=>changes}
`)(bar,id=>controls[id],{classList},{classList,onMode:v=>pdfMode=v});
state.mode(true);
assert(flags.has('pdf-active'));
assert.equal(controls.redo.disabled,true);
let cancelled=false;
controls.fineCancel={click(){cancelled=true;state.preview(null)}};
state.preview({next:{}});
controls.undo.onclick();assert(cancelled);assert.equal(state.value(),2);
controls.undo.onclick();assert.equal(state.value(),1);assert.equal(controls.redo.disabled,false);
controls.redo.onclick();assert.equal(state.value(),2);
const line={points:[1,2],future:[]};
state.line(line);assert.equal(bar.firstChild.textContent,'Line');
controls.undo.onclick();assert.deepEqual(line.points,[1]);
controls.redo.onclick();assert.deepEqual(line.points,[1,2]);assert.equal(state.value(),2);
state.line(null);assert.equal(bar.firstChild.textContent,'PDF');
state.mode(false);assert(!flags.has('pdf-active'));
assert.equal(pdfMode,false);
state.measure(true);assert.equal(pdfMode,true);
state.measure(false);assert.equal(pdfMode,false);
assert(source.includes("bar.parentElement?.classList.remove('pdf-active')"));
console.log('PDF history, line undo and redo, and map mode switching passed');
