import {bounds} from './print-boundary.js';
import {key,edges,edgeId,labelPoint,check} from './rakba-geometry.js';
import {length,projectPoint} from './pdf-objects.js';

export function move(parts,ring,side,kind,offset){
 const [u,v]=side,shift=p=>({x:p.x+offset.x,y:p.y+offset.y});
 const dest=new Map();
 for(const p of kind==='edge'?side:[u]){
  const q=shift(p),border=edges(ring).filter(([a,b])=>length(p,projectPoint(p,a,b))<1e-6);
  const choices=border.map(([a,b])=>projectPoint(q,a,b)).sort((a,b)=>length(q,a)-length(q,b));
  dest.set(key(p),choices[0]||q)
 }
 return parts.map(ps=>edges(ps).flatMap(([a,b])=>{
  if(kind==='middle')return edgeId(a,b)===edgeId(u,v)?[a,shift({x:(u.x+v.x)/2,y:(u.y+v.y)/2})]:[a];
  return [dest.get(key(a))||a]
 }))
}

export function preview(svg,g,index,mode,f,notify,commit,marks=[]){
 svg.replaceChildren();svg.onpointerdown=svg.onpointermove=svg.onpointerup=svg.onpointercancel=null;
 if(!g?.ring)return;
 const box=bounds(g.mergedSS?[...g.ring,...g.linkedGreen.flatMap(c=>c.points)]:g.ring),z=Math.min(420/box.width,310/box.height);
 const X=p=>230+(p.x-box.x-box.width/2)*z,Y=p=>175+(p.y-box.y-box.height/2)*z;
 function tag(name,attrs){
  const e=document.createElementNS(svg.namespaceURI,name);
  for(const [k,v] of Object.entries(attrs))e.setAttribute(k,v);
  svg.append(e);return e
 }
 function path(ps,color,width,fill='none',dash='none'){
  return tag('path',{d:ps.map((p,i)=>(i?'L':'M')+X(p)+' '+Y(p)).join(' ')+' Z',stroke:color,'stroke-width':width,fill,'stroke-dasharray':dash})
 }
 let drag;
 function draw(item){
  svg.replaceChildren();
  if(mode!=='Green only')for(const r of g.rows)if(r.old)path(r.old,'#3360c6',2,'none','5 3');
  if(g.mergedSS&&mode!=='Green only')for(const copy of g.linkedGreen)for(const r of copy.rsPlots||[])path(r.points,'#bc2b42',2,'none','4 3');
  path(g.ring,'#bc2b42',5);
  function markers(){
   for(const m of marks){
    const color=m.blocked?'#b74b00':g.skipJoins?'#64748b':'#007766';
    tag('circle',{cx:X(m.target),cy:Y(m.target),r:6,stroke:color,'stroke-width':2.5,fill:'white','fill-opacity':.8,'pointer-events':'none'});
    tag('circle',{cx:X(m.p),cy:Y(m.p),r:2,fill:color,'pointer-events':'none'})
   }
  }
  if(mode!=='Blue only')for(const copy of g.linkedGreen||[]){
   path(copy.points,'#007d5d',2.5,'#00a6741f');
   const p=labelPoint(copy.points);
   tag('text',{x:X(p),y:Y(p),'font-size':13,'text-anchor':'middle','paint-order':'stroke',stroke:'white','stroke-width':3,fill:'#007d5d'}).textContent=copy.kind+' '+copy.id
  }
  if(!item?.parts||mode==='Blue only'){markers();return}
  for(const [i,p] of item.parts.entries()){
   path(p,item.ok?'#007d5d':'#c82c38',i===index?2.6:1.6,i===index?'#00a67428':!g.rows[i].old?'#efac2226':'none');
   const l=labelPoint(p);
   const t=tag('text',{x:X(l),y:Y(l),'font-size':13,'text-anchor':'middle','paint-order':'stroke',stroke:'white','stroke-width':3,fill:'#162f52'});
   t.textContent=g.rows[i].ss+(item.stats?' · '+item.stats[i].actual.toFixed(2):'')
  }
  if(!drag)markers();
  if(mode!=='Edit divisions'||drag||g.approved)return;
  const locks=g.locks;
  for(const {a,b} of item.internal||[]){
   const id=edgeId(a,b),fixed=locks.has(id),stroke=fixed?'#6c6587':'#00785c';
   function start(e,kind,u=a,v=b){
    e.preventDefault();
    if(g.locking){if(fixed)locks.delete(id);else locks.add(id);draw(item);return}
    if(fixed||[...locks].some(k=>k.split('/').includes(key(u))||kind==='edge'&&k.split('/').includes(key(v))))return;
    svg.setPointerCapture(e.pointerId);drag={kind,side:[u,v],start:local(e),id:e.pointerId}
   }
   const line=tag('line',{x1:X(a),x2:X(b),y1:Y(a),y2:Y(b),stroke,'stroke-width':10,'stroke-opacity':.42});
   line.onpointerdown=e=>start(e,'edge');
   for(const [u,v] of [[a,b],[b,a]])tag('circle',{cx:X(u),cy:Y(u),r:6,fill:'white',stroke,'stroke-width':2}).onpointerdown=e=>start(e,'point',u,v);
   if(length(a,b)*z>28)tag('circle',{cx:(X(a)+X(b))/2,cy:(Y(a)+Y(b))/2,r:6,fill:stroke,stroke:'white'}).onpointerdown=e=>start(e,'middle')
  }
 }
 const local=e=>new DOMPoint(e.clientX,e.clientY).matrixTransform(svg.getScreenCTM().inverse());
 svg.onpointermove=e=>{
  if(!drag||drag.id!==e.pointerId)return;
  const p=local(e),delta={x:(p.x-drag.start.x)/z,y:(p.y-drag.start.y)/z};
  if(Math.hypot(delta.x,delta.y)*z<1)return;
  drag.item=check(g,move(g.item.parts,g.ring,drag.side,drag.kind,delta),f);
  draw(drag.item);notify(drag.item.ok?'Release to keep the change':drag.item.reason)
 };
 svg.onpointerup=e=>{
  if(!drag||drag.id!==e.pointerId)return;
  const item=drag.item;drag=null;
  if(item?.ok)commit({...item,method:'Manual division'});else draw(g.item)
 };
 svg.onpointercancel=()=>{drag=null;draw(g.item)};
 draw(g.item)
}
