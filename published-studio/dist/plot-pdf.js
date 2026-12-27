import lib from './writer.js';
import {labelPoint} from './rakba-geometry.js';
import {dividers} from './line-style.js';
import {encodeLabel} from './map-labels.js';
import {printLabels} from './label-export.js';

const mm=72/25.4;
export async function plotPDF({plots,layout,center,rotation,north,title,unit,mpp,lengths,corners,division,marks},load){
 const doc=await lib.PDFDocument.create(),w=layout.page.w*mm,h=layout.page.h*mm;
 const page=doc.addPage([w,h]),k=layout.mmPerPx*mm,c=Math.cos(rotation),s=Math.sin(rotation);
 const point=p=>({x:w/2+k*(p.x*c-p.y*s-center.cx),y:(layout.box.y+layout.box.h/2)*mm+k*(p.x*s+p.y*c-center.cy)});
 const ink=lib.rgb(.11,.17,.36),jade=lib.rgb(.01,.42,.33),labels=[],other=[];
 function line(a,b,color=ink,thickness=.65){
  page.drawLine({start:{x:a.x,y:h-a.y},end:{x:b.x,y:h-b.y},color,thickness})
 }
 function label(text,x,y,size=9,align='center',angle=0,bold=false){
  if(!text)return;
  text=String(text);
  const l={group:'base',text,x,y,size,align,angle,bold,color:'#192858'};
  try{encodeLabel(text);labels.push(l)}catch{other.push(l)}
 }
 function path(ps,color){
  for(let i=1;i<ps.length;i++)line(point(ps[i-1]),point(ps[i]),color)
 }
 label(title||'BhuMitra',12*mm,15*mm,14,'left',0,true);
 label(layout.scale?'Scale 1:'+layout.scale:'Uncalibrated - not to scale',12*mm,h-12*mm,10,'left');
 label('BhuMitra PDF Studio',w-12*mm,h-12*mm,10,'right');
 const tip={x:w-18*mm,y:19*mm},u=north.x*c-north.y*s,v=north.x*s+north.y*c;
 line(tip,{x:tip.x-24*u,y:tip.y-24*v},jade,1.5);
 for(const sign of [-1,1])line(tip,{x:tip.x-7*u+sign*3*v,y:tip.y-7*v-sign*3*u},jade,1.5);
 label('N',tip.x+10*u,tip.y+10*v);
 for(const p of plots){
  const ps=p.points.map(point),at=labelPoint(ps);
  const split=division?.id===p.id;
  if(!split)label(p.name,at.x,at.y,10,'center',0,true);
  ps.forEach((a,i)=>{
   const b=ps[(i+1)%ps.length],dx=b.x-a.x,dy=b.y-a.y,d=Math.hypot(dx,dy);
   if(!d)return;
   line(a,b,ink,.85);
   if(corners)label('P'+(i+1),a.x+(a.x<at.x?-8:8),a.y+(a.y<at.y?-8:8),7);
   if(lengths&&mpp>0){
    const value=(d/k*mpp/unit.metres).toFixed(2)+' '+unit.label;
    label(value,(a.x+b.x)/2+dy/d*6,(a.y+b.y)/2-dx/d*6,7,'center',Math.atan2(dy,dx)*180/Math.PI+(dx<0?180:0))
   }
  });
  if(split){
   for(const ps of dividers(division))path(ps,jade);
   for(const part of division){
    const pos=point(labelPoint(part.points));
    label(part.label,pos.x,pos.y)
   }
  }
 }
 if(marks)for(const [i,m] of marks.measures.entries()){
  if(!m.pts?.length)continue;
  path(m.pts,jade);
  const a=point(m.pts[0]);label(marks.labels[i],a.x,a.y-8,8)
 }
 await printLabels(doc,page,labels,{convertToPdfPoint:(x,y)=>[x,h-y]},{scale:1},load);
 // Keep unsupported scripts readable via the browser's text shaper. Only
 // this individual label is an image, never the boundary or the page.
 for(const l of other){
  const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');
  const font=l.size*5+'px sans-serif';ctx.font=font;
  canvas.width=Math.ceil(ctx.measureText(l.text).width+10);canvas.height=Math.ceil(l.size*10);
  ctx.font=font;ctx.textBaseline='middle';ctx.fillStyle=l.color;ctx.fillText(l.text,5,canvas.height/2);
  const img=await doc.embedPng(canvas.toDataURL());
  const a=l.angle*Math.PI/180,dx=l.align==='center'?-img.width/10:l.align==='right'?-img.width/5:0,dy=img.height/10;
  page.drawImage(img,{x:l.x+dx*Math.cos(a)-dy*Math.sin(a),y:h-l.y-dx*Math.sin(a)-dy*Math.cos(a),width:img.width/5,height:img.height/5,rotate:lib.degrees(-l.angle)})
 }
 return doc.save()
}
