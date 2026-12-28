import {desktopGuidance} from './desktop-guidance.js';
import {area,length,edges,validLoop} from './pdf-objects.js';
const commands={
 Move:['dx','dy'],Copy:['dx','dy'],'Linear array':['dx','dy','count'],Rotate:['angle','pivot'],'Polar array':['angle','count','pivot'],Scale:['factor','pivot'],Mirror:['axis','pivot'],'Stretch vertex':['dx','dy'], 'Shift edge':['dx','dy'],'Set edge length':['distance'],'Set direction':['bearing'],'Lengthen':['delta'],Trim:[],Extend:[]
};
const sub=(a,b)=>({x:a.x-b.x,y:a.y-b.y});
const cross=(a,b)=>a.x*b.y-a.y*b.x;
function limit(obj,others,i,extend){
 const pts=obj.points;
 if(obj.closed||![0,pts.length-1].includes(i))throw Error('Pick the first or last endpoint of an open line.');
 const end=pts[i],start=pts[i===0?1:i-1],dir=sub(end,start);
 let best=null;
 for(const o of others){
  if(o.type!=='line'||o.group!==obj.group||o===obj)continue;
  for(const [a,b] of edges(o)){
   const v=sub(b,a),w=sub(a,start),den=cross(dir,v);
   if(Math.abs(den)<1e-10)continue;
   const t=cross(w,v)/den,u=cross(w,dir)/den;
   if(u< -1e-8||u>1+1e-8||t<=1e-8||(extend?t<=1+1e-8:t>=1-1e-8))continue;
   if(best===null||Math.abs(1-t)<Math.abs(1-best))best=t
  }
 }
 if(best===null)throw Error('No crossing line found on this layer in that direction.');
 return {x:start.x+best*dir.x,y:start.y+best*dir.y}
}
export function transform(o,others,op,v){
 const ps=o.points,a=ps[v.edge],j=(v.edge+1)%ps.length,b=ps[j],n=length(a,b);
 const centre=ps.reduce((s,p)=>({x:s.x+p.x/ps.length,y:s.y+p.y/ps.length}),{x:0,y:0});
 const pivot=v.pivot==='Centre'?centre:ps[v.vertex]||a;
 const copies=['Polar array','Linear array','Copy'].includes(op);
 const count=op.endsWith('array')?v.count:1;
 if(!Number.isInteger(count)||count<1||count>50)throw Error('Choose 1–50 copies.');
 if(op==='Scale'&&!(v.factor>0))throw Error('Scale factor must be positive.');
 if(['Stretch vertex','Trim','Extend'].includes(op)&&v.vertex<0)throw Error('Select a corner or endpoint first.');
 const paths=[];
 for(let k=1;k<=count;k++){
  const r=v.angle*k*Math.PI/180,c=Math.cos(r),s=Math.sin(r);
  const path=ps.map((p,i)=>{
   const d=sub(p,pivot);
   if(op==='Rotate'||op==='Polar array')return {x:pivot.x+c*d.x+s*d.y,y:pivot.y-s*d.x+c*d.y};
   if(op==='Scale')return {x:pivot.x+d.x*v.factor,y:pivot.y+d.y*v.factor};
   if(op==='Mirror')return {x:pivot.x+(v.axis==='Vertical'?-d.x:d.x),y:pivot.y+(v.axis==='Horizontal'?-d.y:d.y)};
   if(['Move','Copy','Linear array'].includes(op)||op==='Stretch vertex'&&i===v.vertex||op==='Shift edge'&&(i===v.edge||i===j))return {x:p.x+v.dx*k,y:p.y-v.dy*k};
   if((op==='Trim'||op==='Extend')&&i===v.vertex)return limit(o,others,i,op==='Extend');
   if(i===j){
    if(op==='Set direction')return {x:a.x+n*Math.sin(v.bearing*Math.PI/180),y:a.y-n*Math.cos(v.bearing*Math.PI/180)};
    if(op==='Set edge length'||op==='Lengthen'){
     const size=op==='Lengthen'?n+v.delta:v.distance;
     if(!(size>0&&n>0))throw Error('The new length must be positive.');
     return {x:a.x+(b.x-a.x)*size/n,y:a.y+(b.y-a.y)*size/n}
    }
   }
   return {x:p.x,y:p.y}
  });
  if(o.closed&&!validLoop(path)||path.some((p,i)=>i&&length(p,path[i-1])<1e-6))throw Error('That edit crosses or collapses the boundary.');
  paths.push(path)
 }
 return {paths,copies}
}
export function modify(o,others,edge,vertex,mpp,unit,vp,format,apply){
 const d=document.createElement('dialog');d.className='studio-dialog modify-dialog';
 d.innerHTML='<h2>Modify PDF geometry</h2><p></p><label>Operation<select></select></label><div class="mod-fields"></div><strong></strong><canvas width="720" height="230"></canvas><small>Grey shows the source. Green shows the result. Changes affect this object only. Distances use the current sheet scale.</small><footer><button>Cancel</button><button class="primary">Apply</button></footer>';
 desktopGuidance(d,'Moving, rotating, scaling or shifting an edge needs careful numeric entry and a close geometry check. Zoom in on mobile and confirm the selected plot before applying.','प्लॉट को खिसकाने, घुमाने, स्केल करने या किनारा बदलने में सटीक संख्या और ज्यामिति की जाँच ज़रूरी है। मोबाइल पर ज़ूम करें और लागू करने से पहले चुना प्लॉट देखें।');
 const $=s=>d.querySelector(s),sel=$('select'),unitLabel=unit.selectedOptions[0].textContent,fields=$('.mod-fields'),ok=$('.primary'),msg=$('strong'),c=$('canvas').getContext('2d');
 const names={dx:'Right (+) / left (−)',dy:'Up (+) / down (−)',count:'New copies',factor:'Scale factor',angle:'Angle ° CCW',distance:'New length',delta:'Change (+/−)',bearing:'Clockwise ° from sheet top'};
 const defaults={dx:10,dy:0,count:3,factor:1.1,angle:90,delta:5,distance:10,bearing:0};
 const lengths=['dx','dy','distance','delta'];
 $('p').textContent='Edge '+(edge+1)+' → '+((edge+1)%o.points.length+1)+(vertex>=0?' · Vertex '+(vertex+1):'');
 for(const op of Object.keys(commands))sel.add(new Option(op,op));
 let result;
 function preview(){
  const v={edge,vertex};ok.disabled=true;result=null;c.clearRect(0,0,720,230);
  try{
   for(const f of commands[sel.value]){
    const raw=$('[name="'+f+'"]').value;
    if(f==='pivot'||f==='axis'){v[f]=raw;continue}
    if(!raw||!Number.isFinite(+raw))throw Error('Enter a number in each field.');
    if(lengths.includes(f)&&!(mpp>0))throw Error('Set the map scale first.');
    v[f]=+raw*(lengths.includes(f)?Number(unit.value)/mpp:1)
   }
   const resultSet=transform(o,others,sel.value,v),paths=resultSet.paths,all=[o.points,...paths].flat();
   if(all.some(p=>!Number.isFinite(p.x+p.y)||p.x<0||p.y<0||p.x>vp.width||p.y>vp.height))throw Error('The edited geometry must stay on the PDF page.');
   const bounds=all.reduce((b,p)=>[Math.min(b[0],p.x),Math.min(b[1],p.y),Math.max(b[2],p.x),Math.max(b[3],p.y)],[Infinity,Infinity,-Infinity,-Infinity]);
   const [x,y,r,b]=bounds,z=Math.min(670/(r-x||.01),180/(b-y||.01));
   [o.points,...paths].forEach((ps,i)=>{
    c.beginPath();ps.forEach((p,j)=>c[j?'lineTo':'moveTo'](360+(p.x-(x+r)/2)*z,115+(p.y-(y+b)/2)*z));if(o.closed)c.closePath();
    c.strokeStyle=i?'#007960':'#a3abc4';c.lineWidth=i?3:6;c.stroke()
   });
   msg.textContent=o.closed&&mpp?format(area(paths[0])*mpp*mpp):'Preview · '+paths.length+' '+(resultSet.copies?'copies':'object');
   result=resultSet;ok.disabled=false
  }catch(e){msg.textContent=e.message}
 }
 function fieldsFor(){
  fields.replaceChildren();
  for(const f of commands[sel.value]){
   const label=document.createElement('label'),options=f==='pivot'?['Centre','Selected vertex or edge start']:f==='axis'?['Vertical','Horizontal']:null;
   label.textContent=(names[f]||f)+(lengths.includes(f)?' ('+unitLabel+')':'');
   const el=document.createElement(options?'select':'input');el.name=f;
   if(options)for(const x of options)el.add(new Option(x,x));
   else {el.type='number';el.step='any';el.value=defaults[f]}
   label.append(el);fields.append(label)
  }
  preview()
 }
 sel.onchange=fieldsFor;fields.oninput=preview;fieldsFor();
 $('button').onclick=()=>d.close();ok.onclick=()=>{preview();if(result){apply(result);d.close()}};
 d.onclose=()=>d.remove();d.onkeydown=e=>e.stopPropagation();document.body.append(d);d.showModal()
}
