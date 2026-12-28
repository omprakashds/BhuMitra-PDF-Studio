import {renderer,length} from './pdf-objects.js';
// Pin coordinates stay in page space. The lens renders just the small PDF
// region around the picked vertex, independent of the size of the sheet.
export function magnifier(stage,page,vp,base,state){
 const el=document.createElement('div'),lens=document.createElement('canvas'),c=lens.getContext('2d');
 el.className='cad-lens';el.hidden=true;el.append(lens);stage.append(el);
 lens.width=lens.height=300;
 const label=document.createElement('small');label.textContent='4×';el.append(label);
 let timer,job,token=0;
 function stop(){clearTimeout(timer);job?.cancel();job=null;token++}
 function show(p,screen){
  stop();if(!p){el.hidden=true;return}
  el.hidden=false;el.style.left=screen.x>stage.clientWidth/2?'12px':'auto';el.style.right=screen.x<=stage.clientWidth/2?'12px':'auto';
  const t=token,{v,config,changes}=state(),z=8*v.scale,co=Math.cos(v.rotation)*z,si=Math.sin(v.rotation)*z;
  const tr=[co,si,-si,co,150-p.x*co+p.y*si,150-p.x*si-p.y*co];
  c.save();c.fillStyle='white';c.fillRect(0,0,300,300);c.setTransform(...tr);c.drawImage(base,0,0);c.restore();
  timer=setTimeout(async()=>{
   try{
    const canvas=document.createElement('canvas');canvas.width=canvas.height=300;
    const ctx=canvas.getContext('2d');ctx.bmEdits=renderer(changes,null);
    job=page.render({canvas,canvasContext:ctx,viewport:vp,transform:tr,intent:'print',bmEditor:true,...config?{optionalContentConfigPromise:Promise.resolve(config)}:{}});
    await job.promise;if(token===t)c.drawImage(canvas,0,0)
   }catch{}finally{if(token===t)job=null}
  },90)
 }
 return {show,close(){stop();el.remove()}}
}
export function drawPin(ctx,p,dpr,stage){
 const anchor={x:p.x,y:p.y+(p.y<54?40:-40)};
 ctx.save();ctx.setTransform(dpr,0,0,dpr,0,0);ctx.strokeStyle='#35358f';ctx.lineWidth=2;
 ctx.beginPath();ctx.moveTo(p.x,p.y);ctx.lineTo(anchor.x,anchor.y);ctx.stroke();
 ctx.beginPath();ctx.arc(anchor.x,anchor.y,12,0,2*Math.PI);ctx.fillStyle='#35358f';ctx.fill();ctx.strokeStyle='white';ctx.stroke();
 ctx.beginPath();ctx.arc(anchor.x,anchor.y,4,0,2*Math.PI);ctx.fillStyle='white';ctx.fill();ctx.restore();
 return anchor
}
export const dragThreshold=e=>e.pointerType==="touch"?8:e.pointerType==="pen"?3:4;
export function navigation(stage,live,isActive,cancel,watch){
 const fingers=new Map();let pinch=false,pan=null;
 function pair(){const [a,b]=fingers.values();return {x:(a.x+b.x)/2,y:(a.y+b.y)/2,d:length(a,b)}}
 const at=e=>{const b=stage.getBoundingClientRect();return{x:e.clientX-b.x,y:e.clientY-b.y}};
 function translate(dx,dy){const a=live(),v=a.viewport();a.setView({...v,tx:v.tx+dx,ty:v.ty+dy})}
 watch(stage,'pointerdown',e=>{
  if(!isActive()||e.target.closest('button,input,select,a'))return;
  if(e.pointerType==='touch'){
   fingers.set(e.pointerId,at(e));
   if(fingers.size>=2){cancel();pan=null;pinch=true;stage.setPointerCapture(e.pointerId);e.stopImmediatePropagation();e.preventDefault()}
  }else if(e.button===1){cancel();stage.setPointerCapture(e.pointerId);pan={id:e.pointerId,p:at(e)};e.stopImmediatePropagation();e.preventDefault()}
 });
 watch(stage,'pointermove',e=>{
  if(fingers.has(e.pointerId)){
   const before=fingers.size===2?pair():null;fingers.set(e.pointerId,at(e));
   if(pinch){
    if(before&&before.d>1){const after=pair();live().zoomAt(after.d/before.d,before);translate(after.x-before.x,after.y-before.y)}
    e.stopImmediatePropagation();return
   }
  }
  if(pan?.id===e.pointerId){const p=at(e);
   if(!pan.tap||length(p,pan.p)>=pan.threshold){
    pan.tap=null;translate(p.x-pan.p.x,p.y-pan.p.y);pan.p=p
   }
   e.stopImmediatePropagation()}
 });
 function release(e){
  fingers.delete(e.pointerId);
  if(pinch||pan?.id===e.pointerId)e.stopImmediatePropagation();
  if(!fingers.size)pinch=false;
  if(pan?.id===e.pointerId){
   const end=pan;pan=null;
   if(end.tap&&e.type==='pointerup'&&length(at(e),end.p)<end.threshold)end.tap()
  }
 }
 watch(stage,'pointerup',release);watch(stage,'pointercancel',release);
 return (e,p,tap)=>{pan={id:e.pointerId,p:at(e),threshold:dragThreshold(e),tap}}
}
