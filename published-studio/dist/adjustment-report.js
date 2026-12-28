import {localLines} from './shared-side.js';
import {area,validLoop,length,projectPoint} from './pdf-objects.js';
import {inside} from './pdf-offset.js';
import {audit} from './gis.js';
import {bounds} from './print-boundary.js';
import {plotId} from './plot-id.js';

const round=n=>Number.isFinite(n)?(+n.toFixed(5)||0):'';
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
const tolerance=.00005;
function search(items){
 const boxes=items.map(item=>{
  const {x,y,width,height}=item.box;
  return {a:{x,y},b:{x:x+width,y:y+height},item}
 });
 return b=>localLines(boxes,{x:b.x+b.width/2,y:b.y+b.height/2},Math.max(b.width,b.height)/2+1e-6)
  .map(x=>x.item).filter(x=>meets(b,x.box))
}
function flag(review,parents,layer,id,reason){
 review.push([parents.map(p=>p.id).join(', '),layer,id,reason]);
 for(const p of parents)p.check=true
}

// Resolve the label and the RS relationship independently. Even if the RS
// label test fails, a valid SS/KP polygon can still account for a transfer.
async function indexPlots(index,parents,layer,f,review,progress,outlines){
 const used=new Set(),items=[],byId=new Map(),near=search(parents);
 let tick=performance.now();
 for(const [i,c] of index.cells.entries()){
  if(i%32===0&&performance.now()-tick>25){
   progress('Checking '+layer+' boundaries · '+i+' / '+index.cells.length);await pause();tick=performance.now()
  }
  const box=c.box||bounds(c.points);
  const hits=index.labels.filter(p=>contains(box,p)&&includes(c.points,p));
  for(const h of hits)used.add(h);
  const key=hits.map(l=>plotId(l.value)).join(', ')||'Outline '+(i+1);
  const valid=validLoop(c.points),anchor=hits[0];
  const reason=!valid?'Invalid boundary':!hits.length?'Missing plot number':hits.length!==1?'Multiple plot numbers':
    onEdge(c.points,anchor)?'Label on a plot boundary':'';
  const item={box,points:c.points,key,layer,size:area(c.points)*f,shares:[],links:[],bad:!!reason};
  const local=near(box);
  if(valid)for(const rs of local){
   try{
    const n=overlap(item,rs)*f;
    if(n>1e-9){item.shares.push(rs);rs.coverage.push({item,n})}
   }catch{flag(review,[rs],layer,key,'Could not measure this RS intersection')}
  }
  const touched=valid?item.shares:local;
  if(reason){
   flag(review,touched,layer,key,reason);
   if(valid)outlines.push({item,reason,warning:review.at(-1)});
   if(layer==='SS')for(const rs of touched)rs.partial=true;
   continue
  }
  const owners=touched.filter(rs=>includes(rs.ring,anchor));
  if(owners.length===1&&!onEdge(owners[0].ring,anchor))item.owner=owners[0];
  else{
   // Only a unique geometric match can substitute for a missing label match.
   if(!owners.length&&touched.length===1)item.owner=touched[0];
   flag(review,touched,layer,key,owners.length>1?'Multiple RS parents':owners.length?'Label on an RS boundary':
    item.owner?'RS assigned by sole polygon overlap. Check label location.':'No unique RS for this label. Check measured portions in RS Coverage.');
   if(!item.owner&&layer==='SS')for(const rs of touched)rs.partial=true
  }
  if(!byId.has(key))byId.set(key,[]);
  byId.get(key).push(item);
  items.push(item)
 }
 for(const l of index.labels)if(!used.has(l)){
  const owners=parents.filter(rs=>contains(rs.box,l)&&includes(rs.ring,l));
  flag(review,owners,layer,l.value,'Label without a closed boundary');
  if(layer==='SS')for(const rs of owners)rs.partial=true
 }
 const lookup=search(items);
 for(const [i,a] of items.entries()){
  a.order=i;
  if(byId.get(a.key).length>1){
   a.bad=true;flag(review,a.shares,layer,a.key,'Duplicate plot number. Verify identity.')
  }
  for(const b of lookup(a.box)){
   if(!(b.order<i))continue;
   try{if(overlap(a,b)*f<=tolerance)continue}catch{}
   a.bad=b.bad=true;
   flag(review,[...new Set([...a.shares,...b.shares])],layer,a.key+', '+b.key,'Overlapping or invalid boundaries in the same layer')
  }
  if(performance.now()-tick>25){await pause();tick=performance.now()}
 }
 for(const a of items)if(a.bad&&layer==='SS')for(const rs of a.shares)rs.partial=true;
 return {items:items.filter(x=>!x.bad),byId}
}

const total=list=>list.reduce((sum,v)=>sum+v.n,0);
const describe=list=>list.map(x=>x.id+' ('+round(x.n)+' dec)').join('; ');

// A worked PDF may reverse the winding or start at another vertex.
// Pair only identical edge sets with the same label issue, never by area.
function compareOutlines(outlines,review){
 const groups=new Map(),rows=[],paired=new Set();
 for(const part of outlines){
  const {item,reason,warning}=part;
  const pts=item.points.map(p=>p.x+','+p.y);
  const edges=pts.map((a,i)=>[a,pts[(i+1)%pts.length]].sort().join('/')).sort();
  const labels=reason==='Missing plot number'?'':item.key.split(', ').sort().join(',');
  const id=JSON.stringify([reason,labels,warning[0].split(', ').sort(),edges]);
  if(!groups.has(id))groups.set(id,{SS:[],KP:[]});
  groups.get(id)[item.layer].push(part)
 }
 for(const {SS,KP} of groups.values()){
  if(SS.length===1&&KP.length===1){
   const a=SS[0],b=KP[0];
   a.warning[1]='SS/KP';
   if(a.item.key!==b.item.key)a.warning[2]=a.item.key+' → '+b.item.key;
   paired.add(b.warning);
   rows.push([a.item.key,b.item.key,round(a.item.size),round(b.item.size),a.warning[0],a.reason+' · identical boundary'])
  }else for(const {item,warning,reason} of [...SS,...KP]){
   const old=item.layer==='SS',n=round(item.size);
   rows.push([old?item.key:'',old?'':item.key,old?n:'',old?'':n,warning[0],reason])
  }
 }
 return {outlines:rows,review:review.filter(r=>!paired.has(r))}
}

export async function adjustmentRows({previous,current,rsPlots,scale,progress=()=>{}}){
 if(!(scale>0)||!Number.isFinite(scale))throw Error('Verify the map scale before exporting the adjustment report.');
 if(!rsPlots.length)throw Error('No measurable RS boundaries on this page.');
 const f=scale*scale/40.468564224,rows=[],review=[],coverage=[],comparison=[];
 const parents=rsPlots.map(({id,ring,rakba})=>({id,ring,points:ring,box:ring&&validLoop(ring)?bounds(ring):null,
  rakba:Number.isFinite(rakba)&&rakba>=0?rakba:null,entries:[],coverage:[]}));
 const valid=parents.filter(p=>p.box);
 progress('Checking plot numbers and RS boundaries…');await pause();
 const portions=[],outlines=[];
 const old=await indexPlots(previous,valid,'SS',f,review,progress,outlines);
 const now=await indexPlots(current,valid,'KP',f,review,progress,outlines);

 // Compute on the full sheet BEFORE grouping by original RS. A shared edge
 // can legitimately move land between plots whose labels are in different RS.
 const nearby=search(now.items);
 let tick=performance.now();
 for(const [i,a] of old.items.entries()){
  for(const b of nearby(a.box)){
   let n;
   try{n=overlap(a,b)*f}catch{
    flag(review,[...new Set([...a.shares,...b.shares])],'SS/KP',a.key+' → '+b.key,'Unmeasurable intersection');
    continue
   }
   if(n<=1e-10)continue;
   a.links.push({id:b.key,n});b.links.push({id:a.key,n})
  }
  if(performance.now()-tick>25){
   progress('Comparing SS and KP areas · '+(i+1)+' / '+old.items.length);await pause();tick=performance.now()
  }
 }
 const changed=new Map();
 const unassigned={id:'',entries:[],coverage:[]};
 for(const id of new Set([...now.byId.keys(),...old.byId.keys()])){
  const a=old.byId.get(id)?.[0],b=now.byId.get(id)?.[0];
  const ss=a&&!a.bad?a:null,kp=b&&!b.bad?b:null;
  if(!ss&&!kp)continue;
  const rs=ss?.owner||kp?.owner||unassigned;
  if(ss&&kp&&ss.owner!==kp.owner){
   const owners=[...new Set([ss.owner,kp.owner].filter(Boolean))];
   flag(review,owners,'SS/KP',id,'Label changed RS assignment. Counted once under RS '+rs.id+'.')
  }
  for(const p of [ss,kp])if(p){
   const missing=p.size-total(p.links);
   if(Math.abs(missing)>tolerance){
    p.incomplete=true;
    flag(review,rs===unassigned?p.shares:[rs],p.layer,id,
     'Unmatched coverage '+round(Math.abs(missing))+' dec. Only measured transfers are listed.')
   }
  }
  if(a?.bad||b?.bad)rs.check=true;
  if(ss&&!ss.owner&&kp?.owner)rs.partial=true;
  rs.entries.push({id,ss,kp,oldUnknown:a?.bad,newUnknown:b?.bad})
 }
 for(const rs of [...parents,unassigned]){
  if(rs===unassigned&&!rs.entries.length)continue;
  const sum=rs.entries.reduce((n,e)=>n+(e.ss?.size||0),0);
  const known=sum>0&&!rs.partial&&rs!==unassigned;
  const base=[rs.id,round(rs.rakba)],summary=[known?round(sum):'',known&&rs.rakba!==null?round(rs.rakba-sum):''];
  if(rs!==unassigned){
   if(!rs.box)flag(review,[rs],'RS','','Missing or invalid RS boundary');
   if(rs.rakba===null)flag(review,[rs],'RS','','Missing RS Rakba. Difference left blank.');
   if(!rs.entries.length){
    const related=rs.coverage.length;
    // A label may be across the RS edge. Accept a portion summary only
    // when both independent coverages balance and no plot is ambiguous.
    const pieces=layer=>rs.coverage.filter(x=>x.item.layer===layer);
    const before=pieces('SS'),after=pieces('KP');
    const complete=rs.box&&rs.rakba>0&&before.length&&after.length&&
     !rs.coverage.some(x=>x.item.bad)&&[before,after].every(parts=>Math.abs(total(parts)-rs.rakba)<=tolerance);
    const detail=parts=>parts.map(x=>x.item.key+' ('+round(x.n)+')').join('; ');
    if(complete)portions.push([rs.id,round(rs.rakba),round(total(before)),round(total(after)),detail(before),detail(after)]);
    else flag(review,[rs],'RS','',related?'No unique whole plot assigned. See RS Coverage for measured portions.':'No SS or KP boundary detected.');
    const ids=rs.coverage.filter(x=>x.item.layer==='KP'&&!x.item.bad).map(x=>x.item.key);
    const note=ids.length?'KP '+ids.join(', ')+' · see RS Coverage':related?'See RS Coverage':'No outline';
    rows.push([...base,complete?'Portions · '+ids.join(', ')+' · see RS Portions':note,
     '',complete?round(total(before)):'',complete?round(rs.rakba-total(before)):'',...Array(5).fill('')])
   }
   if(!rs.entries.length||rs.check||rs.coverage.some(x=>x.item.shares.length>1)){
    // Compare only unambiguous numbers. Unlabelled or conflicting outlines
    // stay separate, even if their local outline indices happen to match.
    const pairs=new Map();
    for(const part of rs.coverage){
     const {item,n}=part;
     coverage.push([rs.id,item.layer,item.key,round(n),round(item.size),item.owner?.id??'']);
     const key=item.bad?item:item.key;
     if(!pairs.has(key))pairs.set(key,{id:item.key});
     pairs.get(key)[item.layer]=part
    }
    for(const {id,SS,KP} of pairs.values()){
     const note=SS?.item.bad||KP?.item.bad?'Check outline or number':
      !SS?'KP portion only':!KP?'SS portion only':'';
     comparison.push([rs.id,round(rs.rakba),id,round(SS?.n),round(KP?.n),
      SS&&KP?round(KP.n-SS.n):'',round(SS?.item.size),round(KP?.item.size),
      SS?.item.owner?.id??'',KP?.item.owner?.id??'',note])
    }
   }
  }
  for(const {id,ss,kp,oldUnknown,newUnknown} of rs.entries){
   const gain=kp?.links.filter(x=>x.id!==id)||[],loss=ss?.links.filter(x=>x.id!==id)||[];
   // Missing coverage is not a transfer. Preserve independent measurements
   // and leave unknown amounts blank instead of inventing zero or a neighbour.
   const fresh=!ss&&!oldUnknown&&kp&&!kp.incomplete;
   const retired=!kp&&!newUnknown&&ss&&!ss.incomplete;
   rows.push([...base,kp?id:'',ss?round(ss.size):fresh?0:'',...summary,
    describe(gain),(gain.length||kp&&!kp.incomplete||retired)?round(total(gain)):'',
    (kp?'':'SS '+id+(loss.length?' → KP ':''))+describe(loss),
    (loss.length||ss&&!ss.incomplete||fresh)?round(total(loss)):'',kp?round(kp.size):retired?0:''])
   // Compare footprint, not just net Rakba. Equal gains and losses can
   // move a boundary without changing the area. Ignore sub-display noise.
   const common=ss?.links.find(link=>link.id===id)?.n??0;
   const moved=ss&&kp&&round(Math.max(ss.size,kp.size)-common)>0;
   if(moved||fresh||retired||round(total(gain))>0||round(total(loss))>0)
    changed.set(id,rows.at(-1))
  }
 }
 return {rows,...compareOutlines(outlines,review),coverage,comparison,changed,portions,skipped:parents.filter(rs=>rs.check).length}
}

// Filter after the full comparison so neighbours and RS totals stay accurate.
export function changedPlots(result){
 const has=id=>result.changed.has(id);
 const rows=[...result.changed.values()];
 const groups=new Set(rows.map(r=>r[0]).filter(Boolean));
 const review=result.review.filter(([rs,layer,id])=>layer==='RS'?groups.has(rs):
  String(id).split(/, | → /).some(has));
 return {rows,review,comparison:result.comparison.filter(r=>has(r[2])),
  coverage:result.coverage.filter(r=>has(r[2])),groups:groups.size}
}

export function adjustmentSheets({rows,review,comparison=[],portions=[],outlines=[]}){
 const sheets=[{name:'Adjustment Report',rows:[adjustmentHeadings,...rows]}];
 if(review.length)sheets.push({name:'Needs Review',rows:[['RS Plot No.','Layer','Plot or outline','Reason'],...review]});
 if(comparison.length)sheets.push({name:'RS Coverage',rows:[['RS Plot No.','RS Map Rakba','Plot or outline',
  'Original SS inside RS (dec)','Worked KP inside RS (dec)','Change inside RS (dec)',
  'Whole SS (dec)','Whole KP (dec)','SS assigned RS','KP assigned RS','Note'],...comparison]});
 if(portions.length)sheets.push({name:'RS Portions',rows:[['RS Plot No.','RS Map Rakba','Original inside RS (dec)','Worked inside RS (dec)','SS numbers and portions (dec)','KP numbers and portions (dec)'],...portions]});
 if(outlines.length)sheets.push({name:'Measured outlines',rows:[['SS labels or outline','KP labels or outline','SS dec (excluded)','KP dec (excluded)','RS boundaries touched','Check before assigning'],...outlines]});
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
