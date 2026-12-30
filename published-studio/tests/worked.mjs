import assert from 'node:assert/strict';
import {mauja,register,progress} from '../dist/worked.js';
const square=(id,x,w,h=10)=>({id,points:[{x,y:0},{x:x+w,y:0},{x:x+w,y:h},{x,y:h}]});
const parent=square('A',0,10),a=square('B',0,6),b=square('C',6,4);
for(const [plots,total,count] of [[[parent],100,1],[[parent,a,b],100,2],[[a,b],100,2],[[a],60,1],[[b],40,1],[[parent,parent],100,1],[[a,square(3,4,6)],100,2],[[],0,0]]){
 const result=register(plots,null,2);
 assert.equal(result.worked,total*4);
 assert.equal(result.count,count)
}
assert.equal(register([a,b],a.id,1).worked,40);
assert.equal(register([a],null,0).worked,null);
assert.equal(register([a],null,1).rows[0].perimeter,32);
const bad={points:[parent.points[0],parent.points[2],parent.points[1],parent.points[3]],id:'x'};
assert.equal(register([bad],null,1).count,0);
const total=mauja('1','km²');
assert.equal(total.sqm,1000000);
assert.equal(mauja(1,'decimal').sqm,40.468564224);
assert.deepEqual(progress(total,1250000),{remaining:-250000,done:125,left:-25});
assert.equal(progress(null,42),null);
for(const s of ['-2','',0,'NaN','Infinity'])assert.throws(()=>mauja(s,'decimal'));
const original=mauja('22.0000001234567','decimal');
assert.deepEqual(JSON.parse(JSON.stringify(original)),original);
console.log('Worked plots, geometry union, limits, units, persistence and progress passed')

import {PlotActions} from '../dist/worked.js';
const R={createElement:(tag,props,...children)=>({tag,props,children})};
let calls=[];
const actions=(locked=false,options={})=>PlotActions({
 R,plot:{name:'Khesra 102 (red layer)',id:'a',locked},map:true,
 lock:(...args)=>calls.push(args),onEdit:()=>calls.push('edit'),remove:id=>calls.push(id),...options
}).children;
const [label,edit,lock,del]=actions();
assert.equal(label.children[0],'102');
assert.equal(edit.props['aria-label'],'Edit on map · Khesra 102 (red layer)');
assert.equal(actions(false,{editing:true})[1].props.title,'Finish editing · Khesra 102 (red layer)');
assert(actions(false,{open:true})[2].props.disabled);
assert(actions(true,{hi:true})[2].props.title.startsWith('अनलॉक'));
const [,blocked,unlock,noDelete]=actions(true);
assert(blocked.props.disabled&&noDelete.props.disabled);
blocked.props.onClick();noDelete.props.onClick();
assert.deepEqual(calls,[]);
edit.props.onClick();lock.props.onClick();unlock.props.onClick();
assert.deepEqual(calls,['edit',['a',true],['a',false]]);
globalThis.confirm=()=>false;
del.props.onClick();
assert.equal(calls.length,3);
globalThis.confirm=()=>true;
del.props.onClick();
assert.equal(calls[3],'a');
delete globalThis.confirm;

import {latestRows} from '../dist/worked.js';
const history=Array.from({length:125},(_,i)=>({plot:{id:i+1,name:'Plot '+(i+1)}}));
const contains=(p,filter)=>p.name.includes(filter);
const recent=latestRows(history,contains,'');
assert.equal(recent[0].plot.id,125);
assert.equal(recent[50].plot.id,75);
assert.equal(history[0].plot.id,1);
assert.equal(latestRows(history,contains,'Plot 12')[0].plot.id,125);
const newEntry={plot:{name:'Plot 4/2',id:126}};
const withNew=[...history,newEntry];
assert.equal(latestRows(withNew,contains,'')[0],newEntry);
assert.equal(latestRows(withNew,contains,'Plot 4')[0],newEntry);
assert.equal(withNew.at(-1),newEntry);

import {sortedRows} from '../dist/worked.js';
const named=['Plot 10','SS १२/१०','Plot 2','12/3 (blue layer)','RS 12','12/२','Orchard'].map(name=>({plot:{name}}));
const ordered=(order)=>sortedRows(named,contains,'',order).map(r=>r.plot.name);
assert.deepEqual(ordered('asc'),['Plot 2','Plot 10','RS 12','12/२','12/3 (blue layer)','SS १२/१०','Orchard']);
assert.deepEqual(ordered('desc'),['SS १२/१०','12/3 (blue layer)','12/२','RS 12','Plot 10','Plot 2','Orchard']);
assert.equal(sortedRows(history,contains,'','asc')[50].plot.id,51);
assert.equal(sortedRows(history,contains,'Plot 12','asc')[0].plot.id,12);
assert.equal(ordered('newest')[0],'Orchard');
assert.equal(named[0].plot.name,'Plot 10');
import {reviewCounts} from '../dist/worked.js';
for(const points of [[],a.points.slice(0,2),a.points]){
 const draft={id:'draft',points};
 assert.deepEqual(reviewCounts(register([draft,b],'draft',1).rows),{drawing:true,excluded:0});
 assert.deepEqual(reviewCounts(register([draft,bad],'draft',1).rows),{drawing:true,excluded:1});
}
assert.deepEqual(reviewCounts(register([a,b],null,1).rows),{drawing:false,excluded:0});

import {Worked} from '../dist/worked.js';
{
 const react={...R,useState:x=>[typeof x==='function'?x():x,()=>{}],useReducer:(_,x)=>[x,()=>{}],useMemo:f=>f(),useRef:current=>({current}),useEffect(){},useLayoutEffect(){}};
 let selected;
 const page={bm:{limits:{},changes:{}}};
 const items=[{...a,name:'From transfer'},{...b,name:'Normal'}];
 const button=(checked,params={})=>{
  const tree=Worked({R:react,plots:items,checked,scale:1,convert:plots=>selected=plots,source:()=>'Map',units:{},matches:()=>true,page,filter:'',...params});
  const find=o=>o?.children&&(o.tag==='button'&&String(o.children[0]).startsWith('Convert to Blue')?o:o.children.map(find).find(Boolean));
  return find(tree)
 };
 assert.equal(button([]),undefined);
 assert.equal(button([a.id],{page:null}),undefined);
 button([a.id]).props.onClick();
 assert.deepEqual(selected,[items[0]]);
 button([a.id,b.id]).props.onClick();
 assert.equal(selected.length,2);
 assert(button([a.id],{open:a.id}).props.disabled);
 page.bm.changes.land={held:[{workedId:a.id,id:'77'}]};
 assert(button([a.id]).props.disabled);
 assert.equal(button([b.id]).props.disabled,false)
}
