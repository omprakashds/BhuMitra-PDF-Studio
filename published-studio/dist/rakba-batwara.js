import {edges,generate,allocate,edgeId,deviation} from './rakba-geometry.js';
import {area} from './pdf-objects.js';

export {deviation};
export function batwara(g,f,mode,angle,index,value){
 if(!f||!g.ring||g.errors.length||g.rows.length<2)throw Error('Check the scale, RS outline and SS records first.');
 const targets=g.rows.map(r=>r.target),total=area(g.ring)*f;
 const proportional=weights=>weights.map(w=>total*w/weights.reduce((s,t)=>s+t,0));
 let sizes;
 if(mode==='Equal')sizes=targets.map(()=>total/targets.length);
 if(mode==='Proportional')sizes=proportional(targets);
 if(mode==='Set area'){
  if(!(value>0&&value<total))throw Error('Enter an area between zero and the measured RS area.');
  const others=targets.filter((_,i)=>i!==index);
  sizes=g.excelBalance?others.map(t=>(total-value)*t/others.reduce((a,b)=>a+b,0)):allocate(others,total-value);
  if(!sizes)throw Error('The remaining area cannot fit the other plots within the 0.99 decimal cap.');
  sizes.splice(index,0,value)
 }
 if(!g.excelBalance&&sizes?.some((s,i)=>s>targets[i]+.990000001))throw Error('This split exceeds the 0.99 decimal cap. Try a different area.');
 const blue=mode==='Closest blue';
 if(blue&&!g.rows.some(r=>r.old))throw Error('No matched blue outlines to compare.');
 const scratch={...g},list=generate(scratch,f,{sizes,angle,blue});
 if(blue&&g.rows.every(r=>r.old)){
  const reference=proportional(g.rows.map(r=>area(r.old)));
  list.push(...generate(scratch,f,{sizes:reference,angle,blue:true}))
 }
 if(!list.length)throw Error('No valid split. '+(scratch.failure||'Try another direction.'));
 const seen=new Set(),out=[];
 for(const it of list){
  const key=it.parts.map(p=>edges(p).map(([a,b])=>edgeId(a,b)).sort().join(';')).join('|');
  if(seen.has(key))continue;
  seen.add(key);
  const metric=it.metric||deviation(g,it);
  out.push({...it,metric,method:mode+' · '+it.method})
 }
 if(blue)out.sort((a,b)=>a.metric.mean-b.metric.mean||a.cost-b.cost);
 return out.slice(0,10)
}
