import {check,labelPoint} from './rakba-geometry.js';
import {area} from './pdf-objects.js';

// Minimum total absolute error on the area axis. A sorted matching never
// needs crossings. Skip surplus candidates without consuming an Excel row.
export function assign(rows,plots){
 const sort=(a,b)=>a.target-b.target;
 const a=rows.slice().sort(sort),b=plots.slice().sort(sort);
 if(!a.length||a.length>b.length)return [];
 const used=[],gap=b.length-a.length;
 let prev=new Float64Array(gap+1);
 for(const [i,r] of a.entries()){
  const take=new Uint8Array(gap+1),now=new Float64Array(gap+1);
  for(let j=0;j<=gap;j++){
   const cost=prev[j]+Math.abs(r.target-b[i+j].target);
   if(!j||cost<now[j-1]-1e-10){now[j]=cost;take[j]=1}
   else now[j]=now[j-1]
  }
  used.push(take);prev=now
 }
 let j=gap;
 return a.map((_,k)=>{
  const i=a.length-1-k;
  while(!used[i][j])j--;
  return [a[i],b[i+j]]
 })
}
export function infer(g,labels,blue,f,reserved,contains){
 const missing=g.rows.filter(r=>!r.ss);
 if(!missing.length&&!g.rows.some(r=>r.manualMatch))return;
 if(!f||missing.some(r=>!r.target))return;
 const available=[];
 for(const l of labels){
  if(!l.value||reserved.has(l.value)||labels.filter(p=>p.value===l.value).length!==1)continue;
  const cells=blue.cells.filter(c=>contains(c,l));
  if(cells.length!==1||blue.labels.some(p=>p!==l&&contains(cells[0],p)))continue;
  const target=area(cells[0].points)*f;
  if(target>0)available.push({ss:l.value,target})
 }
 // Only infer missing names from complete, non-overlapping blue coverage.
 // Partial or overlapping outlines must not be treated as extra plots.
 if(missing.length>available.length&&labels.length+missing.length-available.length===g.rows.length&&
    g.rows.every(r=>!r.errors.length&&r.target&&r.parent)){
  const b=g.box;
  const cells=blue.cells.filter(({box:c})=>c.x>=b.x-1e-7&&c.y>=b.y-1e-7&&
   c.x+c.width<=b.x+b.width+1e-7&&c.y+c.height<=b.y+b.height+1e-7);
  if(cells.length===g.rows.length){
   const bare=cells.filter(c=>!blue.labels.some(l=>contains(c,l)));
   const parts=cells.map(c=>c.points);
   if(bare.length===missing.length-available.length&&labels.every(l=>cells.filter(c=>contains(c,l)).length===1)&&
      check({ring:g.ring,rows:parts.map(p=>({target:area(p)*f})),excelBalance:true},parts,f).ok){
    for(const c of bare)available.push({old:c.points,target:area(c.points)*f,anchor:labelPoint(c.points)})
   }
  }
 }
 const oneShort=missing.length===available.length+1&&
  labels.every(l=>g.rows.some(r=>r.ss===l.value)||available.some(x=>x.ss===l.value))&&
  g.rows.every(r=>!r.errors.length&&r.target&&r.parent);
 if(available.length<missing.length&&!oneShort){
  g.errors.push('Too few distinct blue plots. Enter the missing SS numbers or check the blue layer.');
  return
 }
 const pairs=oneShort?assign(available,missing).map(([p,r])=>[r,p]):assign(missing,available);
 if(oneShort){
  const unmatched=missing.find(r=>!pairs.some(([row])=>row===r));
  unmatched.unlabelled=true
 }
 for(const [r,p] of pairs){
  if(p.old){
   r.unlabelled=true;r.old=p.old;r.anchor=p.anchor;r.before=p.target;
   g.warnings.push('Row '+r.row+' matches an unnumbered blue outline by area. Check the proposed number and location.');
   continue
  }
  r.ss=p.ss;r.inferred=true;r.before=p.target;
  r.similar=available.filter(x=>x.ss&&x!==p&&Math.abs(Math.abs(x.target-r.target)-Math.abs(p.target-r.target))<=Math.max(.005,.001*r.target)).map(x=>x.ss);
  if(r.similar.length)g.warnings.push('Similar areas for SS '+[p.ss,...r.similar].join(', ')+'. Verify locations or enter the correct SS number.')
 }
 // Retain all nearby plots in the review so an incomplete worksheet cannot
 // silently absorb them into the selected child.
 for(const p of available)if(p.ss&&!g.rows.some(r=>r.ss===p.ss)){
  g.rows.push({...p,rs:g.id,parent:g.rows[0].parent,neighbor:true,row:null,errors:[],raw:[]})
 }
 if(g.rows.some(r=>r.neighbor))g.warnings.push('Review adjoining plots too. Their targets use measured blue areas.')
}
