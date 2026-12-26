// Work on editable Plots, keeping both source layers intact. One map update
// per approval so Undo also restores the neighbouring sides in one step.
export function planPlots(plots,updates,newId){
 const next=plots.slice(),focus=[],used=new Set();
 for(const group of updates){
  const keys=new Set(group.rows.map(r=>r.ss));
  const prior=plots.filter(p=>p.rakba?.project===group.project&&p.rakba.rs===group.id);
  if(prior.some(p=>!keys.has(p.rakba.ss)))throw Error('RS '+group.id+' already has a different set of approved plots. Review those plots on the map first.');
  group.rows.forEach((r,i)=>{
   const points=group.parts[i].map(({x,y})=>({x,y}));
   const matches=prior.filter(p=>p.rakba.ss===r.ss),old=matches[0];
   if(matches.length>1)throw Error('Review duplicate workspace copies of SS '+r.ss);
   if(old&&old.locked)throw Error('Unlock SS '+r.ss+' in Plots before replacing it.');
   if(old&&JSON.stringify(old.points.map(({x,y})=>({x,y})))!==old.rakba.reference)throw Error('SS '+r.ss+' has manual changes. Keep a copy or remove it from Plots before replacing it.');
   const id=old?.id||newId();
   if(used.has(id))throw Error('Duplicate workspace plot');
   used.add(id);
   const rakba={project:group.project,rs:group.id,ss:r.ss,when:group.when,row:r.row,source:r.source,target:r.target,reference:JSON.stringify(points)};
   const plot={...old,id,name:old?.name||'SS '+r.ss+' · RS '+group.id,points,color:'#008369',region:null,
    notes:old?.notes||[r.source,r.row?'Excel row '+r.row:'Adjoining plot',r.target+' decimal'].join(' · '),rakba};
   if(old)next[next.indexOf(old)]=plot;else next.push(plot);
   focus.push(plot)
  })
 }
 return {next,focus}
}

// Only retire previous Excel overlays for the exact approved parents.
export function legacyOverlay(p,u){
 if(p.rakba)return p.rakba.project===u.project&&p.rakba.rs===u.id&&p.rakba.when===u.when;
 if(p.color?.toLowerCase()!=='#008369'||!/^.+ · (Excel row \d+|Adjoining plot) · .+ decimal$/.test(p.notes||''))return false;
 return u.rows.some((r,i)=>p.name==='SS '+r.ss+' · RS '+u.id&&p.points.length===u.parts[i].length&&
  p.points.every((v,k)=>Math.hypot(v.x-u.parts[i][k].x,v.y-u.parts[i][k].y)<1e-5))
}
export function retiredPlots(plots,updates,versions=[]){
 const remove=new Set();
 for(const p of plots){
  const r=p.rakba;
  if(!r){
   if([...versions,...updates].some(v=>updates.some(u=>u.project===v.project&&u.id===v.id)&&legacyOverlay(p,v))){
    if(p.locked)throw Error('Unlock '+p.name+' before converting.');
    remove.add(p.id)
   }
   continue
  }
  if(!updates.some(u=>u.project===r.project&&u.id===r.rs))continue;
  if(p.locked||JSON.stringify(p.points.map(({x,y})=>({x,y})))!==r.reference)
   throw Error('SS '+r.ss+' is locked or manually edited. Review the existing green plot before converting.');
  remove.add(p.id)
 }
 return remove
}
