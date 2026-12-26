import {localLines} from './shared-side.js';
import {indexLayer} from './parcel-align.js';
import {audit} from './gis.js';
import {area,validLoop,edges,length,projectPoint} from './pdf-objects.js';
import {inside} from './pdf-offset.js';
import {bounds} from './print-boundary.js';
import {plotId} from './plot-id.js';

function locate(points,p){
 const b=points.box;
 if(p.x<b.x-1e-6||p.x>b.x+b.width+1e-6||p.y<b.y-1e-6||p.y>b.y+b.height+1e-6)return 0;
 if(edges({points:points.points,closed:true}).some(([a,c])=>length(p,projectPoint(p,a,c))<1e-6))return 2;
 return inside(points.points,p)?1:0
}
const groupBy=(items,fn)=>{
 const m=new Map();
 for(const item of items){const id=fn(item);if(!id)continue;if(!m.has(id))m.set(id,[]);m.get(id).push(item)}
 return m
};
const dec=v=>Number.isFinite(v)?+v.toFixed(5):null;
// Join adjacent vertical strips only along positive-length common sides.
// Two openings touching at just a corner remain separate findings.
function regions(strips){
 const links=strips.map((_,i)=>i),ends=new Map();
 function root(i){
  while(links[i]!==i){links[i]=links[links[i]];i=links[i]}
  return i
 }
 for(const [i,[a,b,c,d]] of strips.entries()){
  const prior=ends.get(a.x);
  if(prior){
   while(prior.j<prior.list.length&&prior.list[prior.j].high<=a.y+1e-7)prior.j++;
   for(let k=prior.j;k<prior.list.length;k++){
    const other=prior.list[k];
    if(other.low>=d.y-1e-7)break;
    if(Math.min(d.y,other.high)-Math.max(a.y,other.low)>1e-7)links[root(i)]=root(other.i)
   }
  }
  if(!ends.has(b.x))ends.set(b.x,{j:0,list:[]});
  ends.get(b.x).list.push({i,low:b.y,high:c.y})
 }
 const out=new Map();
 strips.forEach((strip,i)=>{
  const k=root(i);
  if(!out.has(k))out.set(k,{parts:[],size:0});
  const group=out.get(k);group.parts.push(strip);group.size+=area(strip)
 });
 return [...out.values()].sort((a,b)=>b.size-a.size)
}
export function surveyCheck(blue,groups,limit,f,tolerance=.99){
 if(limit&&!validLoop(limit))throw Error('Review the Mauja outline before checking land coverage.');
 if(!Number.isFinite(tolerance)||tolerance<0)throw Error('Enter a non-negative difference in decimals.');
 const issues=[],inventory=[],summary=[];
 const measure=x=>f>0?x*f:null;
 const issue=(type,detail,points,ss='',rs='',amount=null)=>issues.push({type,detail,points,ss,rs,amount:dec(amount)});
 const rows=groups.flatMap(g=>g.rows.map(r=>({...r,ss:plotId(r.ss||''),g})));
 const worksheet=rows.filter(r=>!r.neighbor&&!r.surplus);
 const expected=groupBy(rows.filter(r=>!r.neighbor&&(!(r.unlabelled||r.surplus)||r.g.approved)),r=>r.ss);
 const labels=blue.labels.map(l=>({...l,value:plotId(l.value)})).filter(l=>l.value);
 const numbers=groupBy(labels,l=>l.value);
 const cells=[];
 for(const c of blue.cells){
  if(!validLoop(c.points)){issue('Invalid outline','Check crossed or collapsed sides',c.points);continue}
  cells.push({points:c.points,box:c.box||bounds(c.points),labels:[]})
 }
 // Spatial index of cell bounds. Keep all overlapping candidates so
 // boundary and ambiguous-label diagnostics remain identical.
 const boxes=cells.map(c=>({a:c.box,b:{x:c.box.x+c.box.width,y:c.box.y+c.box.height},c}));
 for(const [id,list] of numbers){
  if(list.length>1)for(const l of list)issue('Repeated SS label',list.length+' labels on this layer',[l],id);
  if(!expected.has(id))issue('Outside worksheet','No corresponding SS entry. Check worksheet coverage.',list,id);
  for(const l of list){
   const hits=[];let boundary=false;
   for(const {c} of localLines(boxes,l,1e-6)){
    const loc=locate(c,l);
    if(loc===2)boundary=true;
    if(loc===1){hits.push(c);c.labels.push(l)}
   }
   if(boundary)issue('Label on boundary','Check the number position',[l],id);
   else if(!hits.length)issue('No closed plot','Check the linework around this label',[l],id);
   else if(hits.length>1)issue('Ambiguous outline','Label sits inside several outlines',[l],id);
   l.unique=!boundary&&hits.length===1;
   const links=expected.get(id);
   if(links?.length===1){
    const g=links[0].g;
    if(g.ring&&!locate({points:g.ring,box:g.box||bounds(g.ring)},l))issue('Wrong RS location','Blue number lies outside the expected red boundary',[l,...g.ring],id,g.id)
   }
  }
 }
 for(const [ss,entries] of expected){
  const rs=entries.map(r=>r.g.id).join(', ');
  if(entries.length>1)issue('Repeated SS in Excel','Check worksheet rows '+entries.map(r=>r.row).join(', '),entries[0].g.ring,ss,rs);
  if(!numbers.has(ss))issue('Missing SS label','Expected by the worksheet or approved map',entries[0].g.ring,ss,rs)
 }
 let rsTotal=0,missingRS=0;
 for(const g of groups){
  const sourceRows=g.rows.filter(r=>!r.neighbor&&!r.surplus);
  const parents=new Set(sourceRows.map(r=>r.parent));
  if(!g.id||parents.size!==1||!(sourceRows[0]?.parent>0)){missingRS++;issue('RS Rakba unavailable','Missing or inconsistent parent area',g.ring,'',g.id)}
  else rsTotal+=sourceRows[0].parent;
  if(!g.ring)issue('Missing RS outline','Check red number and boundary',null,'',g.id);
  for(const r of sourceRows){
   if(r.duplicateOf)issue('Repeated source number','Excel row '+r.row+' repeated SS '+r.duplicateOf+'. Check the proposed replacement.',g.ring,r.duplicateOf,g.id);
   if(!r.ss||r.unlabelled&&!g.approved)issue('Pending SS number','Review Excel row '+r.row+(r.ss?' · proposed SS '+r.ss:''),g.ring,'',g.id);
   if(!r.target)issue('Missing SS Rakba','Check Excel row '+r.row,g.ring,r.ss,g.id)
  }
 }
 const numbered=cells.filter(c=>c.labels.length);
 for(const c of cells){
  const ids=c.labels.map(l=>l.value).join(', '),id=c.labels[0]?.value;
  const links=expected.get(id);
  const r=c.labels.length===1&&c.labels[0].unique&&numbers.get(id).length===1&&links?.length===1?links[0]:null;
  const measured=measure(area(c.points)),diff=r?.target&&measured!=null?measured-r.target:null;
  if(!c.labels.length)issue('Unnumbered outline','Check for road, common land or missing SS text',c.points,'','',measured);
  if(c.labels.length>1)issue('Multiple SS numbers','Check for a missing subdivision line',c.points,ids);
  if(diff!=null&&Math.abs(diff)>tolerance+1e-8){
   issue('Rakba difference','Map minus target in decimals',c.points,id,r.g.id,diff);
   issues.at(-1).absolute=Math.abs(diff)
  }
  inventory.push([ids,r?.g.id||'',r?.row||'',r?.target||null,dec(measured),dec(diff),r?.surplus?'Provisional surplus':r?.inferred?'Matched by Rakba':r?.unlabelled?'Approved new SS':r?'Excel':'Check'])
 }
 const coverage=audit(numbered.map(c=>c.points),limit,true);
 for(const [set,type,msg] of [[coverage.affected,'Overlapping plot','Shares land with another numbered outline'],[coverage.outside,'Outside Mauja','Part or all of this plot lies beyond the locked outline']]){
  for(const i of set){
   const c=numbered[i];issue(type,msg,c.points,c.labels.map(l=>l.value).join(', '))
  }
 }
 const mauja=limit?measure(area(limit)):null;
 if(limit)for(const region of regions(coverage.gaps)){
  if(region.size<=1e-7)continue;
  const b=bounds(region.parts.flat());
  issue('Uncovered land','Check for road, common land or a missing plot.',[{x:b.x,y:b.y},{x:b.x+b.width,y:b.y+b.height}],'','',measure(region.size));
  issues.at(-1).parts=region.parts
 }
 const ssMissing=worksheet.filter(r=>!r.target).length;
 const sumSS=worksheet.reduce((s,r)=>s+(r.target||0),0);
 summary.push(['Locked Mauja',dec(mauja)],['Numbered land counted once',dec(measure(coverage.covered))],
  ['Uncovered inside Mauja',limit?dec(measure(coverage.gap)):null],['Overlap footprint',dec(measure(coverage.overlap))],
  ['Extra area from double counting',dec(measure(coverage.excess))],['Numbered land outside Mauja',limit?dec(measure(coverage.beyond)):null],
  ['Excel RS total (one per RS)',missingRS?null:dec(rsTotal)],['Excel SS row total',ssMissing?null:dec(sumSS)],
  ['Mauja minus Excel RS',mauja!=null&&!missingRS?dec(mauja-rsTotal):null],
  ['Excel RS minus SS rows',!missingRS&&!ssMissing?dec(rsTotal-sumSS):null]);
 return {issues,summary,inventory,coverage,limit,numbered,labels:labels.length,tolerance,f}
}

export function reportSheets(result,meta){
 const {issues,summary,inventory,tolerance,f,limit,labels,numbered}=result;
 const rows=issues.map(i=>{
  const b=i.points?.length?bounds(i.points):null;
  return [i.type,i.rs,i.ss,i.detail,i.amount,b?dec(b.x+b.width/2):null,b?dec(b.y+b.height/2):null]
 });
 return [
  {name:'Summary',rows:[['Survey check','Live SS layer · areas in decimal'],['Workbook',meta.filename],['Layer',meta.ssLayer],
   ['Reference',limit?'Locked Mauja':'Full page · no Mauja lock'],['Metres per pixel',f?meta.scale:'Unverified'],
   ['Rakba warning above (dec)',tolerance],['Labels',labels],['Numbered outlines',numbered.length],['Review findings',issues.length],...summary,
   ['Coverage','Numbered outlines only. Unassigned land may include roads or common land.'],
   ['Scope','Excel totals reflect the imported rows. Partial records may not cover the Mauja.']]},
  {name:'Review',rows:[['Check','RS','SS','Reason','Area or difference (dec)','Centre X (px)','Centre Y (px)'],...rows]},
  {name:'SS areas',rows:[['SS','RS','Row','Target (dec)','Map (dec)','Map minus target','Source'],...inventory]}
 ]
}
// Only the geometry and identifying fields are transferable. PDF
// transforms, editor undo stacks and DOM objects stay on the main thread.
export function surveyInput(opts,group,groups,limit,f){
 const objects=[];
 for(const o of opts.objects){
  if(o.type==='line'&&o.group===group&&!o.filled&&opts.refs.types.get(o)==='blue'){
   objects.push({type:'line',group,points:o.points.map(({x,y})=>({x,y})),closed:o.closed,bends:o.bends})
  }else if(o.type==='text'){
   const {type,group,text,color,ink,textRun,points}=o;
   objects.push({type,group,text,color,ink,textRun,points:points.map(({x,y})=>({x,y}))})
  }
 }
 return {objects,names:opts.names,group,width:opts.vp.width,height:opts.vp.height,f,limit,
  groups:groups.map(({id,ring,approved,rows})=>({id,ring,approved,rows:rows.map(
   ({ss,neighbor,surplus,unlabelled,row,target,parent,inferred,duplicateOf})=>
    ({ss,neighbor,surplus,unlabelled,row,target,parent,inferred,duplicateOf}))}))}
}
export function calculateSurvey({objects,names,group,width,height,f,limit,groups}){
 const wanted=new Set(groups.flatMap(g=>g.rows.map(r=>r.ss)).filter(Boolean));
 const blue=indexLayer(objects,{types:{get:o=>o.type==='line'?'blue':undefined}},names,{}, {width,height},group,'blue',wanted);
 const result=surveyCheck(blue,groups,limit,f,0);
 result.extent=bounds(blue.cells.flatMap(c=>c.points).concat(limit||[],blue.labels));
 return result
}
export function withTolerance(base,value){
 if(!Number.isFinite(value)||value<0)throw Error('Enter a non-negative difference.');
 return {...base,tolerance:value,issues:base.issues.filter(i=>i.type!=='Rakba difference'||i.absolute>value+1e-8)}
}
export function startSurvey(opts,group,groups,limit,f,meta,download,show,cache){
 const fresh=()=>opts.objects===objects&&opts.refs===refs&&opts.changes===changes;
 const {objects,refs,changes}=opts;
 const done=base=>openCheck(base,meta,download,show);
 if(cache.base&&cache.objects===objects&&cache.groups===groups&&cache.limit===limit&&cache.f===f&&cache.refs===refs&&cache.changes===changes&&cache.group===group){
  done(cache.base);return
 }
 Object.keys(cache).forEach(k=>delete cache[k]);
 const d=document.createElement('dialog');
 d.className='studio-dialog';
 d.innerHTML='<h2>Survey check</h2><p role="status">Checking the live SS layer…</p><button>Cancel</button>';
 let worker,stopped=false;
 const stop=()=>{stopped=true;worker?.terminate();d.close();d.remove()};
 d.querySelector('button').onclick=stop;
 d.oncancel=e=>{e.preventDefault();stop()};d.onkeydown=e=>e.stopPropagation();
 const fail=error=>{
  worker?.terminate();
  d.querySelector('p').textContent=error.message||'Could not check the layer.';
  d.querySelector('button').textContent='Back to review'
 };
 function finish(base){
  if(stopped)return;
  if(!fresh())return fail(Error('The map changed. Open Survey check again.'));
  Object.assign(cache,{base,objects,groups,limit,f,refs,changes,group});
  stop();done(base)
 }
 document.body.append(d);d.showModal();
 setTimeout(()=>{
  if(stopped)return;
  let input;
  try{input=surveyInput(opts,group,groups,limit,f)}catch(err){fail(err);return}
  function fallback(){
   worker?.terminate();
   if(stopped)return;
   try{finish(calculateSurvey(input))}catch(err){fail(err)}
  }
  try{
   worker=new Worker(new URL('./survey-worker.js',import.meta.url),{type:'module'});
   worker.onmessage=({data})=>data.error?fail(Error(data.error)):finish(data.result);
   worker.onerror=e=>{e.preventDefault();fallback()};
   worker.postMessage(input)
  }catch{fallback()}
 },0)
}
function openCheck(base,meta,download,show){
 const {limit,f}=base;
 const d=document.createElement('dialog');
 d.className='studio-dialog xm survey-check';
 d.innerHTML=`<header><div><small>EXCEL MAPPING · LIVE BLUE LAYER</small><h2>Survey check</h2></div>
 <button data-k="save" class="primary">↓ Excel report</button><button data-k="close">Back to review</button></header>
 <p data-k="scope"></p><section><div><canvas width="900" height="540" aria-label="SS coverage map"></canvas>
 <p class="legend">Blue · SS plots　 <b>Amber · uncovered</b>　 <strong>Red · overlap</strong>　 Green · selected</p>
 <table aria-label="Area reconciliation in decimals"><tbody></tbody></table></div>
 <div><div class="xm-line"><label>Flag differences above <input type="number" min="0" step="any" value="0.99" data-k="tol"> dec</label><button data-k="run">Recheck</button></div>
 <output role="status"></output>
 <div class="xm-line"><select data-k="filter" aria-label="Finding type"></select><input data-k="query" type="search" placeholder="Find RS or SS" aria-label="Find RS or SS"></div>
 <div data-k="list"></div><div class="xm-line" data-k="pages"><button data-k="prev">‹ Previous</button><small data-k="range"></small><button data-k="next">Next ›</button></div><button data-k="map" class="primary">Show selection on map</button>
 <p>Only numbered outlines count toward coverage. Uncovered land may include roads or common land. Worksheet totals may cover only part of the village. This check makes no map changes.</p></div></section>`;
 const get=k=>d.querySelector('[data-k="'+k+'"]'),make=(tag,t)=>{const x=document.createElement(tag);x.textContent=t;return x};
 let result,selection;
 const canvas=d.querySelector('canvas'),ctx=canvas.getContext('2d');
 const b=base.extent,s=Math.min(850/Math.max(b.width,1),490/Math.max(b.height,1));
 const X=p=>450+(p.x-b.x-b.width/2)*s,Y=p=>270+(p.y-b.y-b.height/2)*s;
 const background=document.createElement('canvas');
 background.width=canvas.width;background.height=canvas.height;
 function layer(rings,color,line,width=1.6){
  ctx.beginPath();
  for(const ring of rings){
   ring.forEach((p,i)=>i?ctx.lineTo(X(p),Y(p)):ctx.moveTo(X(p),Y(p)));ctx.closePath()
  }
  if(color){ctx.fillStyle=color;ctx.fill()}
  if(line){ctx.strokeStyle=line;ctx.lineWidth=width;ctx.stroke()}
 }
 layer(base.numbered.map(c=>c.points),null,'#385996');
 layer(base.coverage.gaps,'#ffc257');layer(base.coverage.overlaps,'#da244b');
 if(limit)layer([limit],null,'#232046',4);
 background.getContext('2d').drawImage(canvas,0,0);
 function paint(){
  ctx.clearRect(0,0,900,540);ctx.drawImage(background,0,0);
  const focus=selection?.points;
  if(focus?.length){
   if(selection.parts)layer(selection.parts,'#00867577',null);
   else if(focus.length>2)layer([focus],'#00867530','#00705e',4);
   ctx.beginPath();ctx.arc(X(selection.parts?.[0][0]||focus[0]),Y(selection.parts?.[0][0]||focus[0]),10,0,Math.PI*2);ctx.lineWidth=5;ctx.strokeStyle='#00705e';ctx.stroke()
  }
  get('map').disabled=!focus?.length
 }
 let matches=[],offset=0;
 const pageSize=60;
 const keys=new Map(base.issues.map(i=>[i,[plotId(i.ss),plotId(i.rs)]]));
 function list(){
  const q=plotId(get('query').value),type=get('filter').value,el=get('list');
  matches=result.issues.filter(i=>(!type||type===i.type)&&(!q||keys.get(i).some(k=>k.includes(q))));
  page(0)
 }
 function page(start){
  offset=start;
  const el=get('list'),end=Math.min(offset+pageSize,matches.length);
  get('pages').hidden=matches.length<=pageSize;
  get('range').textContent=(offset+1)+'–'+end+' of '+matches.length;
  get('prev').disabled=offset===0;get('next').disabled=end===matches.length;
  el.scrollTop=0;
  el.replaceChildren();selection=null;
  d.querySelector('output').textContent=matches.length+' of '+result.issues.length+' findings · '+result.labels+' SS labels · '+result.numbered.length+' numbered outlines';
  for(const i of matches.slice(offset,end)){
   const btn=make('button',[i.type,i.rs&&'RS '+i.rs,i.ss&&'SS '+i.ss,i.amount!=null&&i.amount+' dec'].filter(Boolean).join(' · '));
   btn.append(make('small',i.detail));
   btn.onclick=()=>{
    el.querySelector('[aria-pressed=true]')?.setAttribute('aria-pressed','false');
    selection=i;btn.setAttribute('aria-pressed','true');paint()
   };
   el.append(btn)
  }
  if(!matches.length)el.append(make('p',result.issues.length?'No results for this filter.':'No findings from these checks.'));
  paint()
 }
 function run(){
  const value=get('tol').valueAsNumber;
  if(!Number.isFinite(value)||value<0){get('tol').focus();d.querySelector('output').textContent='Enter a difference of zero or more.';return}
  result=withTolerance(base,value);
  const previous=get('filter').value;
  get('scope').textContent=(limit?'Locked Mauja':'Full sheet · Lock the Mauja to measure gaps and outside land')+' · '+(f?'Areas in decimal':'Verify scale for areas')+' · Current blue boundaries only, excluding green drafts.';
  const table=d.querySelector('tbody');table.replaceChildren();
  for(const [title,v] of result.summary){
   const tr=document.createElement('tr');tr.append(make('td',title),make('td',v??'—'));table.append(tr)
  }
  get('filter').replaceChildren(new Option('All findings',''));
  for(const t of new Set(result.issues.map(i=>i.type)))get('filter').add(new Option(t,t));
  if([...get('filter').options].some(o=>o.value===previous))get('filter').value=previous;
  list()
 }
 get('prev').onclick=()=>page(offset-pageSize);
 get('next').onclick=()=>page(offset+pageSize);
 get('save').onclick=()=>download(reportSheets(result,meta));
 get('run').onclick=run;get('filter').onchange=list;let frame;
 get('query').oninput=()=>{cancelAnimationFrame(frame);frame=requestAnimationFrame(list)};
 get('close').onclick=()=>d.close();
 get('map').onclick=()=>{
  const points=selection?.points;
  if(!points?.length)return;
  const b=bounds(points),pad=Math.max(b.width,b.height,12)*.18;
  d.close();show([{x:b.x-pad,y:b.y-pad},{x:b.x+b.width+pad,y:b.y+b.height+pad}])
 };
 d.onkeydown=e=>e.stopPropagation();d.onclose=()=>{cancelAnimationFrame(frame);d.remove()};
 run();document.body.append(d);d.showModal()
}
