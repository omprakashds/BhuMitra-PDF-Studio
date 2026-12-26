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
 let high=0n;
 const used=new Set();
 function reserve(value){
  if(!/^\d+$/.test(value))return;
  const num=BigInt(value);
  used.add(String(num));if(num>high)high=num
 }
 for(const l of blue.labels)reserve(l.value);
 for(const g of groups)for(const r of g.rows)reserve(r.ss);
 for(const old of prior.values())for(const r of old.rows)reserve(r.ss);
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
 for(const p of pending){
  const saved=choices[p.key];
  if(p.existing)p.ss=p.existing.ss;
  else if(saved&&/^\d+$/.test(saved)&&!used.has(String(BigInt(saved)))){p.ss=saved;reserve(saved)}
 }
 for(const {g,parent,diff,ss,key,row} of pending){
  const number=ss||String(++high);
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
