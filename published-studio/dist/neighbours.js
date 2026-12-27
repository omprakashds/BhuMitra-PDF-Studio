// Rebuild logical SS parcels from the same vector edges that will be committed.
// A shared RS arc is stored once. Each adjoining parcel walks its own closed loop.
import {area,validLoop,length,projectPoint,edges} from './pdf-objects.js';
import {intersection} from './linework.js';
import {inside} from './pdf-offset.js';
import {bounds} from './print-boundary.js';
import {outlines} from './mauja.js';
import {labelPoint} from './rakba-geometry.js';
import {audit} from './gis.js';
import {blueEdit,inspectJoins} from './rakba-blue.js';

const tolerance=a=>Math.max(1e-5,a*1e-9);
const near=(a,b)=>a.x<=b.x+b.width+1e-6&&b.x<=a.x+a.width+1e-6&&a.y<=b.y+b.height+1e-6&&b.y<=a.y+a.height+1e-6;
const on=(ps,p)=>edges({points:ps,closed:true}).some(([a,b])=>length(p,projectPoint(p,a,b))<1e-6);
const pointIn=(ps,p)=>inside(ps,p)&&!on(ps,p);
const overlap=(a,b)=>audit([a],b,true,true).covered;
const simple=ps=>ps.map(({x,y})=>({x,y}));

// One PDF stroke can run across several parcels. Check that the outgoing
// direction belongs to a face at this junction, even if its midpoint is far away.
function follows(ps,p,q){
 return edges({points:ps,closed:true}).some(([a,b])=>{
  if(length(p,projectPoint(p,a,b))>1e-6)return false;
  return [a,b].some(v=>{
   const t=Math.min(length(p,v),length(p,q));
   if(t<1e-6)return false;
   return length(v,projectPoint(v,p,q))<1e-6||
    length(q,projectPoint(q,p,v))<1e-6
  })
 })
}
export function reconstruct(opts,blue,ring,cells,rows,id,errors,notes,relocate){
 const held=(opts.changes.land?.held||[]).filter(h=>h.kind==='SS'&&h.group===blue.group);
 for(const h of held)if(near(bounds(h.points),bounds(ring))&&overlap(h.points,ring)>tolerance(area(h.points)))
  errors.push('SS '+h.id+' is retained. Release it before changing its boundary.');
 const repairs=inspectJoins(opts,blue.group,ring);
 for(const j of repairs)if(held.some(h=>pointIn(h.points,j.p)||on(h.points,j.p)||on(h.points,j.target)))j.blocked=true;
 if(repairs.some(r=>r.blocked))errors.push('A loose Blue end has no safe join. Check it before applying.');
 const joins=repairs.filter(r=>!r.blocked),geometry=[];
 const when=new Date().toISOString();
 const {next,junctions}=blueEdit(opts,blue.group,[{id:'Studio '+id,when,ring,parts:[ring],rows:[]}],joins,geometry);
 const boxes=[bounds(ring),...cells.map(c=>c.box)];
 const local=geometry.filter(o=>{const b=bounds(o.points);return boxes.some(box=>near(box,b))});
 const faces=outlines(local,Infinity,Infinity,true).map(f=>({...f,box:bounds(f.points),pt:labelPoint(f.points)}));
 const areaRS=area(ring),tol=tolerance(areaRS);
 const exact=faces.filter(f=>Math.abs(f.size-areaRS)<tol&&near(f.box,boxes[0])&&Math.abs(overlap(f.points,ring)-areaRS)<tol);
 if(exact.length!==1)errors.push('The retained outline did not close exactly. Check intersecting Blue lines.');
 const outside=faces.filter(f=>!exact.includes(f));
 // Face extraction alone drops dangling strokes. Check each new cut end
 // against a real exterior face, including lines without a source cell.
 for(const o of local){
  if(!o.remnant||o.closed)continue;
  for(const ps of [o.points,[...o.points].reverse()]){
   const [a,b]=ps;
   if(!on(ring,a))continue;
   if(!outside.some(f=>follows(f.points,a,b))){
    errors.push('A trimmed Blue line has no closed neighbour. Review the loose end.');
   }
  }
 }
 const neighbours=[],seen=new Set(),covered=new Set(blue.labels.filter(l=>inside(ring,l)));
 let last=0;
 for(const n of [id,...blue.labels.map(l=>l.value),...rows.map(r=>r.ss),...(opts.changes.land?.green||[]).map(g=>g.id)])
  if(/^\d+$/.test(n))last=Math.max(last,+n);
 for(const c of cells){
  const original=area(c.points),epsilon=tolerance(original),cut=overlap(c.points,ring);
  const remaining=original-cut;
  if(remaining<epsilon)continue;
  const old=blue.labels.filter(l=>pointIn(c.points,l)),number=old.map(l=>l.value).join(', ')||'?';
  const pieces=outside.filter(f=>near(c.box,f.box)&&pointIn(c.points,f.pt));
  const total=pieces.reduce((sum,f)=>sum+f.size,0);
  if(Math.abs(total-remaining)>epsilon||pieces.some(f=>!validLoop(f.points)||Math.abs(overlap(f.points,c.points)-f.size)>epsilon||overlap(f.points,ring)>epsilon)){
   errors.push('SS '+number+' would have an open edge, gap or overlap. Review its outline.');continue
  }
  // A loose divider can make two numbered parcels look like one before the cut.
  // Accept a split only when each face has its own original, unique exterior label.
  if(pieces.length>1&&old.length===pieces.length&&pieces.every(f=>old.filter(l=>pointIn(f.points,l)&&!covered.has(l)).length===1)){
   for(const f of pieces){
    const l=old.find(l=>pointIn(f.points,l));
    if(seen.has(f)||blue.labels.filter(q=>q.value===l.value).length!==1)errors.push('Check the identity of SS '+l.value+'.');
    seen.add(f);
    neighbours.push({from:l.value,id:l.value,created:false,position:{x:l.x,y:l.y},before:null,after:f.size,points:simple(f.points)})
   }
   continue
  }
  // Preserve each verified exterior piece after an operator-approved cut.
  // Only assign a new number to a genuinely unlabelled closed remainder.
  if(opts.operator&&cut>epsilon&&pieces.length&&old.length<=1&&(pieces.length>1||!old.length)&&
     pieces.every(f=>!seen.has(f)&&pointIn(f.points,f.pt)&&!blue.labels.some(l=>on(f.points,l)))&&
     Number.isSafeInteger(last+pieces.length)){
   const source=old[0],moved=relocate.has(source);
   const survivor=source&&!covered.has(source)?pieces.find(f=>pointIn(f.points,source)):null;
   const largest=pieces.reduce((a,b)=>a.size>=b.size?a:b);
   if(!source||covered.has(source)||survivor){
    for(const f of pieces){
     const keep=f===survivor,relocated=moved&&f===largest,created=!keep&&!relocated;
     seen.add(f);
     neighbours.push({from:number,id:created?String(++last):number,created,relocated,
      position:keep?{x:source.x,y:source.y}:f.pt,before:original,after:f.size,points:simple(f.points)})
    }
    errors.push('SS '+number+' would split into '+pieces.length+' remaining part(s). Check the proposed numbers.');
    continue
   }
  }
  if(pieces.length!==1){
   errors.push('SS '+number+' would split into '+pieces.length+' pieces. Review the subdivision.');continue
  }
  const f=pieces[0];
  if(seen.has(f)){errors.push('Two neighbours share the same remaining area. Review SS '+number+'.');continue}
  seen.add(f);
  if(cut<epsilon)continue;
  if(blue.labels.filter(l=>l.value===number).length!==1){
   errors.push('Check the number of the affected neighbour SS '+number+'.');continue
  }
  const labels=old.filter(l=>!covered.has(l)&&pointIn(f.points,l));
  if(old.length!==1||labels.length>1||old.some(l=>on(f.points,l))){
   errors.push('Check the label for neighbouring SS '+number+'.');continue
  }
  if(labels.length===0&&!covered.has(old[0])){errors.push('SS '+number+' would lose its label.');continue}
  const moved=relocate.has(old[0]);
  const assigned=moved?number:labels[0]?.value??String(++last);
  if(!Number.isSafeInteger(last)||!pointIn(f.points,f.pt)){errors.push('Check the new SS label position.');continue}
  neighbours.push({from:number,id:assigned,created:!labels.length&&!moved,relocated:moved,position:labels[0]?{x:labels[0].x,y:labels[0].y}:f.pt,
   before:original,after:f.size,points:simple(f.points)})
 }
 // A loose end may have prevented the original line network from forming a cell.
 // Require the repaired parcel to exist on the actual new graph.
 for(const j of joins){
  const joined=outside.filter(f=>on(f.points,j.target));
  if(!joined.length)errors.push('The proposed join leaves an open Blue line. Check the adjacent plot.');
  for(const f of joined){
   if(seen.has(f))continue;
   seen.add(f);
   const labels=blue.labels.filter(l=>pointIn(f.points,l));
   if(labels.length!==1||overlap(f.points,ring)>tolerance(f.size)){errors.push('Check the plot beside the repaired join.');continue}
   const l=labels[0];
   neighbours.push({from:l.value,id:l.value,created:false,position:{x:l.x,y:l.y},before:null,after:f.size,points:simple(f.points)})
  }
 }
 if(!cells.length&&!neighbours.length)errors.push('No closed Blue neighbours could be verified. Check the source linework.');
 if(neighbours.length&&audit(neighbours.map(f=>f.points),null,true,true).excess>tol)errors.push('Rebuilt neighbours overlap. Review the Blue boundaries.');
 if(joins.length)notes.push(joins.length+' short Blue ends joined to the RS boundary.');
 return {next,junctions,original:opts.changes,when,neighbours,joins:joins.length,after:local.map(o=>simple(o.closed?[...o.points,o.points[0]]:o.points))};
}

// A PDF path may form part of several parcels. Resolve the clicked edge on
// the current linework rather than returning a stale saved polygon or the
// smallest ring at the first segment of an unrelated part of the path.
export function neighbourRing(changes,visible,line,p){
 if(line?.type!=='line'||!changes.land?.green?.length)return null;
 let best=Infinity,hit;
 for(const [a,b] of edges(line)){
  const q=projectPoint(p,a,b),d=length(q,p);
  if(d<best){best=d;hit=q}
 }
 if(!hit)return null;
 // Select the parcel on the tapped side of a shared closed outline.
 if(line.closed&&(inside(line.points,p)||best<1e-7))return null;
 const nearby=[];
 for(const g of changes.land.green){
  if(g.group!==line.group)continue;
  for(const n of g.neighbours||[])if(on(n.points,hit))nearby.push(bounds(n.points))
 }
 if(!nearby.length)return null;
 const local=visible.filter(o=>o.type==='line'&&!o.filled&&o.group===line.group&&nearby.some(b=>near(b,bounds(o.points))));
 const faces=outlines(local,Infinity,Infinity,true).filter(f=>on(f.points,hit));
 return faces.find(f=>pointIn(f.points,p))?.points??(!line.closed&&faces.length===1?faces[0].points:null)
}

// A slight mismatch can leave an unlabelled collar or several wedges of the
// same SS parcel. Replace its perimeter only if the complete local partition
// can be proved equivalent, with exactly one surviving face per original ID.
export function refit(opts,blue,ring,id){
 const labels=blue.labels.filter(l=>pointIn(ring,l));
 if(labels.length!==1||labels[0].value!==id)return;
 const hits=blue.cells.filter(c=>pointIn(c.points,labels[0]));
 if(hits.length!==1)return;
 const old=hits[0],rs=bounds(ring),shared=overlap(old.points,ring);
 if(shared<.8*Math.max(area(old.points),area(ring)))return;
 const cells=blue.cells.filter(c=>near(c.box,old.box)||near(c.box,rs));
 const originals=cells.map(c=>c.points),tol=tolerance(area(ring));
 if(cells.length<2||audit(originals,null,true,true).excess>tol||
    audit(originals,ring,true,true).gap>tol)return;
 const ids=new Map();
 for(const c of cells){
  const ls=blue.labels.filter(l=>pointIn(c.points,l));
  if(ls.length!==1||blue.labels.filter(l=>l.value===ls[0].value).length!==1)return;
  ids.set(c,ls[0])
 }
 const land=opts.changes.land;
 if([...land?.held||[],...land?.green||[]].some(h=>h.group===blue.group&&
   (near(bounds(h.points),old.box)||near(bounds(h.points),rs))))return;
 if(blue.lines.some(o=>near(bounds(o.points),old.box)&&(o.draw?.independent||o.bends?.length||o.rakba)))return;
 const geometry=[],when=new Date().toISOString();
 const zone={id:'Studio '+id,when,ring,parts:[ring],rows:[]};
 // Clip both footprints but draw only the exact RS. The first pass discovers
 // where outside dividers used to meet the removed SS edge.
 blueEdit(opts,blue.group,[zone,{ring:old.points,parts:[]}],[],geometry);
 const bridges=[],sides=edges({points:ring,closed:true});
 for(const o of geometry){
  if(!o.remnant||o.closed)continue;
  for(const p of [o.points[0],o.points.at(-1)]){
   if(!on(old.points,p)||on(ring,p)||bridges.some(([a])=>length(a,p)<1e-6))continue;
   const center=labelPoint(ring);
   const q=sides.flatMap(([a,b])=>[projectPoint(p,a,b),intersection(p,center,a,b)])
    .filter(t=>t&&pointIn(old.points,{x:(p.x+t.x)/2,y:(p.y+t.y)/2}))
    .sort((a,b)=>length(a,p)-length(b,p))[0];
   if(!q||length(p,q)>.2*Math.min(old.box.width,old.box.height))return;
   bridges.push([p,q])
  }
 }
 geometry.length=0;
 const {next,junctions}=blueEdit(opts,blue.group,[{...zone,bridges},{ring:old.points,parts:[]}],[],geometry);
 const local=geometry.filter(o=>cells.some(c=>near(c.box,bounds(o.points))));
 const faces=outlines(local,Infinity,Infinity,true);
 const result=[],neighbours=[];
 for(const [c,l] of ids){
  const matches=faces.filter(f=>pointIn(f.points,l));
  if(matches.length!==1)return;
  const f=matches[0];
  if(result.includes(f.points)||blue.labels.filter(t=>pointIn(f.points,t)||on(f.points,t)).length!==1)return;
  result.push(f.points);
  if(c===old){
   if(Math.abs(f.size-area(ring))>tol||Math.abs(overlap(f.points,ring)-f.size)>tol)return;
   continue
  }
  const before=area(c.points),after=f.size,kept=overlap(f.points,c.points);
  if(Math.abs(before-kept-overlap(c.points,ring))>tol||
     Math.abs(after-kept-overlap(f.points,old.points))>tol)return;
  if(before+after-2*kept>tol)neighbours.push({from:l.value,id:l.value,position:{x:l.x,y:l.y},before,after,points:simple(f.points)})
 }
 const check=audit(result,null,true,true);
 if(check.excess>tol||Math.abs(check.covered-originals.reduce((sum,ps)=>sum+area(ps),0))>tol)return;
 for(const c of cells)if(audit(result,c.points,true,true).gap>tol)return;
 for(const o of local){
  if(!o.remnant||o.closed)continue;
  for(const [a,b] of edges(o)){
   if(![a,b].some(p=>on(old.points,p)||on(ring,p)))continue;
   for(const [p,q] of [[a,b],[b,a]]){
    if(!on(old.points,p)&&!on(ring,p))continue;
    if(!result.some(ps=>follows(ps,p,q)))return
   }
  }
 }
 return {next,junctions,original:opts.changes,when,neighbours,joins:bridges.length,replaced:old.points,
  after:local.map(o=>simple(o.closed?[...o.points,o.points[0]]:o.points))}
}
