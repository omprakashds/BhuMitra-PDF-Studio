import {inspect,partition,planBatch,projectBatch} from './parcel-align.js';
import {union} from './plot-union.js';
import {area,nodeId,length} from './pdf-objects.js';
import {inside} from './pdf-offset.js';

export function classify(id,red,blue){
 let r=inspect(id,red,blue);
 if(r.status==='Retain unchanged')return {...r,kind:r.status,protect:true,keep:true,high:false};
 if(r.blueLabels?.length>1&&r.status.includes('multiple blue labels')){
  const split=partition(r,blue);
  if(split)r=split
 }
 const cells=r.label?blue.cells.filter(c=>r.label.x>=c.box.x&&r.label.y>=c.box.y&&r.label.x<=c.box.x+c.box.width&&r.label.y<=c.box.y+c.box.height&&inside(c.points,r.label)):[];
 const merged=cells.length===1?red.labels.filter(p=>inside(cells[0].points,p)):[];
 if(r.blueLabels?.length>1&&!r.parts&&!r.blue){
  const children=r.blueLabels.map(p=>blue.cells.filter(c=>p.x>=c.box.x&&p.y>=c.box.y&&p.x<=c.box.x+c.box.width&&p.y<=c.box.y+c.box.height&&inside(c.points,p)));
  if(children.length<=50&&children.every(a=>a.length===1)){
   const pieces=new Set(children.map(a=>a[0]));
   if(pieces.size!==children.length)r.status='Several SS numbers share an outline';
   else{
    const ring=union([...pieces].map(c=>c.points));
    if(!ring.length)r.status='Check gap or disconnected SS outlines';
    else if([...pieces].reduce((s,c)=>s+area(c.points),0)>area(ring)*1.000001)r.status='Overlapping SS plots';
    else r.status='Check division endpoints and outer boundary'
   }
  }
 }
 if(merged.length>1&&merged.length<=50&&blue.labels.filter(p=>inside(cells[0].points,p)).length===1&&merged.every(l=>{
  const c=red.cells.filter(c=>l.x>=c.box.x&&l.y>=c.box.y&&l.x<=c.box.x+c.box.width&&l.y<=c.box.y+c.box.height&&inside(c.points,l));
  if(c.length!==1||c[0].size>=cells[0].size)return false;
  const joined=union([cells[0].points,c[0].points]);
  return joined.length&&area(joined)-cells[0].size<.25*c[0].size
 })){
  r.merges=merged.map(p=>p.value);r.blue=cells[0].points;
  r.blueLabels=blue.labels.filter(p=>inside(r.blue,p));
  r.status='Possible merger of RS '+r.merges.join(', ');delete r.moves
 }
 if(r.moves&&r.shift<1e-5){delete r.moves;r.status='Already aligned'}
 r.kind=r.merges?'Merger':r.status==='Already aligned'?'Unchanged':r.parts?'Subdivision':r.moves?'One to one':r.blueLabels?.length>1?'Check division':'Conflict';
 r.high=!!r.moves&&!r.parts&&Math.abs(r.areaChange)<=5&&r.shift<=Math.sqrt(area(r.red))*.05&&!r.adjusted?.length;
 r.protect=!!r.merges||r.kind==='Unchanged'||!!r.parts;
 return r
}
export const eligible=(r,mode)=>!!r.moves&&!r.keep&&(mode!=='Conservative'||r.high);
export function review(rows,blue,changes,vp,allowed,share){
 const selected=rows.filter(r=>r.chosen&&!r.keep&&r.moves);
 for(const r of rows)r.protect=!!(r.keep||r.skipped||r.merges||r.kind==='Unchanged'||r.parts);
 let plan=planBatch(rows,selected,blue,changes,vp,allowed,share);
 // A connected block may have one incompatible target. Retry its members
 // against the accepted draft without ever dropping a prior success.
 if(share==='guided'&&plan.issues.size>1){
  const pending=[...plan.issues.keys()],issues=new Map(plan.issues);
  let good=plan.ready.map(p=>p.original||p);
  for(const candidate of pending){
   const trial=planBatch(rows,[...good,candidate],blue,changes,vp,allowed,share);
   if(trial.issues.size)continue;
   good.push(candidate);issues.delete(candidate);plan=trial
  }
  plan.issues=issues
 }
 plan.project=projectBatch(plan.ready);
 plan.accepted=new Set(plan.ready.map(r=>r.original||r));
 if(share==='guided')plan.adjacent=adjacentAreas(blue,plan);
 return plan
}
export const category=r=>r.keep||r.kind;
export const outcome=(r,plan)=>r.keep?'Preserve SS':plan.accepted.has(r)?'Ready':plan.issues.get(r)|| (r.moves?'Unselected':r.status);
export function report(rows,plan,scale,red,blue,mode){
 const value=ps=>ps&&scale>0?+(area(ps)*scale**2).toFixed(4):null;
 const header=['RS','SS','Category','Decision','RS m²','SS before m²','SS after m²','Change m²','Note'];
 const main=[header],sub=[['RS','SS','Before m²','After m²','Change m²']],issues=[header];
 for(const r of rows){
  const before=value(r.blue),after=value(r.blue&&plan.project(r.blue));
  const data=[r.id,r.blueLabels?.map(l=>l.value).join(', ')||'',category(r),outcome(r,plan),value(r.red),before,after,before!=null?+(after-before).toFixed(4):null,r.note||''];
  main.push(data);
  if(!r.keep&&(plan.issues.has(r)||['Conflict','Merger','Check division'].includes(r.kind)))issues.push(data);
  r.parts?.forEach((ps,i)=>{
   const a=value(ps),b=value(plan.project(ps));
   sub.push([r.id,r.blueLabels[i].value,a,b,a!=null?+(b-a).toFixed(4):null])
  })
 }
 const ss=[['SS','RS candidates','Before m²','After m²','Check']];
 const links=new Map();
 for(const r of rows)for(const l of r.blueLabels||[]){
  if(!links.has(l))links.set(l,[]);
  links.get(l).push(r.id)
 }
 const counts=new Map();
 for(const l of blue.labels)counts.set(l.value,(counts.get(l.value)||0)+1);
 for(const l of blue.labels){
  const ids=links.get(l)||[];
  const cells=blue.cells.filter(c=>l.x>=c.box.x&&l.y>=c.box.y&&l.x<=c.box.x+c.box.width&&l.y<=c.box.y+c.box.height&&inside(c.points,l));
  const ps=cells.length===1?cells[0].points:null;
  ss.push([l.value,ids.join(', '),value(ps),ps?value(plan.project(ps)):null,counts.get(l.value)>1?'Duplicate SS number':!ps?'Check SS outline':!ids.length?'No RS match':ids.length>1?'Check merger':'Check map'])
 }
 return [{name:'RS to SS',rows:main},{name:'Subdivisions',rows:sub},{name:'SS inventory',rows:ss},{name:'Review',rows:issues},{name:'Summary',rows:[
 ['Mode',mode],['RS labels',red.labels.length],['SS labels',blue.labels.length],['RS numbers checked',rows.length],['Approved in draft',plan.ready.length],['Held',plan.issues.size],['Neighbours affected',plan.neighbours.join(', ')],['Metres per pixel',scale||null],['Scope','Visible vector labels on the selected page. Check calibration. Merger areas may repeat. Do not total these rows.']
 ]}]
}

// Include neighbours outside the search list as well. Use the same points
// that the PDF writer receives, including any new intermediate vertices.
function adjacentAreas(blue,plan){
 const ids=new Set(),selected=new Set(),areas=[];
 for(const r of plan.ready){
  for(const k of r.moves.keys())ids.add(k);
  for(const p of r.blueLabels||[])selected.add(p)
 }
 if(!ids.size)return areas;
 for(const c of blue.cells){
  if(!c.points.some(p=>ids.has(nodeId(p))))continue;
  const next=plan.project(c.points),box=c.box;
  if(next.length===c.points.length&&next.every((p,i)=>length(p,c.points[i])<1e-7))continue;
  const labels=blue.labels.filter(p=>p.x>=box.x&&p.x<=box.x+box.width&&p.y>=box.y&&p.y<=box.y+box.height&&inside(c.points,p));
  if(labels.some(p=>selected.has(p)))continue;
  areas.push({id:labels.map(p=>p.value).join(', '),before:area(c.points),after:area(next),check:labels.some(p=>!inside(next,p))})
 }
 return areas
}
