import {area,validLoop,projectPoint,length,edges} from './pdf-objects.js';
import {inside} from './pdf-offset.js';
import {intersection} from './linework.js';
import {edges as sides,labelPoint} from './rakba-geometry.js';
import {audit} from './gis.js';
import {union} from './plot-union.js';
import {blueEdit,previewTrim} from './rakba-blue.js';
import {bounds} from './print-boundary.js';
import {reconstruct,refit} from './neighbours.js';
import {outlines} from './mauja.js';
const eq=(a,b)=>a===b||JSON.stringify(a)===JSON.stringify(b);
const xy=ps=>ps.map(({x,y})=>({x,y}));
const on=(p,ring)=>sides(ring).some(([a,b])=>length(p,projectPoint(p,a,b))<1e-6);
const near=(a,b)=>a.x<=b.x+b.width&&b.x<=a.x+a.width&&a.y<=b.y+b.height&&b.y<=a.y+a.height;
export const state=c=>({held:[],green:[],...c?.land});
const fail=m=>{throw Error(m)};
export function source(layer,id,kind){
 const ls=layer.labels.filter(l=>l.value===id);
 if(ls.length!==1)fail(kind+' '+id+' · '+(ls.length?'duplicate labels':'no label found'));
 const label=ls[0],hits=layer.cells.filter(c=>inside(c.points,label));
 if(hits.length!==1||on(label,hits[0].points))fail(kind+' '+id+' · check the closed outline');
 const ring=hits[0].points;
 if(!validLoop(ring)||layer.labels.some(l=>l!==label&&inside(ring,l)))fail(kind+' '+id+' · ambiguous boundary or multiple labels');
 return {kind,id,group:layer.group,points:xy(ring),label,area:area(ring)}
}
export function retain(c,plots,release=false){
 const land=state(c),same=p=>plots.some(q=>p.group===q.group&&p.kind===q.kind&&p.id===q.id);
 const changed=release?land.held.filter(same):plots.filter(p=>!land.held.some(q=>q.group===p.group&&q.kind===p.kind&&q.id===p.id));
 if(!changed.length)fail(release?'No matching retained plots.':'Already retained.');
 land.held=release?land.held.filter(p=>!same(p)):[...land.held,...structuredClone(changed)];
 land.green=release?land.green.filter(p=>!p.linked||!same(p)):[...land.green,...structuredClone(changed).map(p=>({...p,linked:true}))];
 return {...c,land}
}
export function restore(current,next){
 const legacy=current.land?.events;
 return legacy?.length?{...next,land:{...state(next),events:legacy}}:next
}
export function protectedPath(bm,group,points){
 return bm.changes?.land?.held?.some(h=>h.group===group&&(points.some(p=>inside(h.points,p)||on(p,h.points))||edges({points,closed:false}).some(([a,b])=>sides(h.points).some(([u,v])=>intersection(a,b,u,v)))))
}
export function touchesHeld(c,next,objects){
 const {held}=state(c);
 if(!held.length)return false;
 const updates=new Map([...(next.copies||[]),...(next.labels||[])].map(o=>[o.key,o]));
 const old=new Map([...(c.copies||[]),...(c.labels||[])].map(o=>[o.key,o]));
 for(const h of held){
  const ring=h.points;
  const touches=p=>p&&Number.isFinite(p.x)&&(inside(ring,p)||on(p,ring));
  const crosses=o=>o.points?.some(touches)||edges(o).some(([a,b])=>sides(ring).some(([u,v])=>intersection(a,b,u,v)));
  for(const o of objects){
   if(eq(c[o.key],next[o.key])&&eq(old.get(o.key),updates.get(o.key)))continue;
   if(h.label.keys?.includes(o.key))return true;
   if(o.group!==h.group)continue;
   if(o.type==='line'&&crosses(o)||o.type==='text'&&o.points.some(touches))return true;
   if(o.type==='line'&&next[o.key]&&o.m){
    const m=o.m;
    if(crosses({...o,points:o.points.map(p=>{
     const q=next[o.key][p.at];
     return q?{x:m.a*q.x+m.c*q.y+m.e,y:m.b*q.x+m.d*q.y+m.f}:p
    })}))return true
   }
  }
  for(const [key,o] of updates)if(!eq(o,old.get(key))&&(o.group===h.group&&touches(o)||o.draw?.group===h.group&&crosses(o)))return true
 }
 return false
}
export function mergeRing(plots){
 if(plots.length<2)fail('Select at least two adjacent plots.');
 const ps=plots.map(p=>p.points),ring=union(ps);
 if(!ring.length||Math.abs(area(ring)-ps.reduce((n,p)=>n+area(p),0))>1e-5)fail('Select connected plots with a shared side and no holes or overlaps.');
 return ring
}
export function numbering(labels,covered,protectedIds=new Set()){
 const ids=covered.map(l=>l.value).sort((a,b)=>+a-+b);
 if(!ids.length)fail('The outline contains no SS label. Adjust the boundary.');
 const errors=[],moves=[],nums=labels.map(l=>l.value).filter(id=>/^\d+$/.test(id));
 const count=new Map();for(const id of nums)count.set(+id,(count.get(+id)||0)+1);
 const end=nums.slice().sort((a,b)=>+b-+a).slice(0,ids.length-1);
 const displaced=ids.slice(1).filter(n=>!end.includes(n)),tail=end.filter(n=>!ids.includes(n)).reverse();
 for(const id of [...ids,...tail]){
  if(!/^\d+$/.test(id)||!Number.isSafeInteger(+id)||count.get(+id)!==1)errors.push('Ambiguous or duplicate SS '+id)
 }
 // A displaced number already at the end just retires. Never move a lower ID up.
 for(let i=0;i<displaced.length;i++){
  const to=displaced[i],from=tail[i];
  if(!from||+from<=+to){errors.push('No eligible tail plot for SS '+to);continue}
  if(protectedIds.has(from))errors.push('Tail SS '+from+' is retained or already linked. Review its identity first.');
  moves.push({from,to})
 }
 return {ids,id:ids[0],moves,errors}
}
export function rsGroups(rows){
 const groups=new Map();
 for(const r of rows){
  if(!r.rs||!r.ss||r.inferred||r.ss==='#check')continue;
  if(!groups.has(r.ss))groups.set(r.ss,new Set());
  groups.get(r.ss).add(r.rs)
 }
 return new Map([...groups].filter(([,ids])=>ids.size>1).map(([id,ids])=>[id,[...ids]]))
}
export function mergeRS(opts,blue,plots,rows=[]){
 const rs=plots.map(p=>p.id);
 if(plots.length<2||new Set(rs).size!==plots.length||plots.some(p=>p.kind!=='RS'||p.group!==plots[0].group))fail('Enter two or more different RS numbers from one Red layer.');
 const ring=mergeRing(plots);
 const selected=rows.filter(r=>rs.includes(r.rs));
 const number=r=>r.inferred?'':r.ss;
 const stated=[...new Set(selected.map(number).filter(Boolean))];
 const covered=blue.labels.filter(l=>inside(ring,l)).map(l=>l.value).sort((a,b)=>+a-+b);
 const problems=[];
 if(stated.length>1&&!stated.every(id=>covered.includes(id)))problems.push('These rows point to different SS plots outside the merge. Check the Excel links.');
 const targetID=stated.length===1?stated[0]:null;
 const used=[...blue.labels.map(l=>l.value),...rows.map(r=>r.ss)].filter(n=>/^\d+$/.test(n));
 const newId=targetID||String(used.reduce((n,v)=>Math.max(n,+v),0)+1);
 if(!covered.length&&(!/^\d+$/.test(newId)||!Number.isSafeInteger(+newId)||blue.labels.some(l=>+l.value===+newId)))fail('SS '+newId+' is already elsewhere or invalid. Check the Excel number.');
 if(covered.length&&targetID&&targetID!==covered[0])problems.push('Excel specifies SS '+targetID+' but the lowest covered number is '+covered[0]+'. Check the plot identities first.');
 const parent={kind:'RS',id:rs.join(', '),points:ring,rsPlots:plots.map(({id,group,points})=>({id,group,points}))};
 const p=plan({...opts,newId,allRows:rows,excel:null,trace:true},blue,ring,[],parent);
 const previous=state(opts.changes).green.filter(g=>!g.linked&&g.group===blue.group);
 if(previous.some(g=>g.rsPlots?.some(q=>q.group===plots[0].group&&rs.includes(q.id))||g.id===p.id))problems.push('This result is already in the working map. Undo the previous merge before replacing it.');
 const linked=rows.filter(r=>rs.includes(r.rs)||p.ids.includes(number(r))||number(r)===p.id||p.moves.some(m=>m.from===number(r)));
 p.links=linked.map(r=>{
  if(rs.includes(r.rs))return {...r,to:p.id,role:'Merge'};
  const move=p.moves.find(m=>m.from===number(r));
  if(!move||r.errors?.length||!r.target||linked.filter(x=>number(x)===number(r)).length>1)problems.push('Review the linked SS '+r.ss+' in Excel row '+r.row+'.');
  return {...r,to:move?.to||null,role:move?'Renumber':'Check'}
 });
 if(opts.excel||selected.length){
  if(rs.some(id=>selected.filter(r=>r.rs===id).length!==1))problems.push('Each selected RS needs one Excel row. Check missing or repeated rows.');
  if(selected.some(r=>!r.target||!r.parent||r.errors?.some(e=>e!=='SS under multiple parents')))problems.push('Check missing or inconsistent Rakba records.');
  if(!p.actual)problems.push('Set the map scale to compare the combined area.');
  const sum=selected.reduce((a,r)=>a+(r.target||0),0);
  const repeated=selected.length>1&&targetID&&selected.every(r=>number(r)===targetID&&r.target===selected[0].target);
  p.targets=repeated?[sum,selected[0].target]:[sum];
  p.target=sum;p.discrepancy=p.actual&&Math.abs(p.actual-sum)>.01?p.actual-sum:0;
 }
 p.errors=[...new Set([...p.errors,...problems])];
 return p
}
export function plan(opts,blue,ring,rows=[],parent){
 if(!validLoop(ring))fail('Close a simple boundary without crossings.');
 const land=state(opts.changes),covered=blue.labels.filter(l=>inside(ring,l));
 // A label covered by the RS outline can still belong to land outside it.
 // Keep the lowest number on RS and reposition other surviving SS labels.
 const relocate=new Set();
 if(parent?.kind==='RS'&&covered.length>1){
  const first=covered.slice().sort((a,b)=>+a.value-+b.value)[0];
  for(const l of covered){
   if(l===first)continue;
   const cell=blue.cells.find(c=>inside(c.points,l));
   if(cell&&audit([cell.points],ring,true,true).beyond>Math.max(1e-5,area(cell.points)*1e-9))relocate.add(l)
  }
 }
 const protectedIds=new Set([...land.held.filter(h=>h.kind==='SS').map(h=>h.id),...land.green.flatMap(g=>g.linked?[]:[g.id,...g.moves.map(m=>m.to)])]);
 const {ids,id,moves,errors}=!covered.length&&parent?.rsPlots&&opts.newId?{ids:[],id:opts.newId,moves:[],errors:[]}:numbering(blue.labels,covered.filter(l=>!relocate.has(l)),protectedIds);
 for(const l of relocate){
  if(protectedIds.has(l.value)||!l.keys?.length||l.keys.some(k=>opts.bm.styles?.[k.split('/')[1]]?.lock))
   errors.push('Check the protected label SS '+l.value+' before moving it.')
 }
 const trace=!!opts.trace&&parent?.kind==='RS'&&eq(xy(parent.points),xy(ring));
 const keepLabel=trace&&ids.length===1;
 const notes=[],coverage=trace?notes:errors;
 const box=bounds(ring),cells=blue.cells.filter(c=>near(box,c.box)&&(!trace||previewTrim({points:c.points,closed:true},ring)||inside(c.points,ring[0])));
 if(!cells.length)coverage.push('No closed SS geometry found.');
 let check;
 try{check=audit(cells.map(c=>c.points),ring,true)}catch(e){if(!trace)throw e;notes.push(e.message);check={}}
 if(check.gap>1e-5||check.overlap>1e-5||check.invalid)coverage.push('Check coverage inside the outline · gap '+check.gap.toFixed(3)+' · overlap '+check.overlap.toFixed(3)+' px²');
 if(blue.labels.some(l=>on(l,ring)))errors.push('A label falls on the new boundary.');
 const sources=[],tails=[];
 for(const n of [...ids,...moves.map(m=>m.from)])try{
  const p=source(blue,n,'SS');(ids.includes(n)?sources:tails).push(p)
 }catch(e){
  const label=covered.find(l=>l.value===n);
  if(trace&&label){sources.push({id:n,kind:'SS',group:blue.group,label,points:null});notes.push(e.message)}
  else errors.push(e.message)
 }
 const before=[],after=[],trimmed=[],nearby=new Set();
 for(const o of blue.lines){
  if(!near(box,bounds(o.points)))continue;
  const kept=previewTrim(o,ring);
  const ps=xy(o.points);if(o.closed)ps.push(ps[0]);before.push(ps);
  if(kept){trimmed.push(ps);after.push(...kept.map(xy))}else after.push(ps)
 }
 // Reconstruct only the local faces, including every affected neighbour's outer sides.
 let staged;
 if(parent?.kind==='RS'&&!blue.locked){
  try{
   const issues=[];
   staged=reconstruct(opts,blue,ring,cells,opts.allRows||rows,id,issues,notes,relocate);
   if(keepLabel&&!relocate.size&&!errors.length&&(issues.length||staged.neighbours.some(n=>n.created&&n.from===id))&&
      issues.every(m=>m.startsWith('SS '+id+' would have an open edge')||m.startsWith('SS '+id+' would split into'))){
    const replacement=refit(opts,blue,ring,id);
    if(replacement){
     staged=replacement;
     trimmed.push(xy([...staged.replaced,staged.replaced[0]]));
     issues.length=0
    }
   }
   errors.push(...issues);
   if(staged.neighbours.filter(n=>n.relocated).length!==relocate.size)errors.push("Check displaced SS labels before applying.");
   for(const n of staged.neighbours)nearby.add(n.id);
   if(nearby.size){
    const boxes=staged.neighbours.map(n=>bounds(n.points));
    for(const o of blue.lines){
     const b=bounds(o.points);
     if(near(box,b)||!boxes.some(a=>near(a,b)))continue;
     before.push(xy(o.closed?[...o.points,o.points[0]]:o.points))
    }
   }
   if(staged.neighbours.some(n=>moves.some(m=>m.from===n.from||m.to===n.from)))
    errors.push('A remaining neighbour is also being renumbered. Review its identity.');
  }catch(e){errors.push('Neighbour review · '+e.message)}
 }else{
 const rem=[];
 for(const c of cells){
  const labels=blue.labels.filter(l=>inside(c.points,l)&&!covered.includes(l));
  labels.forEach(l=>nearby.add(l.value));
  const rest=previewTrim({closed:true,points:c.points},ring);
  for(const points of rest??[[...c.points,c.points[0]]])rem.push({type:'line',points,closed:false})
 }
 const faces=outlines([...rem,{type:'line',points:ring,closed:true}],opts.vp.width,opts.vp.height,true);
 const outside=faces.filter(c=>!inside(ring,labelPoint(c.points)));
 for(const c of outside){
  const pt=labelPoint(c.points);
  if(!cells.some(x=>inside(x.points,pt)))continue;
  const ls=blue.labels.filter(l=>!covered.includes(l)&&inside(c.points,l));
  if(ls.length!==1)coverage.push('A remaining neighbour has '+ls.length+' labels. Adjust the outline or merge complete plots.')
 }
 }
 // Keep adjacent rows visible without marking their RS owners as consolidated.
 const adjacentRows=(opts.allRows||rows).filter(r=>staged?.neighbours.some(n=>n.from===r.ss&&!n.created)).map(r=>({...r,role:'Neighbour',to:r.ss}));
 const links=rows.filter(r=>ids.includes(r.ss)||moves.some(m=>m.from===r.ss)||parent&&r.rs===parent.id).map(r=>({...r,to:ids.includes(r.ss)?id:moves.find(m=>m.from===r.ss)?.to||r.ss||null,role:ids.includes(r.ss)?'Consolidate':moves.some(m=>m.from===r.ss)?'Renumber':r.ss?'Keep':'Unmatched'}));
 if(trace)for(const l of links){
  if(!l.ss||l.inferred){l.role='Unmatched';l.to=null}
  else if(keepLabel){l.role='Keep';l.to=l.ss}
 }
 const linked=links.filter(r=>r.role==='Consolidate');
 if(links.some(r=>r.role==='Unmatched'?!trace:r.role!=='Keep'&&(r.errors?.length||!r.target||r.inferred||links.filter(q=>q.ss===r.ss).length>1)))errors.push('Resolve ambiguous, duplicate or incomplete Excel links before applying.');
 const target=linked.reduce((n,r)=>n+(r.target||0),0),actual=opts.factor?area(ring)*opts.factor:null;
 if(linked.length&&(!actual||linked.length!==ids.length))errors.push('Manual review required · verify the scale and missing Excel relationships.');
 const discrepancy=linked.length&&actual&&Math.abs(actual-target)>.01?actual-target:0;
 if(opts.excel&&!trace&&!linked.length)errors.push('No matching Excel SS records. Resolve the row links first.');
 if(opts.excel&&new Set(linked.map(l=>l.rs)).size>1)errors.push('Multiple Excel RS parents. Review the parent relationship first.');
 if(parent&&linked.some(r=>r.rs!==parent.id))errors.push('The covered records belong to a different RS. Check parent relationships.');
 if(!keepLabel&&land.green.some(g=>!g.linked&&g.group===blue.group&&[g.id,...g.moves.map(m=>m.to)].some(n=>ids.includes(n))))errors.push('An earlier consolidation already links these numbers. Review or undo it first.');
 for(const item of [...sources,...tails]){
  if(tails.includes(item)&&near(bounds(item.points),box)&&audit([item.points],ring,true).covered>1e-6)errors.push('Tail SS '+item.id+' is also being trimmed. Review its identity.');
  if(keepLabel)continue;
  if(!item.label.keys?.length)errors.push('Cannot locate source label '+item.id);
  if(item.label.keys?.some(k=>opts.bm.styles?.[k.split('/')[1]]?.lock))errors.push('A label layer is locked.');
 }
 if(!keepLabel&&(!inside(ring,labelPoint(ring))||on(labelPoint(ring),ring)))errors.push('No safe label position. Adjust the outline.');
 if(!keepLabel&&sources.some(p=>p.label.keys?.some(k=>opts.changes.labels?.some(l=>l.key===k&&l.surplusProject)))&& !rows.length)errors.push('Open Excel Mapping to verify linked surplus plots.');
 if(blue.locked)errors.push('Unlock the Blue layer to apply this change.');
 const affected=land.held.filter(h=>h.kind==='SS'&&ids.includes(h.id));
 return {trace,adjacentRows,relocate:[...relocate],staged,neighbours:staged?.neighbours||[],keepLabel,notes:[...new Set(notes)],ring:xy(ring),group:blue.group,id,ids,moves,errors:[...new Set(errors)],sources,tails,before,after:staged?.after||after,trimmed,nearby:[...nearby],links,target,actual,parent,affected,discrepancy}
}
export function applyPlan(opts,p){
 if(p.targets?.length>1&&!p.targetChosen)fail('Choose how Excel records the combined Rakba.');
 if(p.discrepancy&&!p.reviewed)fail('Review the measured area against Excel first.');
 if(p.errors.length)fail(p.errors[0]);
 const {ring,group,id,moves,sources,tails}=p,when=p.staged?.when||new Date().toISOString();
 if(p.staged&&p.staged.original!==opts.changes)fail("The map changed. Review the RS outline again.");
 if(opts.bm.styles?.[group]?.lock)fail("Unlock the Blue layer first.");
 const {next}=p.staged?{next:{...p.staged.next}}:blueEdit(opts,group,[{id:'Studio '+id,when,ring,parts:[ring],rows:[]}]);
 if(!p.keepLabel||p.relocate.length||p.neighbours.some(n=>n.created)){
 const hide=p.keepLabel?new Set():new Set([...sources,...tails].flatMap(x=>x.label.keys));
 for(const l of p.relocate)for(const key of l.keys)hide.add(key);
 next.labels=(next.labels||[]).filter(l=>!hide.has(l.key));
 for(const key of hide)if(!opts.changes.labels?.some(l=>l.key===key))next[key]={x:0,y:0,text:''};
 const add=(text,point,ps)=>{
  const inset=Math.min(...sides(ps).map(([a,b])=>length(point,projectPoint(point,a,b))));
  const size=Math.min(8,1.65*inset/((opts.bm.scale||1)*(opts.page?.userUnit||1)*Math.hypot(.66*text.length,1.1)));
  next.labels.push({key:'label/'+crypto.randomUUID(),x:point.x,y:point.y,text,group,size,angle:0,color:'#2255bb',align:'center'})
 };
 if(!p.keepLabel)add(id,labelPoint(ring),ring);
 for(const n of p.neighbours)if(n.created||n.relocated)add(n.id,n.position,n.points);
 for(const m of moves){const t=tails.find(t=>t.id===m.from);add(m.to,t.label,t.points)}
 }
 const land=state(opts.changes),result={id,group,kind:'SS',points:ring,neighbours:p.neighbours,adjacentRows:p.adjacentRows,moves,parents:p.ids,rsPlots:p.parent?.rsPlots,target:p.target,links:p.links,when};
 land.green=[...land.green,result];
 return {...next,land}
}
