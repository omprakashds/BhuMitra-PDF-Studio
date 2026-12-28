import {validLoop} from './pdf-objects.js';
export const bounds=points=>{
 let x=Infinity,y=Infinity,r=-Infinity,b=-Infinity;
 for(const p of points){x=Math.min(x,p.x);y=Math.min(y,p.y);r=Math.max(r,p.x);b=Math.max(b,p.y)}
 return {x,y,width:r-x,height:b-y}
};
export function boundaryInfo(points,page,allowOutside=false){
 const vp=page.getViewport({scale:page.bm.scale});
 if(!validLoop(points)||!allowOutside&&points.some(p=>p.x<0||p.y<0||p.x>vp.width+.01||p.y>vp.height+.01))throw Error('Choose a closed boundary inside the map without crossing its sides.');
 const pdf=points.map(p=>{const [x,y]=vp.convertToPdfPoint(p.x,p.y);return {x,y}});
 const b=bounds(points),unit=25.4/72/page.bm.scale;
 return {pdf,box:bounds(pdf),mm:[b.width*unit,b.height*unit]}
}
export function rectangle(a,b){
 return [a,{x:b.x,y:a.y},b,{x:a.x,y:b.y}]
}
export function chooseBoundary({page,live,polygon,previous,describe,done,title,review}){
 const stage=document.querySelector('.map-stage'),vp=page.getViewport({scale:page.bm.scale});
 const d=document.createElement('dialog');d.className='crop-editor';
 d.innerHTML='<canvas></canvas><section><b></b><button>Pan</button><button aria-label="Zoom out">−</button><button aria-label="Zoom in">+</button><button>Undo</button><button>Clear</button><button>Cancel</button><button class="use">Use boundary</button><span></span></section>';
 const [pan,minus,plus,undo,clear,cancel,use]=d.querySelectorAll('button'),c=d.querySelector('canvas'),ctx=c.getContext('2d'),note=d.querySelector('span');
 d.querySelector('b').textContent=title||(polygon?'Print polygon':'Print rectangle');
 const instructions=polygon?'Tap each corner. Drag a point to adjust.':'Drag across the plots or tap two opposite corners.';
 let points=previous?.map(({x,y})=>({x,y}))||[],panning=false,drag=null,frame,last='',saved=false;
 const history=[];
 let switching=null;
 if(review){
  panning=true;pan.hidden=clear.hidden=undo.hidden=true;
  use.textContent='Lock whole mauja';
  const label=document.createElement('strong');
  label.textContent='Outline '+(review.index+1)+' of '+review.count;
  pan.before(label);
  if(review.count>1){
   for(const [text,delta] of [['Previous',-1],['Next',1]]){
    const b=document.createElement('button');b.textContent=text;
    b.onclick=()=>{switching=(review.index+delta+review.count)%review.count;d.close()};
    pan.before(b)
   }
  }
 }
 const matrix=()=>{const v=live().viewport();return new DOMMatrix().translate(v.tx,v.ty).rotate(v.rotation*180/Math.PI).scale(v.scale)};
 const local=e=>{const b=c.getBoundingClientRect();return {x:e.clientX-b.left,y:e.clientY-b.top}};
 const world=p=>{
  const q=matrix().inverse().transformPoint(p);
  return {x:Math.max(0,Math.min(vp.width,q.x)),y:Math.max(0,Math.min(vp.height,q.y))}
 };
 const current=()=>polygon||points.length<2?points:rectangle(...points);
 function paint(){
  const w=c.clientWidth,h=c.clientHeight,z=window.devicePixelRatio||1;
  if(!w||!h)return;
  c.width=w*z;c.height=h*z;ctx.scale(z,z);
  const m=matrix(),ps=current().map(p=>m.transformPoint(p));
  const ok=review||ps.length>=3&&validLoop(current());
  ctx.beginPath();ps.forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));
  if(ps.length>=3)ctx.closePath();
  ctx.strokeStyle=ok?'#008a6f':'#4139af';ctx.lineWidth=2.5;ctx.stroke();
  if(ok){ctx.rect(0,0,w,h);ctx.fillStyle='#10153264';ctx.fill('evenodd')}
  if(!review)for(const {x,y} of ps){
   ctx.beginPath();ctx.arc(x,y,6,0,Math.PI*2);ctx.fillStyle='#fff';ctx.fill();ctx.stroke()
  }
  use.disabled=!ok;undo.disabled=!history.length;
  note.textContent=review?describe(current()):panning?'Drag the sheet. Tap Pan again to resume selection.':ok?describe(current()):ps.length>=3?'The sides cross. Adjust a corner.':instructions;
  pan.setAttribute('aria-pressed',String(panning));c.style.cursor=panning?'grab':'crosshair'
 }
 function tick(){
  const b=stage.getBoundingClientRect(),v=live().viewport(),key=[b.x,b.y,b.width,b.height,v.tx,v.ty,v.scale,v.rotation].join(',');
  if(last!==key){
   last=key;Object.assign(d.style,{left:b.x+'px',top:b.y+'px',width:b.width+'px',height:b.height+'px'});paint()
  }
  frame=requestAnimationFrame(tick)
 }
 c.onpointerdown=e=>{
  if(drag||e.button!==0)return;
  const p=local(e),m=matrix(),at=world(p);
  drag={id:e.pointerId,p,pan:panning,v:live().viewport()};c.setPointerCapture(e.pointerId);
  if(panning)return;
  history.push(points.slice());
  const i=current().findIndex(q=>{const r=m.transformPoint(q);return Math.hypot(p.x-r.x,p.y-r.y)<15});
  if(polygon){drag.index=i<0?points.length:i;if(i<0)points.push(at)}
  else if(i>=0&&points.length===2){points=[current()[(i+2)%4],current()[i]];drag.index=1}
  else if(points.length===1){points.push(at);drag.index=1}
  else{points=[at];drag.index=1}
  paint()
 };
 c.onpointermove=e=>{
  if(e.pointerId!==drag?.id)return;
  const p=local(e),dx=p.x-drag.p.x,dy=p.y-drag.p.y;
  if(drag.pan){const v=drag.v;live().setView({...v,tx:v.tx+dx,ty:v.ty+dy});return}
  if(Math.hypot(dx,dy)<3)return;
  points[drag.index]=world(p);paint()
 };
 c.onpointerup=e=>{if(drag?.id===e.pointerId)drag=null};
 c.onpointercancel=e=>{if(drag?.id===e.pointerId){if(!drag.pan)points=history.pop();drag=null;paint()}};
 c.onwheel=e=>{e.preventDefault();live().zoomAt(e.deltaY<0?1.2:1/1.2,local(e))};
 pan.onclick=()=>{panning=!panning;paint()};
 plus.onclick=minus.onclick=e=>live().zoomAt(e.currentTarget===plus?1.35:1/1.35,{x:c.clientWidth/2,y:c.clientHeight/2});
 undo.onclick=()=>{if(history.length)points=history.pop();paint()};
 clear.onclick=()=>{history.push(points.slice());points=[];paint()};
 use.onclick=()=>{saved=true;d.close()};cancel.onclick=()=>d.close();
 d.onkeydown=e=>e.stopPropagation();
 d.onclose=()=>{cancelAnimationFrame(frame);d.remove();if(switching!==null)return review.change(switching);done(saved?current():null)};
 document.body.append(d);d.showModal();tick()
}
