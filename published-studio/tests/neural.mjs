import {strict as assert} from 'node:assert';
import {masks} from '../dist/fixed-digits.js';
import {overprints} from '../dist/overprint.js';
import {classify} from '../dist/digit-net.js';
const offsets=[0,2,1,1,0,0,0,0,1,0];
function sample(text){
 const width=48,height=20,ink=new Uint8Array(width*height);
 [...text].forEach((d,i)=>masks[d].forEach((v,j)=>{
  for(let b=0;b<9;b++)if(v&(1<<b))ink[(5+b+(d!=='6'))*width+12+i*6+offsets[d]+j]=3
 }));
 return {width,height,ink}
}
let n=0,recovered=0,wrong=0;
for(let k=0;k<3;k++)for(let d=k===0?1:0;d<=9;d++){
 const text=k===0?d+'72':k===1?'7'+d+'2':'72'+d,frame=sample(text);
 assert(overprints(frame).some(h=>h.text===text&&!h.ai));
 for(let i=0;i<frame.ink.length;i++){
   if(i%48<12+k*6||i%48>=18+k*6||!frame.ink[i])continue;
   frame.ink[i]=0;
   n++;
   const out=overprints(frame);
   if(out.some(h=>h.text===text&&h.ai))recovered++;
   if(out.some(h=>h.text!==text&&!h.review))wrong++;
   frame.ink[i]=3
 }
}
console.log('Single missing pixel:',recovered,'recovered of',n,'wrong automatic',wrong);
assert(recovered>n*.85);assert.equal(wrong,0);
assert.equal(classify(new Uint16Array(6),0),undefined);
assert.equal(classify(new Uint16Array(6).fill(511),0),undefined);
const clutter=sample('');
for(let i=0;i<48;i++)clutter.ink[(i%19)*48+i]=2;
assert.equal(overprints(clutter).length,0);
import {sheetLabels} from '../dist/khesra.js';
import {splitInk} from '../dist/parcel-detail.js';
function asFrame({width,height,ink}){
 const data=new Uint8ClampedArray(width*height*4);
 ink.forEach((v,i)=>{if(v)data[i*4+3]=255});
 return splitInk({width,height,data})
}
const broken=sample('721');
broken.ink[650]=0;
const result=sheetLabels(asFrame(broken));
assert(!result.some(h=>h.text==='72'&&!h.review));
const damaged=sample('724');
damaged.ink[6*48+19]=0;
assert(sheetLabels(asFrame(damaged)).some(h=>h.text==='724'&&h.ai));
