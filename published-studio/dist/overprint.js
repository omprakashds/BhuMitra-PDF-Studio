import {classify} from "./digit-net.js";
import {masks} from "./fixed-digits.js";
// Match full six-column printed cells even if a thin rule crosses them.
const shifts=[0,2,1,1,0,0,0,0,1,0];
const bits=Array.from({length:512},(_,i)=>i.toString(2).replaceAll("0","").length);
const keys=bits.map((_,col)=>masks.map((m,d)=>d).filter(d=>{
 const first=masks[d][0]<<(d===6?0:1);
 return (col&first)===first
}));
export function overprints({ink,width:w,height:h},useNet=true){
 const hits=[],cols=new Uint16Array(w),row=new Map();
 for(let y=0;y<h;y++){
   row.clear();
   for(let x=0;x<w;x++)cols[x]=(cols[x]>>1)|(ink[y*w+x]?256:0);
   if(y<8)continue;
   for(let x=0;x<w-1;x++){
     const candidates=keys[cols[x]];
     for(let i=0;i<candidates.length;i++){
       const d=candidates[i],start=x-shifts[d],mask=masks[d];
       if(start<0||start+6>w)continue;
       let extra=0,j=0;
       for(;j<mask.length;j++){
         const p=mask[j]<<(d===6?0:1);
         if((cols[x+j]&p)!==p)break;
         extra+=bits[(cols[x+j]^p)&510]
       }
       if(j<mask.length)continue;
       for(let k=start;k<x;k++)extra+=bits[cols[k]&510];
       for(let k=x+mask.length;k<start+6;k++)extra+=bits[cols[k]&510];
       if(extra>12||d===1&&extra>6)continue;
       const old=row.get(start);
       if(!old||old.extra>extra)row.set(start,{d,extra})
     }
   }
   // Extend only a real printed anchor. Never search for a guessed sequence.
   if(useNet&&row.size){
     for(const [x,anchor] of [...row]){
       if(anchor.extra>6)continue;
       for(const k of [x-6,x+6]){
         if(row.has(k))continue;
         const result=classify(cols,k);
         if(result)row.set(k,result)
       }
     }
   }
   for(const [start,digit] of row){
     if(row.has(start-6))continue;
     let text="",score=0,learned=0,damage=0;
     for(let k=start;row.has(k);k+=6){const a=row.get(k);text+=a.d;score+=a.extra;learned+=+!!a.ai;damage+=a.missing||0}
     if(text.length<2||text.length>6||text[0]==="0"||score>text.length*8||learned>1)continue;
     const end=start+6*text.length;
     const adjacent=a=>{let n=0;for(let j=0;j<6;j++)n+=bits[cols[a+j]&510];return n};
     const crowded=Math.max(adjacent(start-6),adjacent(end));
     if(crowded>=9||learned||score>text.length*6){
       if(!useNet||crowded>=17)continue;
       let verified=true;
       for(let k=start;k<end;k+=6)if(classify(cols,k)?.d!==row.get(k).d)verified=false;
       if(!verified)continue;
       const review=crowded>=9||damage>1||score>text.length*5;
       hits.push({x:(start+end)/2,y:y-3,w:end-start,h:8,text,extra:score,ai:true,review,damage});
       continue
     }
     hits.push({x:(start+end)/2,y:y-3,w:end-start,h:8,text,extra:score,overprint:true,exactInk:true})
   }
 }
 return hits
}
