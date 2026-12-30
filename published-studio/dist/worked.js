import {audit,limits,containsPath} from './gis.js';
import {validLoop,area,length} from './pdf-objects.js';
import {bounds} from './print-boundary.js';
const DEC=40.468564224;
const LAND_CLASSES=[['government','Government'],['raiyati','Raiyati'],['bandobasti','Bandobasti']];
const FEATURE_CLASSES=[['canal','Canal'],['road','Road'],['building','Building'],['water','Water'],['other','Other']];
const LAND_COLORS={government:'#7c3aed',raiyati:'#007a63',bandobasti:'#d97706'};
const FEATURE_COLORS={canal:'#0284c7',road:'#475569',building:'#a16207',water:'#0ea5e9',other:'#be185d'};
const classColor=(kind,value)=>kind==='land'?LAND_COLORS[value]:FEATURE_COLORS[value];
export function mauja(input,unit){
 const raw=String(input).trim();
 if(!['decimal','km²'].includes(unit)||!/^\+?(?:\d+(?:\.\d*)?|\.\d+)$/.test(raw))throw Error('Enter a positive area.');
 const sqm=Number(raw)*(unit==='decimal'?DEC:1000000);
 if(!Number.isFinite(sqm)||sqm<=0)throw Error('Enter a positive area.');
 return {input:raw,unit,sqm}
}
export function reviewCounts(rows){
 const drawing=rows.some(r=>r.status==='Drawing');
 const excluded=rows.filter(r=>!r.active&&r.status!=='Drawing').length;
 return {drawing,excluded}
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
const HI_WP={
 'Worked Plots':'काम किए गए प्लॉट',
 'Mauja Area Progress':'मौजा क्षेत्र प्रगति',
 'Edit Mauja Area':'मौजा रकबा बदलें',
 'Worked plots':'काम किए गए प्लॉट',
 'Total worked area':'कुल काम किया गया रकबा',
 'Closed plots added here count once, including locked plots.':'यहाँ जोड़े गए बंद प्लॉट (लॉक प्लॉट सहित) एक बार गिने जाते हैं।',
 'Confirm the map scale to include plots.':'प्लॉट जोड़ने के लिए नक्शे का पैमाना पक्का करें।',
 'Overlapping land counted once.':'ओवरलैप हुई ज़मीन एक बार गिनी गई है।',
 'Coverage could not be verified. Review the boundaries.':'क्षेत्र की जाँच नहीं हो सकी। सीमाएँ देखें।',
 'Total Mauja area':'कुल मौजा रकबा',
 'Remaining area':'बाकी रकबा',
 'Set Mauja Area':'मौजा रकबा सेट करें',
 'Full Mauja area':'पूरा मौजा रकबा',
 'Save area':'रकबा सहेजें',
 'Cancel':'रद्द करें',
 'Mauja on map':'नक्शे पर मौजा',
 'Map boundary at scale':'पैमाने पर नक्शा सीमा',
 'Measure Mauja boundary':'मौजा सीमा मापें',
 'Lock the Mauja outline to see its scaled area.':'पैमाने पर रकबा देखने के लिए मौजा सीमा लॉक करें।',
 'Search worked plots':'काम किए गए प्लॉट खोजें',
 'No matching plots.':'कोई मिलता प्लॉट नहीं मिला।',
 'Draw a plot or use Add to Plots in Edit PDF.':'प्लॉट बनाएँ या Edit PDF में Add to Plots दबाएँ।',
 'Previous':'पिछला',
 'Next':'अगला',
 'Edit':'संपादित करें',
 'Unlock':'अनलॉक',
 'Lock':'लॉक',
 'Delete':'हटाएँ',
 'Save':'सहेजें',
 'Edit on map':'नक्शे पर बदलें',
 'Plot number':'प्लॉट नंबर',
 'Layer':'परत',
 'Land class':'भूमि वर्ग',
 'Map feature':'नक्शा विशेषता',
 'Plot color mode':'प्लॉट रंग विधि',
 'Unclassified':'अवर्गीकृत',
 'Government':'सरकारी',
 'Raiyati':'रैयती',
 'Bandobasti':'बंदोबस्ती',
 'Canal':'नहर',
 'Road':'सड़क',
 'Building':'इमारत',
 'Water':'जल',
 'Other':'अन्य',
 'Manual':'हाथ से',
 'By class':'वर्ग के अनुसार',
 'These are your manual map annotations. Verify land status against official records; colors are a visual key.':'ये आपके हाथ से दर्ज नक्शा संकेत हैं। भूमि की स्थिति सरकारी अभिलेख से जाँचें; रंग केवल दृश्य संकेत हैं।',
 'Unlock this plot before changing its classification.':'वर्ग बदलने से पहले इस प्लॉट को अनलॉक करें।',
 'Drawing':'बन रहा है',
 'Check boundary':'सीमा जाँचें',
 'Check scale':'पैमाना जाँचें',
 'Geometry checked':'आकृति जाँची गई',
 'Duplicate · excluded':'डुप्लिकेट · छोड़ा गया',
 'Parent · excluded':'मुख्य प्लॉट · छोड़ा गया',
 'Review overlap':'ओवरलैप देखें',
 'Enter a positive area.':'शून्य से बड़ा रकबा लिखें।',
 'Open on map':'नक्शे पर खोलें'
};
const icons={
 edit:'M4 16l-1 5 5-1L21 7l-4-4L4 16zm10-10 4 4',
 lock:'M5 10h14v11H5z M8 10V7a4 4 0 0 1 8 0v3 M12 14v3',
 unlock:'M5 10h14v11H5z M8 10V7a4 4 0 0 1 8 0 M12 14v3',
 delete:'M3 6h18 M9 6V3h6v3 M6 6l1 15h10l1-15 M10 10v7 M14 10v7',
 done:'M4 12l5 5L20 6'
};
export function classificationLabel(kind,value,hi=false){
 const list=kind==='land'?LAND_CLASSES:FEATURE_CLASSES,label=list.find(([key])=>key===value)?.[1]||'';
 return hi?(HI_WP[label]||label):label
}
export function PlotActions({R,plot:p,hi=false,onEdit,lock,remove,map=false,editing=false,busy=false,open=false}){
 const h=R.createElement;
 function action(icon,label,run,disabled){
  const title=label+' · '+p.name;
  return h('button',{type:'button',className:'wp-icon wp-'+icon,title,'aria-label':title,
   disabled:busy||disabled,onClick:()=>{if(!busy&&!disabled)run()}},
   h('svg',{viewBox:'0 0 24 24',width:18,height:18,fill:'none',stroke:'currentColor',strokeWidth:1.9,strokeLinecap:'round',strokeLinejoin:'round','aria-hidden':true},h('path',{d:icons[icon]})))
 }
 // The icon shows current lock state, the accessible label describes the action.
 return h('div',{role:'group',className:'wp-actions'+(map?' wp-map-actions':''),'aria-label':(hi?'प्लॉट विकल्प · ':'Plot actions · ')+p.name},
  map&&h('strong',{title:p.name},String(p.name).match(/(?:^|\s)([०-९0-9]+[a-z]?(?:\/[०-९0-9]+[a-z]?)*)(?:\s*\([^)]*\))?$/i)?.[1]||p.name),
  action(editing?'done':'edit',editing?(hi?'संपादन समाप्त':'Finish editing'):map?(hi?'नक्शे पर बदलें':'Edit on map'):(hi?'संपादित करें':'Edit'),onEdit,!!p.locked),
  action(p.locked?'lock':'unlock',p.locked?(hi?'अनलॉक':'Unlock'):(hi?'लॉक':'Lock'),()=>lock(p.id,!p.locked),open),
  action('delete',hi?'हटाएँ':'Delete',()=>{
   if(confirm(hi?'काम किए गए प्लॉट से '+p.name+' हटाएँ?':'Delete '+p.name+' from Worked Plots?'))remove(p.id)
  },!!p.locked))
}
// Display order only. The saved plot sequence controls geometry and exports.
export const latestRows=(rows,matches,filter)=>rows.filter(r=>matches(r.plot,filter)).reverse();
const natural=new Intl.Collator('en',{numeric:true,sensitivity:'base'});
function khesraKey(plot){
 const label=String(plot.name??'').replace(/[०-९]/g,d=>String(d.charCodeAt(0)-2406))
  .replace(/[⁄∕]/g,'/').replace(/\s*\/\s*/g,'/').trim();
 // Ignore display prefixes and layer annotations. Keep all subdivision parts.
 return label.match(/\d+[a-z]?(?:\/\d+[a-z]?)*/i)?.[0]||null
}
export function sortedRows(rows,matches,filter,order){
 const recent=latestRows(rows,matches,filter);
 if(order!=='asc'&&order!=='desc')return recent;
 const direction=order==='asc'?1:-1;
 return recent.map(row=>({row,key:khesraKey(row.plot)})).sort((a,b)=>{
  if(!a.key||!b.key)return Number(!a.key)-Number(!b.key)||natural.compare(a.row.plot.name,b.row.plot.name);
  return direction*natural.compare(a.key,b.key)
 }).map(item=>item.row)
}
export function Worked({R,plots,active,open,scale,total,setTotal,ready,close,focus,remove,lock,rename,editLayer,classify,filter,search,matches,checked,toggle,merge,convert,source,page,lockMap,unit,setUnit,units}){
 const [langTick,bumpLang]=R.useReducer(n=>n+1,0);
 R.useEffect(()=>{
  if(typeof MutationObserver==='undefined')return;
  const obs=new MutationObserver(bumpLang);
  obs.observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
  return()=>obs.disconnect()
 },[]);
 const isHi=typeof document!=='undefined'&&document.documentElement.lang==='hi';
 const t=s=>isHi?(HI_WP[s]||s):s;
 const h=R.createElement,btn=(text,onClick,disabled=false,extra={})=>h('button',{type:'button',onClick,disabled,...extra},text);
 const [classToolsEnabled,setClassToolsEnabled]=R.useState(()=>{try{return localStorage.getItem('bm-classification-tools')==='true'}catch{return false}});
 R.useEffect(()=>{const onToggle=e=>setClassToolsEnabled(typeof e.detail==='boolean'?e.detail:false);window.addEventListener('bm-classification-tools',onToggle);return()=>window.removeEventListener('bm-classification-tools',onToggle)},[]);
 const byClass=p=>classToolsEnabled&&p.classificationColorOptIn===true&&p.colorMode==='classification';
 const classUpdate=(plot,land,feature)=>{
  const manualColor=plot.manualColor||(plot.colorMode==='classification'?'':plot.color)||'#008369';
  const classificationColorOptIn=byClass(plot)&&!!(land||feature);
  classify?.(plot.id,{
   landClass:land||'',landClassSource:land?'manual':'',featureClass:feature||'',featureClassSource:feature?'manual':'',
   manualColor,classificationColorOptIn,color:classificationColorOptIn?(FEATURE_COLORS[feature]||LAND_COLORS[land]||manualColor):manualColor,colorMode:classificationColorOptIn?'classification':'manual'
  })
 };
 R.useEffect(()=>{
  for(const p of plots){
   const legacyAuto=p.colorMode==='classification'&&p.classificationColorOptIn!==true;
   if(p.classificationColorOptIn!==true&&!legacyAuto)continue;
   const hasClass=!!(p.landClass||p.featureClass),enabled=classToolsEnabled&&p.classificationColorOptIn===true&&hasClass;
   const manualColor=p.manualColor||(legacyAuto?'':p.color)||'#008369';
   const color=enabled?(FEATURE_COLORS[p.featureClass]||LAND_COLORS[p.landClass]||manualColor):manualColor;
   const colorMode=enabled?'classification':'manual';
   if(legacyAuto||p.colorMode!==colorMode||p.color!==color)classify?.(p.id,{manualColor,classificationColorOptIn:p.classificationColorOptIn===true,color,colorMode})
  }
 },[classToolsEnabled,plots,classify]);
 const [editing,setEditing]=R.useState(false),[error,setError]=R.useState(''),[renaming,renameId]=R.useState(null),[revision,refresh]=R.useReducer(n=>n+1,0);
 R.useEffect(()=>{window.addEventListener('bm-map-limit',refresh);return()=>window.removeEventListener('bm-map-limit',refresh)},[]);
 const {rows,count,worked,notice}=R.useMemo(()=>register(plots,open,scale),[plots,open,scale]);
 const {drawing,excluded}=R.useMemo(()=>reviewCounts(rows),[rows]);
 const ring=page?.bm&&limits(page.bm).map;
 const mapArea=R.useMemo(()=>ring&&scale>0&&validLoop(ring)?area(ring)*scale*scale:null,[ring,scale,revision]);
 const values=progress(total,worked),over=values?.remaining<0;
 const metric=(k,v)=>h('div',{className:'wp-line'},h('span',null,k),h('strong',null,v));
 const [order,setOrder]=R.useState('newest');
 const visible=R.useMemo(()=>sortedRows(rows,matches,filter,order),[rows,matches,filter,order]);
 const reveal=R.useRef(null);
 const [offset,setOffset]=R.useState(0),[expanded,expand]=R.useState(false);
 const scroll=R.useRef(null),pending=R.useRef(false);
 const size=50,start=Math.min(offset,Math.max(0,Math.floor((visible.length-1)/size)*size));
 const latest=rows.at(-1)?.plot.id;
 const previous=R.useRef({latest,open,active,rows});
 function goTop(){
  const el=scroll.current;
  pending.current=!el?.clientHeight;
  if(pending.current)return;
  el.scrollTop=0;
  if(reveal.current!=null){
   const target=el.querySelector('[data-latest]');
   if(!target)return;
   const box=target.getBoundingClientRect(),panel=el.getBoundingClientRect();
   if(box.bottom>panel.bottom)el.scrollTop=box.top-panel.top-8;
   reveal.current=null
  }
 }
 function showLatest(){
  reveal.current=null;setOrder("newest");
  if(filter)search('');
  setOffset(0);goTop()
 }
 // Mobile panes can have zero height while Map is open.
 R.useLayoutEffect(()=>{
  const el=scroll.current;
  if(!el||typeof ResizeObserver==='undefined')return;
  const observer=new ResizeObserver(()=>{if(pending.current)goTop()});
  observer.observe(el);return()=>observer.disconnect()
 },[]);
 R.useLayoutEffect(()=>{
  const prev=previous.current;
  previous.current={latest,open,active,rows};
  const added=latest!=null&&latest!==prev.latest&&!prev.rows.some(r=>r.plot.id===latest);
  const finished=prev.open!=null&&open==null&&prev.open===latest;
  if(added||finished){
   const index=visible.findIndex(r=>r.plot.id===latest);
   reveal.current=order==='newest'?null:latest;
   if(index<0&&filter){search('');return}
   setOffset(Math.floor(Math.max(0,index)/size)*size);goTop();return
  }
  if(active!==prev.active&&active!=null){
   const i=visible.findIndex(r=>r.plot.id===active);
   if(i>=0)setOffset(Math.floor(i/size)*size)
  }
 },[rows,open,active]);
 R.useLayoutEffect(()=>{
  const index=reveal.current==null?0:visible.findIndex(r=>r.plot.id===reveal.current);
  setOffset(Math.floor(Math.max(0,index)/size)*size);goTop()
 },[filter,order]);
 R.useLayoutEffect(()=>{goTop()},[start]);
 const retained=new Map((page?.bm?.changes?.land?.held||[]).filter(h=>h.workedId!=null).map(h=>[h.workedId,h.id]));
 const chosen=visible.filter(r=>checked.includes(r.plot.id));
 const submit=e=>{
  e.preventDefault();const data=new FormData(e.currentTarget);
  try{setTotal(mauja(data.get('amount'),data.get('unit')));setEditing(false);setError('')}catch(err){setError(err.message)}
 };
 return h('section',{className:'worked','aria-label':t('Worked Plots')},
  h('header',null,h('h2',null,t('Worked Plots')),rows.length>1&&h('select',{className:'wp-sort',value:order,'aria-label':isHi?'प्लॉट क्रम':'Sort worked plots',title:isHi?'प्लॉट क्रम':'Sort worked plots',onChange:e=>{reveal.current=null;setOrder(e.target.value)}},
    h('option',{value:'newest'},isHi?'नए पहले':'Newest first'),
    h('option',{value:'asc'},isHi?'खेसरा ↑':'Khesra ↑'),
    h('option',{value:'desc'},isHi?'खेसरा ↓':'Khesra ↓')),
   rows.length>1&&btn(isHi?'नवीनतम':'↑ Latest',showLatest,false,{className:'wp-latest',title:isHi?'नया प्लॉट देखें':'Clear search and show newest plot'}),btn('×',close,false,{'aria-label':'Close Worked Plots'})),
  h('div',{className:'wp-scroll',ref:scroll},
   h('section',{className:'wp-progress'},
    h('div',{className:'wp-line'},
     btn((isHi?'मौजा प्रगति':'Mauja progress')+(expanded?' ▴':' ▾'),()=>expand(!expanded),false,{className:'wp-toggle','aria-expanded':expanded}),
     !editing&&btn(t(total?'Edit Mauja Area':'Set Mauja Area'),()=>setEditing(true),!ready,{className:'wp-set'})),
    h('div',{className:'wp-line wp-figures'},h('span',null,count+(isHi?' प्लॉट':count===1?' plot':' plots')),h('strong',null,dec(worked)),values&&h('b',null,fmt(values.done,2)+'%')),
    values&&h('div',{className:'wp-track','aria-label':'Mauja completion'},h('i',{style:{width:Math.min(100,values.done)+'%',background:over?'#b9451f':undefined}})),
    over&&h('p',{role:'alert'},isHi?'कुल रकबे से '+dec(-values.remaining)+' अधिक।':'Worked area exceeds the Mauja total by '+dec(-values.remaining)+'.'),
    notice&&h('small',null,t(notice)),
    drawing&&h('small',{role:'status'},isHi?'प्लॉट बनाया जा रहा है':'Drawing in progress'),
    excluded>0&&h('small',null,isHi?excluded+' छोड़े गए · पंक्ति स्थिति देखें':excluded+' excluded · see row status'),
    editing&&h('form',{onSubmit:submit},h('div',{className:'wp-line'},h('input',{name:'amount',inputMode:'decimal',placeholder:t('Full Mauja area'),'aria-label':t('Full Mauja area'),required:true,autoFocus:true,defaultValue:total?.input||''}),h('select',{name:'unit','aria-label':'Mauja unit',defaultValue:total?.unit||'decimal'},h('option',null,'decimal'),h('option',null,'km²'))),error&&h('p',{role:'alert'},t(error)),h('button',{type:'submit',className:'wp-primary'},t('Save area')),btn(t('Cancel'),()=>{setEditing(false);setError('')})),
    expanded&&h('div',{className:'wp-details'},
    total&&metric(t('Total Mauja area'),dec(total.sqm)),
    total&&metric(t('Remaining area'),dec(values?.remaining)),
    values&&metric(isHi?'शेष प्रतिशत':'Remaining',fmt(values.left,2)+'%'),
    h('small',null,t('Closed plots added here count once, including locked plots.')),
    page?.bm&&(ring?metric(t(limits(page.bm).mauja?'Mauja on map':'Map boundary at scale'),dec(mapArea)):btn(t('Measure Mauja boundary'),lockMap,false,{title:'Detect or select the Mauja boundary and lock it to see its area.'})),
    page?.bm&&!ring&&h('small',null,t('Lock the Mauja outline to see its scaled area.')))),
   h('div',{className:'wp-line'},h('input',{type:'search',value:filter,placeholder:t('Search worked plots'),'aria-label':t('Search worked plots'),onChange:e=>search(e.target.value)}),
    h('select',{value:unit,onChange:e=>setUnit(e.target.value),title:'Map label unit','aria-label':'Map label unit'},...Object.keys(units).map(k=>h('option',{key:k,value:k},isHi?(units[k].hi||units[k].en):units[k].en)))),
   classToolsEnabled&&plots.length>0&&h('p',{className:'wp-class-note'},t('These are your manual map annotations. Verify land status against official records; colors are a visual key.')),
   (()=>{
    const entries=[
     ...LAND_CLASSES.filter(([v])=>plots.some(p=>byClass(p)&&p.landClass===v&&!p.featureClass)).map(([v,label])=>({label:t('Land class')+': '+t(label),color:LAND_COLORS[v]})),
     ...FEATURE_CLASSES.filter(([v])=>plots.some(p=>byClass(p)&&p.featureClass===v)).map(([v,label])=>({label:t('Map feature')+': '+t(label),color:FEATURE_COLORS[v]})),
    ];
    return classToolsEnabled&&entries.length?h('div',{className:'wp-class-key',role:'note','aria-label':isHi?'वर्ग रंग संकेत':'Classification color key'},...entries.map((entry,i)=>h('span',{key:i},h('i',{style:{backgroundColor:entry.color}}),entry.label))):null
   })(),
   page?.bm&&convert&&chosen.length>0&&h('div',{className:'wp-line',style:{position:'sticky',top:0,zIndex:2,background:'white',padding:'5px 0'}},
    btn((isHi?'ब्लू में बदलें':'Convert to Blue')+' ('+chosen.length+')',()=>convert(chosen.map(r=>r.plot)),!!open||chosen.length!==checked.length||chosen.some(r=>!r.box||r.plot.locked||retained.has(r.plot.id)),{className:'wp-primary'}),
    h('small',null,open?'Finish drawing first.':chosen.length!==checked.length?'Clear the search to review all selected plots.':chosen.some(r=>retained.has(r.plot.id))?'Already retained. Release in Plot Studio to replace.':chosen.some(r=>!r.box||r.plot.locked)?'Check the outline and lock.':isHi?'पुष्टि से पहले सीमा देखें।':'Review before applying.')),
   chosen.length>1&&btn((isHi?'चुने हुए मिलाएँ (':'Merge selected (')+chosen.length+')',()=>{if(confirm(isHi?'चुने हुए प्लॉट को एक सीमा में मिलाएँ?':'Merge the selected plots into one boundary?'))merge()},chosen.length!==checked.length||chosen.some(r=>r.plot.locked)),
   !visible.length&&h('p',null,t(rows.length?'No matching plots.':'Draw a plot or use Add to Plots in Edit PDF.')),
   visible.length>size&&h('div',{className:'wp-line'},btn(t('Previous'),()=>setOffset(start-size),!start),h('span',null,(start+1)+'–'+Math.min(start+size,visible.length)+' / '+visible.length),btn(t('Next'),()=>setOffset(start+size),start+size>=visible.length)),
   ...visible.slice(start,start+size).map(({plot:p,status,sqm})=>h('article',{key:p.id,'data-latest':p.id===latest?'':undefined,className:p.id===active?'wp-current':''},
    h('div',{className:'wp-line'},h('input',{type:'checkbox',checked:checked.includes(p.id),disabled:(p.locked&&!checked.includes(p.id))||p.id===open,onChange:()=>toggle(p.id),'aria-label':'Select '+p.name}),
     btn(p.name,()=>focus(p),false,{className:'wp-name',title:t('Open on map')}),h('b',null,dec(sqm))),
    retained.has(p.id)&&h('small',{style:{color:'#007962'}},(isHi?'ब्लू में सुरक्षित · SS ':'Retained on Blue · SS ')+retained.get(p.id)),
    classToolsEnabled&&h('div',{className:'wp-classification','aria-label':t('Land class')+' · '+p.name},
     ...[
      ['landClass','Land class',LAND_CLASSES],['featureClass','Map feature',FEATURE_CLASSES]
     ].map(([field,label,items])=>h('label',{key:field,className:'wp-class-field',title:p.locked?t('Unlock this plot before changing its classification.'):''},
      h('span',null,h('i',{style:{backgroundColor:classColor(field==='landClass'?'land':'feature',p[field])||'transparent'}}),t(label)),
      h('select',{value:p[field]||'',disabled:!!p.locked,'aria-label':t(label)+' · '+p.name,onChange:e=>classUpdate(p,field==='landClass'?e.target.value:p.landClass,field==='featureClass'?e.target.value:p.featureClass)},
       h('option',{value:''},t('Unclassified')),...items.map(([value,name])=>h('option',{key:value,value},t(name))))
     )),
     h('label',{className:'wp-class-field wp-class-mode',title:p.locked?t('Unlock this plot before changing its classification.'):''},
      h('span',null,t('Plot color mode')),
      h('select',{value:byClass(p)?'classification':'manual',disabled:!!p.locked||!(p.landClass||p.featureClass),'aria-label':t('Plot color mode')+' · '+p.name,onChange:e=>{const enabled=e.target.value==='classification',manualColor=p.manualColor||p.color||'#008369';classify?.(p.id,{manualColor,classificationColorOptIn:enabled,colorMode:enabled?'classification':'manual',color:enabled?(FEATURE_COLORS[p.featureClass]||LAND_COLORS[p.landClass]||manualColor):manualColor})}},
       h('option',{value:'manual'},t('Manual')),h('option',{value:'classification'},t('By class')))
     )
    ),
    h('div',{className:'wp-line'},
     h('div',{className:'wp-meta'},h('small',{title:source(p)},source(p)),h('small',{className:status==='Geometry checked'?'wp-ok':'wp-warn'},t(status))),
     h(PlotActions,{R,plot:p,hi:isHi,onEdit:()=>renameId(renaming===p.id?null:p.id),open:p.id===open,
      lock:(id,value)=>{renameId(null);lock(id,value)},remove})),
    renaming===p.id&&!p.locked&&h('form',{onSubmit:e=>{e.preventDefault();let data=new FormData(e.currentTarget);rename(p.id,data.get('name').trim()||p.name);editLayer(p.id,data.get('layer').trim());renameId(null)}},
     h('input',{name:'name',maxLength:60,defaultValue:p.name,'aria-label':t('Plot number')}),h('input',{name:'layer',placeholder:t('Layer'),defaultValue:p.layer||'','aria-label':t('Layer')}),
     h('button',{type:'submit'},t('Save')),btn(t('Cancel'),()=>renameId(null)),btn(t('Edit on map'),()=>{renameId(null);focus(p,true)},!!open))
   ))
  )
 )
}
