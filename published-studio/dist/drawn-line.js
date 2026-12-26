// Drawn strokes live in sheet coordinates. Reuse the editor's existing
// path patches and history without requiring a source path on this layer.
import {resolvePen} from './line-style.js';
export const identity={a:1,b:0,c:0,d:1,e:0,f:0,inverse(){return this}};
export function newStroke(changes,points,closed,group,ink,width,id=crypto.randomUUID(),independent=false){
 if(!/^#[0-9a-f]{6}$/i.test(ink)||!(width>=0&&Number.isFinite(width)&&(!independent||width>=.01&&width<=10)))throw Error('Choose a line width up to 10 mm.');
 const stroke={key:'copy/'+id,source:'draw/'+group+'/'+id,draw:{group,ink,width,independent},linked:true,closed,points:points.map(({x,y})=>({x,y}))};
 return {...changes,copies:[...(changes.copies||[]),stroke]}
}
export function drawnObjects(changes){
 return (changes.copies||[]).filter(c=>c.draw).map(c=>({
  ...c,type:'line',index:0,group:c.draw.group,m:identity,ink:c.draw.ink,inherit:false,
  original:c.points,points:c.points.map((p,at)=>({...(changes[c.key]?.[at]||p),at}))
 }))
}
export function drawStroke(ctx,o,bm){
 const style=bm.styles?.[o.group];
 ctx.save();ctx.beginPath();
 o.points.forEach(({x,y},i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));
 if(o.closed)ctx.closePath();
 ctx.globalAlpha*=(style?.opacity??100)/100;
 ctx.lineJoin=ctx.lineCap='round';
 const pen=resolvePen(o.draw,bm.styles);ctx.strokeStyle=pen.ink;
 ctx.lineWidth=pen.width*72/25.4*bm.scale||1/Math.max(.001,Math.hypot(ctx.getTransform().a,ctx.getTransform().b));
 ctx.stroke();ctx.restore()
}
