import {area,validLoop,length,projectPoint} from './pdf-objects.js';
import {inside} from './pdf-offset.js';
import {audit} from './gis.js';
import {bounds} from './print-boundary.js';
import {plotId} from './plot-id.js';

const round=n=>Number.isFinite(n)?+n.toFixed(5):'';
const pause=()=>new Promise(resolve=>setTimeout(resolve,0));
const meets=(a,b)=>a.x<b.x+b.width&&b.x<a.x+a.width&&a.y<b.y+b.height&&b.y<a.y+a.height;
const contains=(box,p)=>p.x>=box.x&&p.x<=box.x+box.width&&p.y>=box.y&&p.y<=box.y+box.height;

// Use the PDF coordinates before any edits, including moved or erased text.
export function originalObjects(objects,group){
 return objects.filter(o=>o.type==='text'&&!o.added||o.group===group&&o.type==='line'&&!o.source&&!o.draw)
  .map(o=>o.type==='line'?{...o,points:o.original?.length?o.original:o.points,removed:false}:
    {...o,text:o.original??o.text,points:o.originalCorners??o.points})
}

// Measure actual intersections, including disconnected pieces of concave plots.
// Shared edges alone transfer no land.
function overlap(a,b){
 if(!meets(a.box,b.box))return 0;
 const result=audit([a.points],b.points,true,true);
 if(result.invalid||!Number.isFinite(result.covered))throw Error('Invalid polygon intersection');
 return result.covered
}

const onEdge=(ring,p)=>ring.some((a,i)=>length(p,projectPoint(p,a,ring[(i+1)%ring.length]))<1e-6);
const includes=(ring,p)=>inside(ring,p)||onEdge(ring,p);
async function indexPlots(index,parents,layer,review,progress){
 let tick=performance.now();
 const used=new Set(),groups=new Map(),labels=index.labels;
 for(const [i,c] of index.cells.entries()){
  if(i%32===0&&performance.now()-tick>25){
   progress('Checking '+layer+' boundaries · '+i+' / '+index.cells.length);await pause();tick=performance.now()
  }
  const box=c.box||bounds(c.points);
  const hits=labels.filter(p=>contains(box,p)&&includes(c.points,p));
  const key=hits.map(l=>plotId(l.value)).join(', ')||'Outline '+(i+1);
  const anchor=hits[0];
  const owners=anchor?parents.filter(rs=>contains(rs.box,anchor)&&includes(rs.ring,anchor)):[];
  const valid=validLoop(c.points);
  const reason=!valid?'Invalid boundary':!hits.length?'Missing plot number':hits.length!==1?'Multiple plot numbers':
   onEdge(c.points,anchor)?'Label on a plot boundary':!owners.length?'No mapped RS contains this label':
   owners.length>1?'Multiple RS parents':onEdge(owners[0].ring,anchor)?'Label on an RS boundary':'';
  if(reason){
   const affected=parents.filter(rs=>{
    if(owners.includes(rs))return true;
    if(!meets(rs.box,box))return false;
    if(!valid)return true;
    try{return overlap({points:c.points,box},rs)>1e-7}catch{return true}
   });
   review.push([affected.map(g=>g.id).join(', '),layer,key,reason]);
   for(const g of affected)g.blocked=true
  }
  for(const h of hits)used.add(h);
  if(reason)continue;
  const rs=owners[0];
  if(!groups.has(rs))groups.set(rs,[]);
  groups.get(rs).push({id:key,points:c.points,box,size:area(c.points)})
 }
 for(const l of labels)if(!used.has(l)){
  const owners=parents.filter(rs=>contains(rs.box,l)&&includes(rs.ring,l));
  review.push([owners.map(o=>o.id).join(', '),layer,l.value,'Label without a closed boundary']);
  for(const rs of owners)rs.blocked=true
 }
 return groups
}

async function compare(rs,before,after,f){
 if(!before.length||!after.length)throw Error('No identified '+(!before.length?'previous SS':'updated KP')+' plots');
 const tolerance=.00005;
 let tick=performance.now();
 for(const [list,name] of [[before,'SS'],[after,'KP']]){
  const seen=new Set();
  for(const [i,a] of list.entries()){
   if(seen.has(a.id))throw Error('Duplicate '+name+' number '+a.id);
   seen.add(a.id);
   for(let j=0;j<i;j++)if(overlap(a,list[j])*f>tolerance)
    throw Error(name+' '+a.id+' overlaps '+name+' '+list[j].id);
   if(performance.now()-tick>16){await pause();tick=performance.now()}
  }
 }
 // Keep only measured transfers. Memory grows with adjoining plots.
 const incoming=new Map(),outgoing=new Map();
 for(const a of before){
  const parts=[];
  for(const b of after){
   const n=overlap(a,b)*f;
   if(n<=1e-10)continue;
   parts.push({id:b.id,n});
   if(!incoming.has(b.id))incoming.set(b.id,[]);
   incoming.get(b.id).push({id:a.id,n})
  }
  outgoing.set(a.id,parts);
  if(performance.now()-tick>16){await pause();tick=performance.now()}
 }
 const total=items=>items.reduce((n,p)=>n+p.n,0);
 for(const [list,map,name] of [[before,outgoing,'SS'],[after,incoming,'KP']]){
  for(const p of list){
   const missing=p.size*f-total(map.get(p.id)||[]);
   if(Math.abs(missing)>tolerance)throw Error(name+' '+p.id+' differs by '+round(Math.abs(missing))+' dec across layers. Check coverage and RS assignment.')
  }
 }
 const prior=new Map(before.map(c=>[c.id,c.size*f]));
 const current=new Map(after.map(c=>[c.id,c.size*f]));
 const sum=before.reduce((n,c)=>n+c.size*f,0);
 const difference=Number.isFinite(rs.rakba)?rs.rakba-sum:null;
 const describe=items=>items.map(x=>x.id+' ('+round(x.n)+' dec)').join('; ');
 const rows=[];
 for(const id of new Set([...current.keys(),...prior.keys()])){
  const gain=(incoming.get(id)||[]).filter(x=>x.id!==id);
  const loss=(outgoing.get(id)||[]).filter(x=>x.id!==id);
  const old=prior.get(id)??0,final=current.get(id)??0;
  if(Math.abs(old+total(gain)-total(loss)-final)>tolerance)throw Error('Area does not balance for '+id);
  // A retired number is never presented as an active KP number.
  const retired=!current.has(id);
  rows.push([rs.id,round(rs.rakba),retired?'':id,round(old),round(sum),round(difference),
   describe(gain),round(total(gain)),(retired?'SS '+id+' → KP ':'')+describe(loss),round(total(loss)),round(final)])
 }
 return rows
}

export async function adjustmentRows({previous,current,rsPlots,scale,progress=()=>{}}){
 if(!(scale>0)||!Number.isFinite(scale))throw Error('Verify the map scale before exporting the adjustment report.');
 if(!rsPlots.length)throw Error('Import and map the RS Rakba list first.');
 const f=scale*scale/40.468564224,rows=[],review=[];
 let skipped=0;
 progress('Checking plot numbers and RS boundaries…');await pause();
 const parents=rsPlots.map(({id,ring,rakba})=>({id,ring,points:ring,box:ring&&validLoop(ring)?bounds(ring):null,
  rakba:Number.isFinite(rakba)&&rakba>=0?rakba:null}));
 const valid=parents.filter(p=>p.box);
 const old=await indexPlots(previous,valid,'SS',review,progress);
 await pause();
 const now=await indexPlots(current,valid,'KP',review,progress);
 let tick=performance.now();
 for(const [i,rs] of parents.entries()){
  if(!i||performance.now()-tick>35){
   progress('Comparing RS '+rs.id+' · '+(i+1)+' / '+parents.length);await pause();tick=performance.now()
  }
  if(rs.rakba===null)review.push([rs.id,'RS','','Missing or conflicting Excel Rakba. Difference left blank.']);
  try{
   if(!rs.box)throw Error('Missing or invalid RS boundary');
   if(rs.blocked)throw Error('Check the plot numbers and boundaries listed for this RS');
   rows.push(...await compare(rs,old.get(rs)||[],now.get(rs)||[],f))
  }catch(e){
   review.push([rs.id,'RS','',e.message]);
   rows.push([rs.id,round(rs.rakba),...Array(9).fill('')]);skipped++
  }
 }
 return {rows,review,skipped}
}

export function adjustmentSheets({rows,review}){
 const sheets=[{name:'Adjustment Report',rows:[adjustmentHeadings,...rows]}];
 if(review.length)sheets.push({name:'Needs Review',rows:[['RS Plot No.','Layer','Plot or outline','Reason'],...review]});
 return sheets
}
export const adjustmentHeadings=[
 'RS Plot No.','RS Map Rakba','KP Plot No.','Previous Rakba (SS Plot)',
 'Sum of Previous Rakba of All SS Plots under the RS Plot',
 'RS Area − Sum of Previous SS Rakba','Gain From This SS Plot','Gained Area',
 'Lost To This SS Plot','Lost Area','Final Rakba (KP Plot)'
];

// Use measured Red area, independent of any worksheet, Batwara targets or drafts.
export function rsFromMap(red,scale){
 const parents=[],review=[],used=new Set(),counts=new Map(),f=scale*scale/40.468564224;
 for(const [i,cell] of red.cells.entries()){
  const box=cell.box||bounds(cell.points);
  const hits=red.labels.filter(l=>contains(box,l)&&includes(cell.points,l));
  for(const l of hits)used.add(l);
  if(hits.length!==1||onEdge(cell.points,hits[0])||!validLoop(cell.points)){
   review.push(['','RS',hits.map(l=>l.value).join(', ')||'Outline '+(i+1),'Expected one unique label inside a valid RS outline']);
   continue
  }
  const id=plotId(hits[0].value);
  parents.push({id,ring:cell.points,rakba:area(cell.points)*f});
  counts.set(id,(counts.get(id)||0)+1)
 }
 for(const l of red.labels)if(!used.has(l))review.push([l.value,'RS',l.value,'Label without a closed RS boundary']);
 for(const [id,n] of counts)if(n>1)review.push([id,'RS',id,'Duplicate RS number on '+n+' boundaries']);
 return {parents:parents.filter(p=>counts.get(p.id)===1).sort((a,b)=>a.id.localeCompare(b.id,'en',{numeric:true})),review}
}
