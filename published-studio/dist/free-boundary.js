import {area,edges,length,nodeId,projectPoint,validLoop} from './pdf-objects.js';
import {inside} from './pdf-offset.js';
import {bounds} from './print-boundary.js';

const sides=points=>edges({points,closed:true});
const key=(a,b)=>[nodeId(a),nodeId(b)].sort().join('/');
const middle=(a,b)=>({x:(a.x+b.x)/2,y:(a.y+b.y)/2});
export function freeMatch(r,handles,blue){
 const source=r.blue,points=handles.map(h=>h.to),moves=new Map(),inserts=[];
 if(!validLoop(points))throw Error('Move the point back so the boundary does not cross itself.');
 if(!r.blueLabels?.length||r.blueLabels.some(l=>!inside(points,l)))throw Error('Keep the SS number inside its plot.');
 if(blue.labels.some(l=>!inside(source,l)&&inside(points,l)))throw Error('Another SS number would enter this plot.');
 const spans=new Set(blue.segments.map(e=>key(e.a,e.b)));
 for(const [i,[u,v]] of sides(source).entries()){
  if(!spans.has(key(u,v)))throw Error('This side is incomplete. Use Edit PDF to join its lines first.');
  const ps=handles.filter(h=>h.side===i).map(h=>h.from);
  if(ps.length)inserts.push({u,v,ps})
 }
 const shift=Math.max(...handles.map(h=>length(h.from,h.to)));
 if(shift<1e-6)throw Error('Drag a point before saving.');
 for(const {from,to} of handles){
  const id=nodeId(from);
  if(moves.has(id))throw Error('These points are too close together.');
  moves.set(id,{x:to.x,y:to.y})
 }
 const delta=area(points)-area(source);
 return {...r,baseMatch:r.baseMatch||r,manual:true,chosen:true,skipped:false,keep:'',moves,inserts,shift,delta,areaChange:100*delta/area(source),adjusted:[],status:'Manual',note:'Manually adjusted SS boundary'}
}

export function freeBoundary(r,blue,scale,T,accept){
 const d=document.createElement('dialog');
 d.className='studio-dialog rs-guide free-boundary';
 d.innerHTML=`<header><h2>${T('Free edit','सीमा बदलें')} · RS <span></span></h2><button data-close>${T('Cancel','रद्द')}</button></header>
 <p>${T('Drag a blue circle to move a corner. Drag a green midpoint to add a corner. Red is the reference.','नीला बिंदु खिसकाएँ। नया कोना बनाने के लिए बीच का हरा बिंदु खींचें। लाल रेखा संदर्भ है।')}</p>
 <div class="g-line"><button data-minus aria-label="Zoom out">−</button><button data-plus aria-label="Zoom in">+</button><button data-fit>${T('Fit','पूरा')}</button><label><input type="checkbox" checked> ${T('Snap to red','लाल से जोड़ें')}</label></div>
 <svg viewBox="0 0 560 380" style="width:100%;height:min(50dvh,470px);max-height:none;background:#f7fafc;touch-action:none;cursor:grab"></svg>
 <b></b><output role="status"></output>
 <footer><button data-undo>${T('Undo','पूर्ववत')}</button><button data-reset>${T('Reset','रीसेट')}</button><button class="primary" data-apply>${T('Use my boundary','मेरी सीमा रखें')}</button></footer>`;
 const get=s=>d.querySelector(s),svg=get('svg'),msg=get('output'),history=[];
 get('span').textContent=r.id;
 function initial(use){
  const out=[];
  for(const [i,[u,v]] of sides(r.blue).entries()){
   out.push({from:u,to:use?r.moves.get(nodeId(u))||u:u,corner:i});
   if(use)for(const p of r.inserts?.find(s=>key(s.u,s.v)===key(u,v))?.ps.slice().sort((a,b)=>length(u,a)-length(u,b))||[])out.push({side:i,from:p,to:r.moves.get(nodeId(p))})
  }
  return out
 }
 let handles=initial(!!r.moves&&(r.manual||r.chosen)),drag,z,cx,cy;
 const box=bounds([...r.blue,...r.red]),fit=Math.min(480/box.width,310/box.height);
 const x=p=>280+(p.x-cx)*z,y=p=>190+(p.y-cy)*z;
 function home(){cx=box.x+box.width/2;cy=box.y+box.height/2;z=fit;paint()}
 function tag(name,attrs){
  const e=document.createElementNS(svg.namespaceURI,name);
  for(const [k,v] of Object.entries(attrs))e.setAttribute(k,v);
  svg.append(e);return e
 }
 function paint(){
  svg.replaceChildren();
  const ps=handles.map(h=>h.to);
  function line(points,stroke,w,closed=false,fill='none'){
   tag('path',{d:points.map((p,i)=>(i?'L':'M')+x(p)+' '+y(p)).join(' ')+(closed?'Z':''),stroke,'stroke-width':w,fill})
  }
  const move=new Map(handles.map(h=>[nodeId(h.from),h.to]));
  for(const pair of r.context||[])line(pair.map(p=>move.get(nodeId(p))||p),'#a9bcd8',1.5);
  line(r.red,'#cc283c',3,true);line(ps,'#1858bf',2,true,'#16807510');
  for(const l of r.blueLabels||[])tag('text',{x:x(l),y:y(l),'text-anchor':'middle',fill:'#193678'}).textContent=l.value;
  for(const [i,[a,b]] of sides(ps).entries()){
   const m=middle(a,b);
   if(length(a,b)*z>28)tag('circle',{cx:x(m),cy:y(m),r:6,fill:'#008469',stroke:'white','stroke-width':2,'data-side':i})
  }
  ps.forEach((p,i)=>tag('circle',{cx:x(p),cy:y(p),r:6,stroke:'#164bb8',fill:'white','stroke-width':3,'data-point':i}));
  get('b').textContent='SS · '+[r.blue,ps].map(p=>(area(p)*(scale||1)**2).toFixed(2)).join(' → ')+(scale?' m²':' px²');
  get('[data-undo]').disabled=!history.length
 }
 function uv(e){return new DOMPoint(e.clientX,e.clientY).matrixTransform(svg.getScreenCTM().inverse())}
 svg.onpointerdown=e=>{
  if(drag)return;
  const {side,point}=e.target.dataset;
  drag={id:e.pointerId,start:uv(e),cx,cy,before:handles.slice(),i:point==null?null:+point,side};
  svg.setPointerCapture(e.pointerId);msg.textContent=''
 };
 svg.onpointermove=e=>{
  if(!drag||drag.id!==e.pointerId)return;
  const p=uv(e),dx=p.x-drag.start.x,dy=p.y-drag.start.y;
  if(!drag.changed&&Math.hypot(dx,dy)<2)return;
  if(drag.side!=null){
   const i=+drag.side,a=handles[i],b=handles[(i+1)%handles.length];
   drag.i=i+1;drag.side=null;
   handles.splice(drag.i,0,{from:middle(a.from,b.from),to:middle(a.to,b.to),side:a.side??a.corner})
  }
  drag.changed=true;
  if(drag.i==null){cx=drag.cx-dx/z;cy=drag.cy-dy/z;paint();return}
  const q={x:cx+(p.x-280)/z,y:cy+(p.y-190)/z};
  let to=q,limit=12/z;
  if(get('input').checked)for(const [a,b] of sides(r.red)){
   const t=projectPoint(q,a,b),dist=length(t,q);
   if(dist<limit){to=t;limit=dist}
  }
  handles[drag.i]={...handles[drag.i],to};paint()
 };
 svg.onpointerup=e=>{if(drag?.id===e.pointerId){if(drag.changed&&drag.i!=null)history.push(drag.before);drag=null;paint()}};
 svg.onpointercancel=()=>{if(drag)handles=drag.before;drag=null;paint()};
 const zoom=f=>{z=Math.min(fit*256,Math.max(fit,z*f));paint()};
 get('[data-minus]').onclick=()=>zoom(.5);get('[data-plus]').onclick=()=>zoom(2);get('[data-fit]').onclick=home;
 svg.onwheel=e=>{e.preventDefault();const p=uv(e),prior=z;zoom(e.deltaY<0?1.3:1/1.3);cx+=(p.x-280)*(1/prior-1/z);cy+=(p.y-190)*(1/prior-1/z);paint()};
 get('[data-undo]').onclick=()=>{if(history.length)handles=history.pop();msg.textContent='';paint()};
 get('[data-reset]').onclick=()=>{history.push(handles);handles=initial(false);msg.textContent='';home()};
 get('[data-close]').onclick=()=>d.close();
 get('[data-apply]').onclick=()=>{
  try{accept(freeMatch(r,handles,blue));d.close()}catch(err){msg.textContent=err.message}
 };
 d.onkeydown=e=>e.stopPropagation();d.onclose=()=>d.remove();document.body.append(d);d.showModal();home()
}
