import {sheetTraces,traceLabels} from "./sheet-traces.js";
import {overprints} from "./overprint.js";
import {displayDigits,numberIndex,separateTouchingDigits} from './fixed-digits.js';
import {splitInk} from './parcel-detail.js';
import {normalized} from './label-check.js';

export const cleanNumber=s=>normalized(s).replace(/\s*[/⁄∕]\s*/g,'/').replace(/\s+/g,'');
const valid=s=>/^\d{1,7}(?:\/\d{1,6})?[a-z]?$/.test(s);
const rank=h=>h.exactInk?4:h.detailOCR?3:h.review?0:h.confidence==null?2:1;
export function combineLabels(base,extra){
 const out=[],seen=new Map();
 for(const h of [...base,...extra].sort((a,b)=>rank(b)-rank(a))){
   const text=cleanNumber(h.text);
   if(!Number.isFinite(h.x+h.y)||!text)continue;
   const key=Math.floor(h.x/12),row=Math.floor(h.y/12);
   let duplicate=false;
   for(let i=key-1;i<=key+1;i++)for(let j=row-1;j<=row+1;j++)
     if(seen.get(i+','+j)?.some(p=>Math.hypot(p.x-h.x,p.y-h.y)<Math.max(2,Math.min(10,Math.max(p.h||0,h.h||0)*.45))&&(cleanNumber(p.text)===text||p.exactInk&&rank(h)<4)))duplicate=true;
   if(duplicate)continue;
   const id=key+','+row;
   if(!seen.has(id))seen.set(id,[]);
   seen.get(id).push(h);out.push(h)
 }
 return out
}

// Resolve only complete patterns. Read vertical printing in both directions.
// A close stroke may represent a missing digit, so expose those as suggestions.
export function sheetLabels(frame){
 const direct=numberIndex(frame),extra=[],words=overprints(frame);
 function read(src,turn){
   if(turn)for(const hit of overprints(src)){
     const {x,y,w,h}=hit;
     words.push({...hit,vertical:true,w:h,h:w,x:turn===1?y:frame.width-y,y:turn===1?frame.height-x:x})
   }
   const f=separateTouchingDigits(src);
   for(const g of f.groups){
     const text=displayDigits(f,g);
     if(text.length<2)continue;
     const x=(g.x0+g.x1+1)/2,y=(g.y0+g.y1+1)/2,w=g.x1-g.x0+1,h=g.y1-g.y0+1;
     let crowded=false;
     for(const side of [-1,1]){
       let count=0;
       for(let j=g.y0;j<=g.y1;j++)for(let dx=1;dx<=5;dx++){
         const u=(side<0?g.x0:g.x1)+side*dx;
         if(u<0||u>=f.width||f.ink[j*f.width+u])count++
       }
       if(count>=9)crowded=true;
     }
     const pos=turn===0?{x,y,w,h}:turn===1?{x:y,y:frame.height-x,w:h,h:w}:{x:frame.width-y,y:x,w:h,h:w};
     extra.push({...pos,text,exactInk:!crowded,review:crowded,vertical:!!turn})
   }
 }
 read(frame,0);
 // Rotate just the binary raster, keeping original map coordinates intact.
 const {width:w,height:h,ink}=frame;
 const data=new Uint8ClampedArray(4*w*h);
 for(const turn of [1,-1]){
   data.fill(0);
   for(let i=0;i<ink.length;i++)if(ink[i]){
     const x=i%w,y=(i-x)/w;
     data[4*(turn===1?x*h+h-1-y:(w-1-x)*h+y)+3]=255
   }
   read(splitInk({data,width:h,height:w}),turn)
 }

 const remain=[...direct,...extra].filter(h=>!words.some(p=>p.text.length>h.text.length&&
   !!p.vertical===!!h.vertical&&Math.abs(p.y-h.y)<(p.vertical?p.h/2:3)&&Math.abs(p.x-h.x)<(p.vertical?3:p.w/2)&&
   (!p.review||h.review)));
 return combineLabels(words,remain)
}

const cached=new WeakMap();
export function recoverSheet(canvas){
 if(!cached.has(canvas)){
   const img=canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height);
   const list=sheetTraces(img);cached.set(canvas,list?traceLabels(list):sheetLabels(splitInk(img)))
 }
 return cached.get(canvas)
}

// A pair of OCR words is never treated as proof of a plot number.
export function fragments(labels,query){
 const q=cleanNumber(query),candidates=[];
 if(!valid(q)||q.length<2)return [];
 const parts=labels.filter(h=>h.w>0&&h.h>0&&!h.vertical&&valid(cleanNumber(h.text)));
 for(const a of parts){
   const left=cleanNumber(a.text);
   if(!q.startsWith(left)||left===q)continue;
   for(const b of parts){
     if(b.x<=a.x||left+cleanNumber(b.text)!==q)continue;
     const gap=b.x-a.x-(a.w+b.w)/2;
     if(Math.abs(a.y-b.y)>.25*Math.min(a.h,b.h)||gap< -1||gap>.55*Math.max(a.h,b.h)||Math.max(a.h,b.h)>1.6*Math.min(a.h,b.h))continue;
     candidates.push({text:q,x:(a.x+b.x)/2,y:(a.y+b.y)/2,review:true})
   }
 }
 return candidates
}
