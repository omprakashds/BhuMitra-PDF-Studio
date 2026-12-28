import {area} from './pdf-objects.js';
import {inside} from './pdf-offset.js';
import {overlaps} from './rakba-geometry.js';
import {union} from './plot-union.js';

const round=n=>Number.isFinite(n)?+n.toFixed(5):'';
const centre=points=>points.reduce((p,q)=>({x:p.x+q.x/points.length,y:p.y+q.y/points.length}),{x:0,y:0});

function overlapArea(a,b){
 const ap=a.points||a,bp=b.points||b,ab=a.box,bb=b.box;
 if(ab&&bb&&(ab.x>bb.x+bb.width||bb.x>ab.x+ab.width||ab.y>bb.y+bb.height||bb.y>ab.y+ab.height))return 0;
 if(!overlaps(ap,bp))return 0;
 const whole=union([ap,bp]);
 if(!whole.length)throw Error('A plot overlap could not be measured as one clean boundary. Check the SS/KP outlines.');
 const n=area(ap)+area(bp)-area(whole);
 if(!Number.isFinite(n)||n<-.000001)throw Error('A plot overlap produced an invalid area. Check the SS/KP outlines.');
 return Math.max(0,n)
}

function identify(index,rsPlots){
 return index.cells.map(cell=>{
  const labels=index.labels.filter(label=>{
   const box=cell.box;
   return (!box||label.x>=box.x&&label.x<=box.x+box.width&&label.y>=box.y&&label.y<=box.y+box.height)&&inside(cell.points,label)
  });
  const id=labels.length===1?labels[0].value:null;
  const anchor=labels.length===1?labels[0]:centre(cell.points);
  const owners=rsPlots.filter(rs=>inside(rs.ring,anchor));
  return {...cell,id,owner:owners.length===1?owners[0].id:null,unresolved:labels.length!==1||owners.length!==1}
 })
}

export async function adjustmentRows({previous,current,rsPlots,scale,progress=()=>{}}){
 if(!(scale>0)||!Number.isFinite(scale))throw Error('Verify the map scale before exporting the adjustment report.');
 if(!rsPlots.length)throw Error('No mapped RS plots are ready. Import and map the RS Rakba list first.');
 if(rsPlots.some(rs=>!rs.ring?.length||!Number.isFinite(rs.rakba)||rs.rakba<0))
  throw Error('Each mapped RS plot needs a usable boundary and RS Map Rakba.');
 const f=scale*scale/40.468564224;
 progress('Reading plot labels and boundaries…');
 await new Promise(resolve=>setTimeout(resolve,0));
 const old=identify(previous,rsPlots),now=identify(current,rsPlots);
 const rows=[];
 for(const rs of rsPlots){
  progress('Comparing SS and KP polygons under RS '+rs.id+'…');
  await new Promise(resolve=>setTimeout(resolve,0));
  const before=old.filter(c=>c.owner===rs.id),after=now.filter(c=>c.owner===rs.id);
  if(!before.length||!after.length)throw Error('RS '+rs.id+' needs at least one identified plot in both SS layers.');
  if([...before,...after].some(c=>c.unresolved))throw Error('RS '+rs.id+' has an SS/KP boundary without one clear plot label or RS parent. Add or correct the labels, then recalculate.');
  for(const list of [before,after]){
   const seen=new Set();
   for(const c of list){
    if(seen.has(c.id))throw Error('RS '+rs.id+' contains duplicate plot label '+c.id+'. Resolve the duplicate before exporting.');
    seen.add(c.id)
   }
  }
  const tolerance=Math.max(.00005,Math.max(...[...before,...after].map(c=>area(c.points)*f))*0.0000001);
  const transfer=new Map(before.map(a=>[a,new Map()]));
  const oldSums=new Map(before.map(c=>[c,0])),newSums=new Map(after.map(c=>[c,0]));
  let compared=0;
  for(const a of before)for(const b of after){
   const n=overlapArea(a,b)*f;
   if(n>tolerance){transfer.get(a).set(b,n);oldSums.set(a,oldSums.get(a)+n);newSums.set(b,newSums.get(b)+n)}
   if(++compared%100===0)await new Promise(resolve=>setTimeout(resolve,0));
  }
  for(const c of before)if(Math.abs(oldSums.get(c)-area(c.points)*f)>tolerance)
   throw Error('RS '+rs.id+' previous SS plot '+c.id+' is not fully covered by the updated KP layer. Check for gaps, overlaps or missing plots.');
  for(const c of after)if(Math.abs(newSums.get(c)-area(c.points)*f)>tolerance)
   throw Error('RS '+rs.id+' KP plot '+c.id+' is not fully covered by the previous SS layer. Check for new area, gaps or overlaps.');
  let checked=0;
  for(const list of [before,after])for(let i=0;i<list.length;i++)for(let j=i+1;j<list.length;j++){
   if(overlapArea(list[i],list[j])*f>tolerance)
    throw Error('RS '+rs.id+' has overlapping parcels within one layer. Resolve the overlap before exporting.');
   if(++checked%100===0)await new Promise(resolve=>setTimeout(resolve,0));
  }

  const beforeById=new Map(before.map(c=>[c.id,c])),afterById=new Map(after.map(c=>[c.id,c]));
  const previousTotal=before.reduce((n,c)=>n+area(c.points)*f,0),difference=rs.rakba-previousTotal;
  const label=(id,n)=>id+' ('+round(n)+' dec)';
  for(const kp of after){
   const prior=beforeById.get(kp.id),incoming=[];
   for(const source of before){
    const n=transfer.get(source).get(kp)||0;
    if(n>tolerance&&source.id!==kp.id)incoming.push({id:source.id,n})
   }
   const outgoing=[];
   if(prior)for(const destination of after){
    const n=transfer.get(prior).get(destination)||0;
    if(n>tolerance&&destination.id!==prior.id)outgoing.push({id:destination.id,n})
   }
   const gained=incoming.reduce((n,x)=>n+x.n,0),lost=outgoing.reduce((n,x)=>n+x.n,0);
   if(Math.abs((prior?area(prior.points)*f:0)+gained-lost-area(kp.points)*f)>tolerance)
    throw Error('RS '+rs.id+' KP plot '+kp.id+' does not balance by previous area plus gains minus losses. Check plot identities and coverage.');
   rows.push([rs.id,round(rs.rakba),kp.id,prior?round(area(prior.points)*f):'',round(previousTotal),round(difference),incoming.map(x=>label(x.id,x.n)).join('; '),round(gained),outgoing.map(x=>label(x.id,x.n)).join('; '),round(lost),round(area(kp.points)*f)])
  }
  for(const prior of before)if(!afterById.has(prior.id)){
   const outgoing=[];
   for(const destination of after){const n=transfer.get(prior).get(destination)||0;if(n>tolerance)outgoing.push({id:destination.id,n})}
   rows.push([rs.id,round(rs.rakba),'',round(area(prior.points)*f),round(previousTotal),round(difference),'',0,outgoing.map(x=>label(x.id,x.n)).join('; '),round(outgoing.reduce((n,x)=>n+x.n,0)),''])
  }
 }
 return rows
}

export const adjustmentHeadings=[
 'RS Plot No.','RS Map Rakba','KP Plot No.','Previous Rakba (SS Plot)',
 'Sum of Previous Rakba of All SS Plots under the RS Plot',
 'RS Area − Sum of Previous SS Rakba','Gain From This SS Plot','Gained Area',
 'Lost To This SS Plot','Lost Area','Final Rakba (KP Plot)'
];
