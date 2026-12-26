// Local 54 → 28 → 11 classifier. Class ten rejects clutter and shifted cells.
import weights from "./digit-weights.js";
import {masks} from "./fixed-digits.js";
const [A,B,C,D]=weights;
const patterns=masks.map((m,d)=>{
 const cell=new Uint16Array(6);
 m.forEach((v,i)=>cell[i+[0,2,1,1,0,0,0,0,1,0][d]]=v<<(d!==6));
 return cell
});
const bits=Array.from({length:512},(_,v)=>v.toString(2).replaceAll('0','').length);
export function classify(cols,start){
 if(start<0||start+6>cols.length)return;
 let n=0;
 for(let i=0;i<6;i++)n+=bits[cols[start+i]];
 if(n<8||n>32)return;
 const hidden=B.slice();
 for(let i=0;i<6;i++)for(let v=cols[start+i];v;v&=v-1){
   const k=i*9+31-Math.clz32(v&-v);
   for(let j=0;j<hidden.length;j++)hidden[j]+=A[j][k]
 }
 const scores=D.slice();
 for(let i=0;i<scores.length;i++)for(let j=0;j<hidden.length;j++)if(hidden[j]>0)scores[i]+=C[i][j]*hidden[j];
 const best=Math.max(...scores),d=scores.indexOf(best);
 if(d===10)return;
 const prob=1/scores.reduce((s,t)=>s+Math.exp(t-best),0);
 if(prob<.995)return;
 let missing=0,extra=0;
 for(let i=0;i<6;i++){
   const m=patterns[d][i],v=cols[start+i];
   missing+=bits[m&~v];extra+=bits[v&~m&510]
 }
 if(missing>3||extra>13||missing+extra>14||d===1&&(missing>1||extra>7))return;
 return {d,extra,missing,prob,ai:true}
}
