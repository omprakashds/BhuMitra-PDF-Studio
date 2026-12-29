import {inside} from './pdf-offset.js';

// An occupied ID is never reusable, even when it isn't evidence of the map's sequence.
const numeric=v=>/^\d+$/.test(v)&&BigInt(v)>0n;
const limits=new WeakMap();
function mapLimit(blue){
 const cached=limits.get(blue);
 if(cached&&cached.labels===blue.labels&&cached.cells===blue.cells)return cached.last;
 const labels=blue.labels.filter(l=>numeric(l.value));
 const located=labels.filter(l=>blue.cells?.some(({box:b,points})=>
  (!b||l.x>=b.x&&l.x<=b.x+b.width&&l.y>=b.y&&l.y<=b.y+b.height)&&inside(points,l)));
 const ids=[...new Set((located.length?located:labels).map(l=>BigInt(l.value)))].sort((a,b)=>a<b?-1:1);
 const tail=ids.at(-Math.ceil(ids.length/10));
 let last=0n;
 for(const n of ids){
  // Ignore a disconnected high tail (often OCR or a previous runaway allocation).
  if(last&&n-last>1000n&&n>last*4n&&(n>10000n||ids.length>=10&&n>=tail))break;
  last=n
 }
 limits.set(blue,{labels:blue.labels,cells:blue.cells,last});
 return last
}
export function ssSequence(blue,reserved=[],start=''){
 const last=mapLimit(blue),used=new Set();
 function reserve(v){if(numeric(v))used.add(String(BigInt(v)))}
 for(const l of blue.labels)reserve(l.value);
 for(const v of reserved)reserve(v);
 let cursor=numeric(start)?BigInt(start):last+1n;
 function peek(){while(used.has(String(cursor)))cursor++;return String(cursor)}
 function take(){const n=peek();reserve(n);return n}
 return {last:String(last),peek,take,reserve,used}
}
// Keep the uploaded figures intact. Only proposed boundaries use these sizes.
export function shareSizes(rows,total){
 const extra=rows.find(r=>r.surplus);
 const base=rows.filter(r=>!r.surplus),available=total-(extra?.target||0);
 const sum=rs=>rs.reduce((s,r)=>s+r.target,0);
 const own=base.filter(r=>!r.neighbor),near=base.filter(r=>r.neighbor);
 const remaining=available-sum(own);
 const keep=near.length&&remaining>1e-8&&available>=own[0]?.parent-1e-8;
 const ratio=keep?remaining/sum(near):available/sum(base);
 return rows.map(r=>r.surplus||keep&&!r.neighbor?r.target:r.target*ratio)
}
export function balance(groups,blue,choices,prior){
 const reserved=groups.flatMap(g=>g.rows.map(r=>r.ss));
 for(const old of prior.values())for(const r of old.rows)reserved.push(r.ss);
 const seq=ssSequence(blue,reserved,choices.nextSS);
 choices.sequence={last:seq.last,next:seq.peek()};
 const pending=[];
 for(const g of groups){
  g.excelBalance=true;
  if(g.errors.length||!g.available)continue;
  const parent=g.rows[0].parent,diff=g.available-parent;
  const old=prior.get(g.id),existing=old?.rows.find(r=>r.surplus);
  for(const row of g.rows.filter(r=>r.unlabelled)){
   const previous=old?.rows.find(r=>r.unlabelled&&r.row===row.row);
   pending.push({g,row,existing:previous,key:'unlabelled:'+g.id+':'+row.row})
  }
  if(old&&!existing)continue; // don't repartition already approved outlines on reload
  if(diff<.99-1e-9){
   if(existing)g.errors.push('This RS already contains a surplus plot. Check its scale and Excel Rakba before replacing it.');
   continue
  }
  pending.push({g,parent,diff,existing,key:'extra:'+g.id})
 }
 // Reuse approved numbers and reserve unfinished proposals before assigning new ones.
 const slots=new Set(),needed=pending.filter(p=>!p.existing).length;
 for(let i=BigInt(seq.peek());slots.size<needed;i++)if(!seq.used.has(String(i)))slots.add(String(i));
 for(const p of pending){
  const saved=choices[p.key];
  if(p.existing)p.ss=p.existing.ss;
  else if(slots.delete(saved)){p.ss=saved;seq.reserve(saved)}
 }
 for(const {g,parent,diff,ss,key,row} of pending){
  const number=ss||seq.take();
  choices[key]=number;
  if(row){
   row.ss=number;
   g.warnings.push('Row '+row.row+(row.duplicateOf?' repeats SS '+row.duplicateOf:' has no matched label')+'. Proposed new SS '+number+' for '+row.target+' dec. Verify this is a separate plot before approval.');
   continue
  }
  g.rows.push({rs:g.id,parent,ss:number,target:diff,surplus:true,row:null,raw:[],errors:[],options:[]});
  g.total+=diff;g.delta=g.available-g.total;
  g.warnings.push('New SS '+number+' · '+Number(diff.toFixed(5))+' dec surplus. Check its location before approval. This is a provisional map number.')
 }
}
