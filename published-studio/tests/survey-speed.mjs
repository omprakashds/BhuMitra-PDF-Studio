import {Worker} from 'node:worker_threads';
import {once} from 'node:events';
import assert from 'node:assert/strict';
import {surveyInput,withTolerance,surveyCheck,reportSheets} from '../dist/survey-check.js';
import {indexLayer} from '../dist/parcel-align.js';
const objects=[],groups=[],names=new Map([['ss','Blue']]),vp={width:600,height:400};
const rect=(x,y,w,h)=>[{x,y},{x:x+w,y},{x:x+w,y:y+h},{x,y:y+h}];
const refs={types:new Map()},limit=rect(0,0,500,310);
for(let i=0;i<1550;i++){
 const x=i%50*10,y=Math.floor(i/50)*10,id=String(i+1),points=rect(x,y,10,10);
 const obj={type:'line',group:'ss',points,closed:true,m:{inverse(){}}};
 objects.push(obj,{type:'text',group:'ss',text:id,points:rect(x+3,y+3,3,2)});
 refs.types.set(obj,'blue');
 groups.push({id,ring:points,rows:[{ss:id,row:i+2,parent:1,target:i===0?1.9900001:3}]})
}
const input=surveyInput({objects,refs,names,vp},'ss',groups,limit,.01);
const entry=new URL('../dist/survey-worker.js',import.meta.url).href;
const code=`import {parentPort} from 'node:worker_threads';
globalThis.self={postMessage:data=>parentPort.postMessage(data)};
await import(${JSON.stringify(entry)});
parentPort.on('message',data=>self.onmessage({data}));`;
const worker=new Worker(new URL('data:text/javascript,'+encodeURIComponent(code)));
const message=once(worker,'message');
worker.postMessage(input);
const [{result:base,error}]=await message;
await worker.terminate();
assert(!error,error);
const indexed=indexLayer(objects,refs,names,{},vp,'ss','blue',new Set(groups.map(g=>g.id)));
const start=performance.now();
const fresh=surveyCheck(indexed,groups,limit,.01,.99);
const elapsed=performance.now()-start;
const clock=performance.now();
const filtered=withTolerance(base,.99);
const cached=performance.now()-clock;
for(let i=0;i<3;i++){const a=reportSheets(filtered,{})[i].rows,b=reportSheets(fresh,{})[i].rows; assert.equal(a.length,b.length);for(let j=0;j<a.length;j++)assert.deepEqual(a[j],b[j])}
assert.equal(filtered.issues.length,1550);
assert.equal(withTolerance(base,.990001).issues.length,1549);
assert.equal(withTolerance(base,2).issues.length,0);
assert.equal(reportSheets(filtered,{})[1].rows.length,1551);
console.log('1550 findings, worker report matches full audit. Geometry',elapsed.toFixed(2),'ms, cached threshold',cached.toFixed(2),'ms');
// Simulate the dialog and count canvas calls and rendered rows without a browser.
import {startSurvey} from '../dist/survey-check.js';
let segments=0,dialog,exported;
const ctx={beginPath(){},clearRect(){},lineTo(){segments++},moveTo(){},closePath(){},arc(){},stroke(){},fill(){},drawImage(){}};
class Control{
 constructor(){this.children=[];this.nodes=new Map();this.value='';this.valueAsNumber=.99}
 get options(){return this.children}
 add(c){this.children.push(c)}
 append(...cs){this.children.push(...cs)}
 replaceChildren(...cs){this.children=cs}
 getContext(){return ctx}
 setAttribute(k,v){this[k]=v}
 querySelector(k){
  if(k==='[aria-pressed=true]')return this.children.find(c=>c['aria-pressed']==='true');
  if(!this.nodes.has(k))this.nodes.set(k,new Control());
  return this.nodes.get(k)
 }
 showModal(){dialog=this}
 close(){this.onclose?.()}
 remove(){}
}
globalThis.document={createElement:()=>new Control(),body:new Control()};
globalThis.Option=class{constructor(t,v){this.value=v}};
globalThis.requestAnimationFrame=fn=>fn();globalThis.cancelAnimationFrame=()=>{};
const changes={},cache={base,objects,refs,changes,group:'ss',groups,limit,f:.01};
startSurvey({objects,refs,changes},'ss',groups,limit,.01,{},s=>exported=s,()=>{},cache);
const get=k=>dialog.querySelector('[data-k="'+k+'"]');
assert.equal(get('list').children.length,60);
const initial=segments;
get('next').onclick();
assert.equal(get('range').textContent,'61–120 of 1550');
get('query').value='1550';get('query').oninput();
assert.equal(get('list').children.length,1);
assert.equal(segments,initial);
get('list').children[0].onclick();
assert(segments-initial<10);
get('save').onclick();
assert.equal(exported[1].rows.length,1551);
get('tol').valueAsNumber=2;get('run').onclick();
assert.equal(get('map').disabled,true);
get('save').onclick();
assert.equal(exported[1].rows.length,1);
assert.equal(exported[2].rows.length,1551);
get('close').onclick();
console.log('Dialog simulation passed: paging, search, selection, canvas reuse and complete export');
