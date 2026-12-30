import assert from 'node:assert/strict';
import {lockedChange} from '../dist/layers.js';
import {layout} from '../dist/print-layout.js';
import lib from '../dist/writer.js';
import {write} from '../dist/vector.js';
import fs from 'node:fs';
const styles={red:{lock:true},blue:{lock:false}};
assert(lockedChange({}, {'p/red/one':{1:3}},styles));
assert(!lockedChange({}, {'p/blue/one':{1:3}},styles));
assert(lockedChange({}, {labels:[{group:'red'}]},styles));
assert(lockedChange({copies:[{key:'copy/a',source:'p/red/one'}]}, {},styles));
const dims=[210,297];
assert.throws(()=>layout([841,1189],{paper:'A3'}));
assert.equal(layout(dims,{paper:'A0'}).factor,1);
assert(layout(dims,{paper:'A0',fit:true,margin:10}).factor>3);
assert.deepEqual(layout([297,210],{paper:'A0'}).size,[1189,841]);
const f=await lib.PDFDocument.create(),ctx=f.context,p=f.addPage(dims.map(n=>n*72/25.4)),N=lib.PDFName.of;
const layers=['Red','Blue'].map(n=>ctx.register(ctx.obj({Type:'OCG',Name:lib.PDFString.of(n)})));
f.catalog.set(N('OCProperties'),ctx.obj({OCGs:layers,D:{Order:layers,ON:layers}}));
p.node.set(N('Resources'),ctx.obj({Properties:{Red:layers[0],Blue:layers[1]}}));
p.node.set(N('Contents'),ctx.register(ctx.flateStream('/OC /Red BDC 1 0 0 RG 1 w 10 10 100 200 re S EMC\n/OC /Blue BDC 0 0 1 RG 1 w 220 220 100 200 re S EMC')));
const page={pageNumber:1,userUnit:1,bm:{scale:1,styles:{[layers[0].objectNumber+'R']:{ink:'#009900',opacity:50,width:0.5}}},getViewport:()=>({})};
const data=await f.save();
for(const fit of [false,true]){
 const plan=layout(dims,{paper:'A0',fit,margin:10});
 const result=await write(data,page,'all',{},[],[],[],[],undefined,{plan});
 const out=await lib.PDFDocument.load(result),pg=out.getPage(0);
 assert(Math.abs(pg.getWidth()*25.4/72-841)<0.001);
 fs.writeFileSync('/tmp/layers-'+fit+'.pdf',result)
}
console.log('Layer locks, paper selection and export checks passed')
for(const fit of [false,true]){
 const file=await lib.PDFDocument.load(fs.readFileSync('/tmp/layers-'+fit+'.pdf'));
 const page=file.getPage(0),streams=page.node.Contents().asArray();
 const commands=streams.map(ref=>Buffer.from(lib.decodePDFRawStream(file.context.lookup(ref)).decode()).toString()).join('\n');
 const k=Number(commands.match(/q ([\d.]+) 0\.0+ 0\.0+ /)[1]);
 const width=Number(commands.match(/BMAlpha50 gs ([\d.]+) w/)[1]);
 assert(Math.abs(width*k*25.4/72-.5)<.00001);
 assert(commands.includes('0.000000 0.600000 0.000000 RG'));
 assert.equal(commands.match(/BMAlpha50 gs/g).length,1)
}
console.log('Physical stroke width verified at actual size and fit')

import {protectReferences,storedStyles,referenceName} from '../dist/layers.js';
const config=new Map([['20R',{name:'CS_Merge'}],['18R',{name:'CS_Merge - Default'}],['19R',{name:'SS'}],['red',{name:'Red road'}]]);
config.getOrder=()=>[{name:'CS Merge',order:['20R',{name:'Labels',order:['18R','22R']}]},'19R','red'];
const bm={styles:{'20R':{lock:false,opacity:50},'19R':{print:true}}};
protectReferences(bm,config);
assert(referenceName('cs-merge - Default'));
assert(!referenceName('CS_Merge copy'));
assert(!referenceName('red'));
assert.equal(bm.styles['20R'].opacity,50);
assert.equal(bm.styles['19R'].lock,undefined);
assert.equal(bm.styles.red,undefined);
for(const id of ['20R','18R','22R']){
 assert.equal(bm.styles[id].lock,true);
 const patch={['p/'+id+'/4/123']:{removed:{0:true}},'p/19R/3/2':{1:4}};
 assert(lockedChange({},patch,bm.styles));
 assert(lockedChange(patch,{},bm.styles));
 assert(lockedChange({},{['t/'+id+'/3/old']:{text:'new'}},bm.styles));
 assert(lockedChange({},{copies:[{key:'copy/1',draw:{group:id}}]},bm.styles));
 assert(lockedChange({},{labels:[{key:'k',group:id}]},bm.styles))
}
assert(lockedChange({},{'p/19R,20R/3/4':{}},bm.styles));
assert(!lockedChange({},{'p/19R/3/4':{},labels:[{group:'19R'}]},bm.styles));
bm.referenceUnlocked=true;protectReferences(bm,config);
assert(!lockedChange({},{'p/20R/3/4':{}},bm.styles));
const saved=storedStyles(bm.styles,bm.referenceIds);
assert.equal(saved['20R'].lock,true);
assert.equal(bm.styles['20R'].lock,false);
const reopened={styles:saved};protectReferences(reopened,config);
assert(lockedChange({},{'p/20R/3/4':{}},reopened.styles));
console.log('CS_Merge family, default, session unlock, relock, text, draws, composite layers and batch guards passed');
import {mapChoices} from '../dist/survey-export.js';
import {segments} from '../dist/align.js';
assert.equal(mapChoices([...config],[]).find(s=>s.ids.includes('20R')).role,'rs');
const exampleLine={type:'line',points:[{x:0,y:0},{x:1,y:0}]};
const targets=segments([{...exampleLine,group:'20R',ink:'#000000'},{...exampleLine,group:'19R',ink:'#0000ff'}],new Map([['20R','CS_Merge']]),saved);
assert.equal(targets.red.length,1);
assert.equal(targets.blue.length,1);

import {editingTasks} from '../dist/layers.js';
{
 const groups=new Map([['b','Survey X'],['t','Survey X - Default'],['r','CS_Merge'],['c','CS Geometry'],['x','misc']]);
 const lines=['b','r','c','x'].map(group=>({group,type:'line',ink:group==='b'?'#0055ff':'#000000'}));
 const labels=['679','१२३/४','Canal',''].map(text=>({group:'t',type:'text',text}));
 const data=[...lines,...labels,{type:'line',group:'b',removed:true}];
 const original=structuredClone(data);
 const tasks=editingTasks(data,groups,{styles:{b:{ink:'#ff0000'}}});
 assert.equal(tasks[0].title,'SS Boundaries');
 assert.deepEqual(tasks[0].items,[lines[0]]);
 assert.deepEqual(tasks.find(t=>t.title==='SS Plot numbers').items,labels.slice(0,2));
 assert.deepEqual(tasks.find(t=>t.title==='SS Text').items,[labels[2]]);
 assert.equal(tasks.find(t=>t.title==='RS Boundaries').group,'r');
 assert.equal(tasks.find(t=>t.title==='CS Boundaries').group,'c');
 assert.equal(tasks.find(t=>t.title==='Other Objects').group,'x');
 assert.equal(editingTasks([lines[3]],groups,{styles:{x:{survey:'SS'}}})[0].role,'SS');
 assert.deepEqual(data,original);
}

// Editing, alignment and snapping must agree even when print ink changes.
{
 const names=new Map([['b','SS Boundaries'],['r','RS Boundaries'],['n','Unnamed'],['m','Mixed']]);
 const stroke=(group,ink)=>({...exampleLine,group,ink});
 const lines=[stroke('b','#000000'),stroke('r','#111111'),stroke('n','#0055ff'),stroke('m','#cc0000'),stroke('m','#0000ff')];
 const styles={n:{ink:'#ff0000'},m:{ink:'#000000'}};
 const refs=segments(lines,names,styles);
 assert.deepEqual(lines.map(o=>refs.types.get(o)),['blue','red','blue','red','blue']);
 assert.deepEqual(segments([...lines,{...lines[2],filled:true}],names,styles).blue.length,3);
 assert.equal(segments([lines[2]],names,{n:{survey:'RS'}}).red.length,1);
 assert.equal(segments([lines[2]],names,{n:{opacity:0}}).blue.length,0);
}
{
 const group='unknown',names=new Map(),styles={[group]:{ink:'#111111'}};
 const original={...exampleLine,group,ink:'#0033cc'};
 const draw={...original,ink:'#111111',draw:{group}};
 const lines=[original,draw];
 assert.equal(segments(lines,names,styles).types.get(draw),'blue');
 assert.deepEqual(editingTasks(lines,names,{styles})[0].items,lines);
 assert.equal(segments(lines,names,styles,new Set([group])).red.length,2);
}
