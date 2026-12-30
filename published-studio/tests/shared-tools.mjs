import {readLabels} from '../dist/parcel-align.js';
import {inside} from '../dist/pdf-offset.js';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {area,validLoop,nodeId} from '../dist/pdf-objects.js';
import {layerPen} from '../dist/line-style.js';
const editor=readFileSync('dist/pdf-editor.js','utf8'),page=readFileSync('dist/_next/static/chunks/page-B0C3LDIf.js','utf8');
assert.doesNotMatch(editor,/data-id="(known|divide)"|\$\('(known|divide)'\)/);
assert.equal(page.split('children:n(`Known area`)').length,2);
assert.equal(page.split('"data-tour":`tool-batwara`').length,2);
assert(page.includes('plots:mg.length+(bmPdfBoundary?1:0)'));
const section=(source,a,b)=>{const i=source.indexOf(a),j=source.indexOf(b,i);assert(i>=0&&j>i);return source.slice(i,j)};
const box=[{x:0,y:0},{x:5,y:0},{x:5,y:4},{x:0,y:4}];
function run({objects=[],plots=[],open=null,ring=box,native=true,locked=false}={}){
 const out=[],dialog={},button={disabled:locked},live=()=>({plots,open,choose:id=>out.push(id),add:(_,name)=>{out.push(name||'add');return true}});
 const ctx=vm.createContext({division:null,locked:()=>false,refs:{types:{get:()=>'blue'}},changes:{},dialog,live,native,ring,sketch:null,selection:ring?{type:'line'}:null,busy:false,
  document:{querySelector:()=>dialog},validLoop,nodeId,layerPen,area,readLabels,inside,objects,bm:{},names:new Map(),
  $:k=>k==='add'?button:{value:'base',selectedOptions:[{textContent:'Map'}]},
  select:()=>{},survey:()=>out.push('survey'),hint:()=>{},V:true,gm:false,Q:null,Dv:()=>{},_m:()=>out.push('divide'),W:()=>{},n:x=>x,
  J:{plots,openPlotId:open},lg:p=>area(p.points),Vd:null,zu:1,Ln:{},knownArea:({refs})=>out.push(refs[0]?.pixels)
 });
 vm.runInContext(section(editor,'dialog.reference=','function modifySelection()')+section(editor,'dialog.prepareBatwara=','watch(stage,\'pointerdown\'')+';const '+section(page,'Ky=()=>{',';(0,I.useEffect)')+';const '+section(page,'Iv=()=>{if(V){',',Lv={point:')+';Ky();Iv()',ctx);
 return out
}
assert.deepEqual(run(),[20,'add','survey','divide']);
const saved={id:'saved',points:[...box].reverse()};
assert.deepEqual(run({plots:[saved]}),[20,'saved','survey','divide']);
assert.deepEqual(run({plots:[{...saved,locked:true}]}),[20]);
assert.deepEqual(run({open:'busy'}),[20]);
assert.deepEqual(run({plots:[saved],ring:null,native:false}),[20,'divide']);
console.log('Shared Known area and Batwara handlers passed');
const glyph=(x,text)=>({type:'text',text,group:'base',key:'t/base/'+x,textRun:1,points:[{x,y:1},{x:x+1,y:1},{x:x+1,y:2},{x,y:2}]});
assert.deepEqual(run({objects:[glyph(1,'4'),glyph(2,'2')]}),[20,'42','survey','divide']);
