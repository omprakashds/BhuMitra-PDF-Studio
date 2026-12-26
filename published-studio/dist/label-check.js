import {fixedDigits,numberIndex} from "./fixed-digits.js";
// For the fixed-sized numeral groups in Bihar WMS detail images only.
// A source label is placed on a blank tile twice. Boundaries don't enter
// the OCR image, and only matching readings are added to the search index.
export const normalized=text=>String(text??"").trim().toLowerCase().replace(/[०-९]/g,d=>d.charCodeAt(0)-2406);
export function matchesWorking(plot,q){
 const query=normalized(q);if(!query)return true;
 const name=normalized(plot.name);
 if(/^\d+(?:\/\d+)*$/.test(query))return name.split(/[^0-9a-z/]+/).includes(query);
 return [name,plot.layer,plot.notes].some(v=>normalized(v).includes(query))
}
export function consensus(frame,groups,first,second){
 const out=[],r=frame.rect,sx=r.width/frame.width,sy=r.height/frame.height;
 groups.forEach((g,i)=>{
   const a=first.get(i),b=second.get(i);
   if(!a||!b||normalized(a.text)!==normalized(b.text)||Math.min(a.confidence,b.confidence)<48||
     !/^\d{1,6}(?:\/\d{1,4})?$/.test(normalized(a.text)))return;
   out.push({text:normalized(a.text),confidence:Math.min(a.confidence,b.confidence),detailOCR:true,
    x:r.x+(g.x0+g.x1+1)*sx/2,y:r.y+(g.y0+g.y1+1)*sy/2,
    w:(g.x1-g.x0+1)*sx,h:(g.y1-g.y0+1)*sy});
 });
 return out
}
export function combineReadings(old,fresh){
 const result=old.slice();
 for(const item of fresh){
  const index=result.findIndex(p=>Math.hypot(item.x-p.x,item.y-p.y)<Math.max(1,item.h*.55));
  if(index<0)result.push(item);
  else if(!result[index].exactInk&&(!result[index].detailOCR||item.confidence>result[index].confidence))result[index]=item
 }
 return result
}
export async function readDetail(frame,token,report){
 const r=frame.rect,sx=r.width/frame.width,sy=r.height/frame.height;
 const found=numberIndex(frame).map(h=>({...h,x:r.x+h.x*sx,y:r.y+h.y*sy,w:h.w*sx,h:h.h*sy,detailOCR:true}));
 const groups=frame.groups.filter(g=>g.x1-g.x0>=2&&!fixedDigits(frame,g)).sort((a,b)=>Math.hypot(a.x0-frame.width/2,a.y0-frame.height/2)-Math.hypot(b.x0-frame.width/2,b.y0-frame.height/2)).slice(0,180);
 if(!groups.length||token.cancelled)return found;
 const {default:engine}=await import("./_next/static/chunks/src-D_03ourD.js");
 const worker=await engine.createWorker("eng+hin",1,{workerPath:"/tesseract/worker.min.js",corePath:"/tesseract/tesseract-core-simd-lstm.wasm.js",langPath:"/tesseract/lang"});
 try{
  await worker.setParameters({tessedit_char_whitelist:"0123456789०१२३४५६७८९/",tessedit_pageseg_mode:engine.PSM.SPARSE_TEXT});

  for(let start=0;start<groups.length;start+=48){
   const part=groups.slice(start,start+48),passes=[];
   for(const factor of [4,6]){
    if(token.cancelled)return [];
    const canvas=document.createElement("canvas"),width=384,height=100;
    canvas.width=width*4;canvas.height=Math.ceil(part.length/4)*height;
    const ctx=canvas.getContext("2d");ctx.fillStyle="white";ctx.fillRect(0,0,canvas.width,canvas.height);
    ctx.fillStyle="black";
    part.forEach((g,i)=>{
      const dx=(i%4+.5)*width-(g.x1-g.x0+1)*factor/2,dy=(Math.floor(i/4)+.5)*height-(g.y1-g.y0+1)*factor/2;
      for(let y=g.y0;y<=g.y1;y++)for(let x=g.x0;x<=g.x1;x++)
        if(frame.ink[y*frame.width+x]===3)ctx.fillRect(dx+(x-g.x0)*factor,dy+(y-g.y0)*factor,factor,factor);
    });
    const {data}=await worker.recognize(canvas,{},{blocks:true});
    canvas.width=canvas.height=1;
    const pass=new Map();
    for(const block of data.blocks||[])for(const para of block.paragraphs)for(const line of para.lines)for(const word of line.words){
      const {x0,x1,y0,y1}=word.bbox;
      const id=Math.floor((x0+x1)/2/width)+4*Math.floor((y0+y1)/2/height);
      if(!part[id])continue;
      const g=part[id];
      if(pass.has(id)||x1-x0<(g.x1-g.x0+1)*factor*.78)pass.set(id,null);
      else pass.set(id,word)
    }
    passes.push(pass);
    report(Math.round(100*(start+part.length*passes.length/2)/groups.length))
   }
   found.push(...consensus(frame,part,...passes))
  }
  return found
 }finally{await worker.terminate()}
}
