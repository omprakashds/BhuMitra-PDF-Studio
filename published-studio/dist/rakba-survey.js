import {r as react,t as dom} from './_next/static/chunks/framework-BzMsDkFz.js';
import {i as Survey,a as defaults,y as divide,x as lines,b as shapes,_ as locate,v as slide,S as relabel,u as roadSplit,c as roadInfo} from './_next/static/chunks/SurveyTools-B-7dt9Qu.js';
import {edges,check,labelPoint} from './rakba-geometry.js';
import {inside} from './pdf-offset.js';
import {length,area,projectPoint} from './pdf-objects.js';
import {factor} from './rakba-import.js';
const R=react(),h=R.createElement,fmt=n=>+n.toFixed(4);
const path=p=>'M'+p.map(v=>v.x+','+v.y).join('L')+'Z';
export function assign(g,pieces){
 const free=new Set(pieces.map((_,j)=>j));
 const ids=g.rows.map(r=>{
  const id=r.label?pieces.findIndex(p=>inside(p.points,r.label)):-1;
  return free.delete(id)?id:-1
 });
 const available=[...free].sort((a,b)=>area(pieces[a].points)-area(pieces[b].points));
 ids.map((_,i)=>i).filter(i=>ids[i]<0).sort((a,b)=>g.rows[a].target-g.rows[b].target)
 .forEach(i=>ids[i]=available.shift()??-1);
 return ids
}
export function draft(g,pieces,ids,f){
 if(pieces.length!==g.rows.length||ids.length!==g.rows.length||new Set(ids).size!==ids.length||ids.some(id=>!pieces[id]))throw Error('Use one separate piece per Excel row, including any common path.');
 if(pieces.some(p=>p.holes?.length))throw Error('An enclosed hole needs a separate boundary. Extend the cut to the RS edge.');
 const item=check(g,ids.map(id=>pieces[id].points),f);
 if(!item.ok)throw Error(item.reason+'. Adjust the cut or the SS assignments.');
 return {...item,method:'Batwara · '+ids.map((id,i)=>'SS '+g.rows[i].ss+' = '+pieces[id].label).join(', ')}
}
export function rank(g,f,options){
 return options.map(o=>{
  const ps=o.result.pieces,ids=assign(g,ps);
  let cost=Infinity;
  try{cost=draft(g,ps,ids,f).stats.reduce((a,m)=>a+m.pct,0)}catch{}
  return {o,cost}
 }).sort((a,b)=>Math.abs(a.cost-b.cost)<.00001?0:a.cost-b.cost).map(v=>v.o)
}
function move(g,x,cuts,scale){
 if(!x.road)return relabel(x,lines(g.ring,cuts));
 const v=x.road,res=roadSplit(x.within,x.roadPath,cuts,v.shares.map(a=>a.label),v.rastaSqm==null?[]:x.pieces.slice(0,1),(v.depthM||0)/scale);
 if(!res||res.shares.length!==v.shares.length)return null;
 return {...x,pieces:res.pieces,cuts:res.cuts,road:roadInfo(res,g.ring,scale,{...v,kind:'manual'})}
}
function Panel({g,scale,units,apply,close}){
 const ring=g.ring,f=factor(scale),n=g.rows.length;
 const plot=R.useMemo(()=>({id:'rs-'+g.id,name:'RS '+g.id,points:ring}),[]);
 const [form,formSet]=R.useState({...defaults,parts:String(Math.min(50,n)),ratio:g.rows.map(r=>r.target).join(':'),area:String(g.rows[0].target)});
 const [x,setX]=R.useState(null),[ids,setIds]=R.useState([]),[msg,say]=R.useState('Choose a method, then preview your division.');
 const [mode,start]=R.useState(''),[pts,put]=R.useState([]),[mark,place]=R.useState(null),[curve,bend]=R.useState(false),[lock,seal]=R.useState(false);
 const drag=R.useRef(null),pieces=x?.pieces||[],unit=units.length;
 const update=R.useCallback(p=>{setX(p);setIds(p?assign(g,p.pieces):[])},[]);
 const reset=m=>{put([]);start(m);say(m==='mark'?'Tap the point to keep.':m==='shape'?'Tap corners and finish the shape.':'Tap two points across the RS. Add points for bends.')};
 const calc=(a,b=curve)=>mode==='shape'?a.length>=3?shapes(ring,[...x?.shapes||[],a]):null:divide(ring,a,b);
 const drawing=pts.length>=2?calc(pts):null;
 const shown=drawing||x;
 const issue=R.useMemo(()=>{
  if(!x||mode||drag.current)return '';
  try{draft(g,pieces,ids,f);return ''}catch(err){return err.message}
 },[x,mode,ids]);
 const box=R.useMemo(()=>{const xs=ring.map(p=>p.x),ys=ring.map(p=>p.y),a=Math.min(...xs),b=Math.min(...ys),w=Math.max(...xs)-a,t=Math.max(...ys)-b,k=Math.max(w/420,t/320);return {k,v:[a-36*k,b-36*k,w+72*k,t+72*k].join(' ')}},[]);
 const k=box.k;
 function point(e){
  const svg=e.currentTarget;
  return new DOMPoint(e.clientX,e.clientY).matrixTransform(svg.getScreenCTM().inverse()).toJSON()
 }
 function down(e){
  if(drag.current)return;
  const p=point(e);
  if(mode==='mark'){place(p);start('');return}
  if(mode==='cut'||mode==='shape'){put([...pts,p]);return}
 }
 function handle(p,i,j,kind){
  return h('circle',{key:kind+i+'-'+j,cx:p.x,cy:p.y,r:5*k,stroke:'#008469',strokeWidth:2*k,fill:'white',style:{cursor:'grab'},onPointerDown:e=>{
   e.stopPropagation();e.currentTarget.ownerSVGElement.setPointerCapture(e.pointerId);drag.current={kind,i,j,x,pts}
  }})
 }
 function motion(e){
  const d=drag.current;if(!d)return;
  let p=point(e);
  if(d.kind==='pt'){put(d.pts.map((v,j)=>j===d.j?p:v));return}
  const orig=d.x,arr=d.kind==="translate"?orig.cuts:orig[d.kind],line=arr[d.i];
  if(d.kind==='cuts'&&(d.j===0||d.j===line.length-1)){
   const sides=edges(orig.within||ring);
   p=sides.map(([a,b])=>projectPoint(p,a,b)).sort((a,b)=>length(p,a)-length(p,b))[0]
  }
  if(d.kind==='translate'){
   const delta={x:p.x-d.origin.x,y:p.y-d.origin.y};
   const cuts=orig.cuts.map((l,i)=>i!==d.i?l:l.map(v=>({x:v.x+delta.x,y:v.y+delta.y})));
   const y=move(g,orig,cuts,scale);
   if(y&&y.pieces.length===orig.pieces.length)setX(y);
   return
  }
  const next=arr.map((l,i)=>i===d.i?l.map((v,j)=>j===d.j?p:v):l);
  const y=d.kind==='shapes'?shapes(ring,next):move(g,orig,next,scale);
  if(y&&y.pieces.length===orig.pieces.length)setX(y)
 }
 function measure(i,j,a,b){
  if(lock||mode||!x||x.road)return null;
  const info=locate(ring,x,i,j);if(!info||typeof info==='string')return null;
  const s=scale/unit.metres;
  return h('text',{key:i+'m'+j,x:(a.x+b.x)/2,y:(a.y+b.y)/2,fill:'#373297',style:{cursor:'pointer'},onPointerDown:e=>{
   e.stopPropagation();const v=prompt('Distance in '+unit.label+' from '+(info.fromCorner==null?'the adjacent cut':'P'+(info.fromCorner+1))+' (below '+fmt(info.max*s)+')',fmt(info.length*s));
   if(!v)return;const res=slide(ring,x,info,Number(v)/s);if(res)update(res);else say('That length does not give a valid division.')
  }},fmt(info.length*s))
 }
 function use(){
  try{if(pts.length)throw Error('Finish your drawing first.');apply(draft(g,pieces,ids,f));close()}catch(e){say(e.message)}
 }
 const btn=(label,fn,disabled=false)=>h('button',{onClick:fn,disabled},label);
 const finish=()=>{if(!drawing)return;update(drawing);put([]);start('');say('Review the SS assignments before returning to Excel.')};
 return h(R.Fragment,null,
 h('header',null,h('strong',null,'Batwara · RS '+g.id+' · '+fmt(area(ring)*f)+' decimal'),btn('Back to Excel',close)),
 h('div',{className:'bs-grid'},
 h('section',null,
 h('svg',{viewBox:box.v,onPointerDown:down,onPointerMove:motion,onLostPointerCapture:()=>drag.current=null,style:{fontSize:11*k},'aria-label':'RS division preview'},
 h('path',{d:path(ring),fill:'white',stroke:'#bd3343',strokeWidth:3*k}),
 g.rows.map((r,i)=>r.old&&h('path',{key:'b'+i,d:path(r.old),stroke:'#3569c1',strokeDasharray:4*k,strokeWidth:1.5*k,fill:'none'})),
 shown?.pieces.map((p,i)=>{
  const c=labelPoint(p.points);
  return h('g',{key:i},h('path',{d:[p.points,...p.holes||[]].map(path).join(''),fillRule:'evenodd',fill:i%2?'#756acd20':'#13ac8225',stroke:'#007a63',strokeWidth:1.7*k}),
  h('text',{x:c.x,y:c.y},(i+1)+' · '+fmt(p.area*f)+' dec'),
  !drawing&&edges(p.points).map(([a,b],j)=>measure(i,j,a,b)))
 }),
 ring.map((p,i)=>h('text',{key:'p'+i,x:p.x,y:p.y-5*k},'P'+(i+1))),
 g.rows.map((r,i)=>r.label&&h('text',{key:'ss'+i,x:r.label.x,y:r.label.y+13*k,fill:'#2559ab'},'SS '+r.ss)),
 mark&&h('circle',{cx:mark.x,cy:mark.y,r:4*k,fill:'#da6900'}),
 !mode&&!lock&&!x?.shapes&&!x?.road&&x?.cuts?.map((l,i)=>h('polyline',{key:'line'+i,points:l.map(p=>p.x+','+p.y).join(' '),stroke:'transparent',strokeWidth:10*k,fill:'none',style:{cursor:'move'},onPointerDown:e=>{
   e.stopPropagation();const svg=e.currentTarget.ownerSVGElement;svg.setPointerCapture(e.pointerId);
   drag.current={kind:'translate',i,x,origin:point({currentTarget:svg,clientX:e.clientX,clientY:e.clientY})}
  }})),
 !mode&&!lock&&(x?.shapes||x?.cuts||[]).flatMap((line,i)=>line.map((p,j)=>handle(p,i,j,x.shapes?'shapes':'cuts'))),
 pts.length>0&&h('polyline',{points:pts.map(p=>p.x+','+p.y).join(' '),fill:'none',stroke:'#5a48cb',strokeWidth:k}),
 pts.map((p,j)=>handle(p,0,j,'pt'))),
 mode&&h('div',null,mode!=='mark'&&btn('Undo point',()=>put(pts.slice(0,-1)),!pts.length),mode!=='mark'&&btn('Finish drawing',finish,!drawing),btn('Cancel drawing',()=>{start('');put([])})),
 h('p',{role:'status'},issue||msg),
 pieces.length>0&&h('div',null,h('b',null,pieces.length+' pieces · '+n+' Excel rows'),h('small',null,' Match each piece once. Include a row for any common path.'),
 g.rows.map((r,i)=>h('label',{className:'bs-row',key:i},'SS '+(r.ss||'?')+' · '+r.target+' dec',
 h('select',{value:ids[i],onChange:e=>{const a=+e.target.value;setIds(ids.map((id,j)=>j===i?a:id===a?ids[i]:id))}},h('option',{value:-1,disabled:true},'Choose piece'),pieces.map((p,j)=>h('option',{key:j,value:j},(j+1)+' · '+p.label+' · '+fmt(p.area*f)+' dec'))),
 ids[i]>=0&&'Δ '+fmt(pieces[ids[i]].area*f-r.target))),
 btn('Use in Excel review',use),h('small',null,' Blue lines change only after approval.'))),
 h('aside',{className:'split-pop'},h(Survey,{plot,rankOptions:opts=>rank(g,f,opts),dragHelp:'Drag the line or its ends to adjust areas.',mpp:scale,...units,partition:x,form,onForm:patch=>{formSet(v=>({...v,...patch}));if(patch.method){start('');put([])}},
 onPartition:update,onApplyPartition:use,applyLabel:'Use in Excel review',onStartCut:()=>reset('cut'),cutActive:mode==='cut',onStartPiece:()=>reset('shape'),pieceActive:mode==='shape',
 onRemoveLastPiece:()=>update(shapes(ring,x.shapes.slice(0,-1))),onRemoveLastCut:()=>update(x.road?null:lines(ring,x.cuts.slice(0,-1))),
 mark:{point:mark,active:mode==='mark',onStart:()=>reset('mark'),onClear:()=>place(null)},cutCurved:curve,onCutCurved:bend,cutsLocked:lock,onCutsLocked:seal,onStatus:say}))))
}
export function openSurvey(g,scale,units,apply){
 const d=document.createElement('dialog');d.className='bs-survey';document.body.append(d);
 const root=dom().createRoot(d);
 d.onclose=()=>{root.unmount();d.remove()};
 d.showModal();root.render(h(Panel,{g,scale,units,apply,close:()=>d.close()}))
}
