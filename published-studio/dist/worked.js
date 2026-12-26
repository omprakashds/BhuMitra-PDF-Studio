import {audit,limits,containsPath} from './gis.js';
import {validLoop,area,length} from './pdf-objects.js';
import {bounds} from './print-boundary.js';
const DEC=40.468564224;
export function mauja(input,unit){
 const raw=String(input).trim();
 if(!['decimal','km²'].includes(unit)||!/^\+?(?:\d+(?:\.\d*)?|\.\d+)$/.test(raw))throw Error('Enter a positive area.');
 const sqm=Number(raw)*(unit==='decimal'?DEC:1000000);
 if(!Number.isFinite(sqm)||sqm<=0)throw Error('Enter a positive area.');
 return {input:raw,unit,sqm}
}
export function progress(total,worked){
 if(!total||!Number.isFinite(worked))return null;
 const delta=total.sqm-worked,remaining=Math.abs(delta)<Number.EPSILON*8*Math.max(total.sqm,worked)?0:delta;
 return {remaining,done:100*worked/total.sqm,left:100*remaining/total.sqm}
}
const within=(a,b)=>a.x>=b.x&&a.y>=b.y&&a.x+a.width<=b.x+b.width+1e-8&&a.y+a.height<=b.y+b.height+1e-8;
export function register(plots,open,scale){
 const calibrated=Number.isFinite(scale)&&scale>0;
 const rows=plots.map(plot=>{
  const ps=plot.points,ok=plot.id!==open&&ps.length>=3&&ps.every(p=>Number.isFinite(p.x)&&Number.isFinite(p.y))&&validLoop(ps);
  const px=ok?area(ps):0;
  const status=plot.id===open?'Drawing':!ok?'Check boundary':!calibrated?'Check scale':'Geometry checked';
  return {plot,status,px,box:ok?bounds(ps):null,active:ok&&calibrated,
   sqm:ok&&calibrated?px*scale*scale:null,perimeter:ok&&calibrated?ps.reduce((v,p,i)=>v+length(p,ps[(i+1)%ps.length]),0)*scale:null}
 });
 if(!calibrated)return {rows,count:0,worked:null,notice:'Confirm the map scale to include plots.'};
 try{
  const ordered=rows.filter(r=>r.active).sort((a,b)=>a.px-b.px);
  for(let i=1;i<ordered.length;i++){
   const r=ordered[i],children=[];
   for(let j=0;j<i;j++){
    const c=ordered[j];
    if(!c.active||!within(c.box,r.box)||!containsPath(r.plot.points,c.plot.points,true))continue;
    if(Math.abs(c.px-r.px)<=1e-9*r.px){r.active=false;r.status='Duplicate · excluded';break}
    children.push(c.plot.points)
   }
   if(r.active&&children.length&&audit(children,null,true,true).covered>=r.px*(1-1e-9)){r.active=false;r.status='Parent · excluded'}
  }
  const active=ordered.filter(r=>r.active);
  const {covered,affected,invalid}=audit(active.map(r=>r.plot.points),null,true,true);
  if(invalid||!Number.isFinite(covered))throw Error();
  for(const i of affected)active[i].status='Review overlap';
  return {rows,count:active.length,worked:covered*scale*scale,notice:affected.size?'Overlapping land counted once.':null}
 }catch{return {rows,count:0,worked:null,notice:'Coverage could not be verified. Review the boundaries.'}}
}
const fmt=(v,d=4)=>Number.isFinite(v)?v.toLocaleString('en-IN',{maximumFractionDigits:d}):'—';
const dec=v=>Number.isFinite(v)?fmt(v/DEC)+' dec':'—';
export function Worked({R,plots,active,open,scale,total,setTotal,ready,close,focus,remove,lock,rename,editLayer,filter,search,matches,checked,toggle,merge,source,page,lockMap,unit,setUnit,units}){
 const h=R.createElement,btn=(text,onClick,disabled=false,extra={})=>h('button',{type:'button',onClick,disabled,...extra},text);
 const [editing,setEditing]=R.useState(false),[error,setError]=R.useState(''),[renaming,renameId]=R.useState(null),[revision,refresh]=R.useReducer(n=>n+1,0);
 R.useEffect(()=>{window.addEventListener('bm-map-limit',refresh);return()=>window.removeEventListener('bm-map-limit',refresh)},[]);
 const {rows,count,worked,notice}=R.useMemo(()=>register(plots,open,scale),[plots,open,scale]);
 const ring=page?.bm&&limits(page.bm).map;
 const mapArea=R.useMemo(()=>ring&&scale>0&&validLoop(ring)?area(ring)*scale*scale:null,[ring,scale,revision]);
 const values=progress(total,worked),over=values?.remaining<0;
 const metric=(k,v)=>h('div',{className:'wp-line'},h('span',null,k),h('strong',null,v));
 const visible=rows.filter(r=>matches(r.plot,filter));
 const [offset,setOffset]=R.useState(0);
 const size=50,start=Math.min(offset,Math.max(0,Math.floor((visible.length-1)/size)*size));
 R.useEffect(()=>{setOffset(0)},[filter]);
 R.useEffect(()=>{const index=visible.findIndex(r=>r.plot.id===active);if(index>=0)setOffset(Math.floor(index/size)*size)},[active]);
 const chosen=visible.filter(r=>checked.includes(r.plot.id));
 const submit=e=>{
  e.preventDefault();const data=new FormData(e.currentTarget);
  try{setTotal(mauja(data.get('amount'),data.get('unit')));setEditing(false);setError('')}catch(err){setError(err.message)}
 };
 return h('section',{className:'worked','aria-label':'Worked Plots'},
  h('header',null,h('h2',null,'Worked Plots'),btn('×',close,false,{'aria-label':'Close Worked Plots'})),
  h('div',{className:'wp-scroll'},
   h('section',{className:'wp-progress'},
    h('div',{className:'wp-line'},h('b',null,'Mauja Area Progress'),total&&!editing&&btn('Edit Mauja Area',()=>setEditing(true))),
    metric('Worked plots',count),metric('Total worked area',dec(worked)),
    h('small',null,'Closed plots added here count once, including locked plots.'),
    rows.length>count&&h('small',null,(rows.length-count)+' excluded · see row status'),
    notice&&h('small',null,notice),
    total&&metric('Total Mauja area',dec(total.sqm)),
    total&&metric('Remaining area',dec(values?.remaining)),
    values&&h('div',null,h('div',{className:'wp-track','aria-label':'Mauja completion'},h('i',{style:{width:Math.min(100,values.done)+'%',background:over?'#b9451f':undefined}})),metric(fmt(values.done,2)+'% complete',fmt(values.left,2)+'% left'),
     over&&h('p',{role:'alert'},'Worked area exceeds the Mauja total by '+dec(-values.remaining)+'. Check the scale and total.')),
    !total&&!editing&&btn('Set Mauja Area',()=>setEditing(true),!ready,{className:'wp-primary'}),
    editing&&h('form',{onSubmit:submit},h('div',{className:'wp-line'},h('input',{name:'amount',inputMode:'decimal',placeholder:'Full Mauja area','aria-label':'Full Mauja area',required:true,autoFocus:true,defaultValue:total?.input||''}),h('select',{name:'unit','aria-label':'Mauja unit',defaultValue:total?.unit||'decimal'},h('option',null,'decimal'),h('option',null,'km²'))),error&&h('p',{role:'alert'},error),h('button',{type:'submit',className:'wp-primary'},'Save area'),btn('Cancel',()=>{setEditing(false);setError('')})),
    page?.bm&&(ring?metric(limits(page.bm).mauja?'Mauja on map':'Map boundary at scale',dec(mapArea)):btn('Measure Mauja boundary',lockMap,false,{title:'Detect or select the Mauja boundary and lock it to see its area.'})),
    page?.bm&&!ring&&h('small',null,'Lock the Mauja outline to see its scaled area.')),
   h('div',{className:'wp-line'},h('input',{type:'search',value:filter,placeholder:'Search worked plots','aria-label':'Search worked plots',onChange:e=>search(e.target.value)}),
    h('select',{value:unit,onChange:e=>setUnit(e.target.value),title:'Map label unit','aria-label':'Map label unit'},...Object.keys(units).map(k=>h('option',{key:k,value:k},units[k].en)))),
   chosen.length>1&&btn('Merge selected ('+chosen.length+')',()=>{if(confirm('Merge the selected plots into one boundary?'))merge()},chosen.length!==checked.length||chosen.some(r=>r.plot.locked)),
   !visible.length&&h('p',null,rows.length?'No matching plots.':'Draw a plot or use Add to Plots in Edit PDF.'),
   visible.length>size&&h('div',{className:'wp-line'},btn('Previous',()=>setOffset(start-size),!start),h('span',null,(start+1)+'–'+Math.min(start+size,visible.length)+' / '+visible.length),btn('Next',()=>setOffset(start+size),start+size>=visible.length)),
   ...visible.slice(start,start+size).map(({plot:p,status,sqm,perimeter})=>h('article',{key:p.id,className:p.id===active?'wp-current':''},
    h('div',{className:'wp-line'},h('input',{type:'checkbox',checked:checked.includes(p.id),disabled:(p.locked&&!checked.includes(p.id))||p.id===open,onChange:()=>toggle(p.id),'aria-label':'Select '+p.name}),
     btn(p.name,()=>focus(p),false,{className:'wp-name',title:'Open on map'}),h('b',null,dec(sqm))),
    h('div',{className:'wp-line'},h('small',null,source(p)),h('small',null,(perimeter===null?'—':fmt(perimeter,2)+' m')+' · '+p.points.length+' corners')),
    h('div',{className:'wp-line'},h('small',{className:status==='Geometry checked'?'wp-ok':'wp-warn'},status),btn('Edit',()=>renameId(p.id),p.locked),btn(p.locked?'Unlock':'Lock',()=>lock(p.id,!p.locked),p.id===open),btn('Delete',()=>{if(confirm('Delete '+p.name+' from Worked Plots?'))remove(p.id)},p.locked,{className:'wp-delete'})),
    renaming===p.id&&!p.locked&&h('form',{onSubmit:e=>{e.preventDefault();let data=new FormData(e.currentTarget);rename(p.id,data.get('name').trim()||p.name);editLayer(p.id,data.get('layer').trim());renameId(null)}},
     h('input',{name:'name',maxLength:60,defaultValue:p.name,'aria-label':'Plot number'}),h('input',{name:'layer',placeholder:'Layer',defaultValue:p.layer||'','aria-label':'Layer'}),
     h('button',{type:'submit'},'Save'),btn('Cancel',()=>renameId(null)),btn('Edit on map',()=>focus(p)))
   ))
  )
 )
}
