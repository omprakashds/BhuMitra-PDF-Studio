import {drawnObjects,drawStroke} from './drawn-line.js';
import {widths,terms} from './fonts/metrics.js';
export {terms};
const words=terms.map((w,i)=>[w,String.fromCharCode(0xe000+i)]).sort((a,b)=>b[0].length-a[0].length);
export function digits(s,hindi){
 return s.replace(/[०-९0-9]/g,c=>String.fromCharCode((hindi?2406:48)+c.charCodeAt(0)-(c>'9'?2406:48)))
}
export function increment(s){
 return s.replace(/[0-9०-९]+$/,m=>digits(String(BigInt(digits(m,false))+1n).padStart(m.length,'0'),m[0]>'9'))
}
export function encodeLabel(s){
 if(!s.trim()||s.length>120)throw Error('Enter a label of 1 to 120 characters.');
 for(const [word,c] of words)s=s.replaceAll(word,c);
 if([...s].some(c=>!widths.Regular[c]))throw Error('Use English, ०–९, 0–9 or a Hindi term from the list.');
 return s
}
export function geometry(label,scale){
 const {x,y,angle,size,bold,align}=label,style=bold?'Bold':'Regular',str=encodeLabel(label.text);
 const h=size*scale,w=[...str].reduce((n,c)=>n+widths[style][c][1],0)*h/1000;
 const shift=align==='left'?0:align==='right'?-w:-w/2;
 const a=angle*Math.PI/180,c=Math.cos(a),s=Math.sin(a);
 const at=(u,v)=>({x:x+c*(u+shift)-s*v,y:y+s*(u+shift)+c*v});
 const points=[at(0,h*.55),at(w,h*.55),at(w,-h*.55),at(0,-h*.55)];
 return {points,origin:at(0,.35*h),str,style,h,w,a,shift}
}
export function labelObject(label,scale){
 const {points,origin,h}=geometry(label,scale);
 return {...label,added:true,type:'text',points,origin,h,original:'',index:0}
}
export function drawLabel(ctx,label,scale){
 const {str,style,h,a,origin}=geometry(label,scale);
 ctx.save();ctx.translate(origin.x,origin.y);ctx.rotate(a);ctx.scale(h/1000,h/1000);
 ctx.font='1000px BM'+style;ctx.textBaseline='alphabetic';ctx.textAlign='left';
 ctx.fillStyle=label.color;
 let x=0;
 for(const ch of str){ctx.fillText(ch,x,0);x+=widths[style][ch][1]}
 ctx.restore()
}
let ready;
export function fontsReady(){
 return ready??=Promise.all(['Regular','Bold'].map(async s=>{
  const face=new FontFace('BM'+s,'url("'+new URL('./fonts/'+s+'.ttf',import.meta.url)+'")');
  document.fonts.add(await face.load())
 }))
}
export function overlay(task,opts,bm,ctx,capture){
 const labels=bm.changes.labels||[],strokes=drawnObjects(bm.changes);
 if(!labels.length&&!strokes.length)return task;
 const done=Promise.all([task.promise,labels.length?fontsReady():null,opts.optionalContentConfigPromise]).then(([,_,config])=>{
  ctx.save();
  try{
   if(opts.transform)ctx.transform(...opts.transform);
   const z=opts.viewport.scale/bm.scale;
   ctx.translate(opts.viewport.offsetX||0,opts.viewport.offsetY||0);ctx.scale(z,z);
   for(const o of strokes){
    if(o.group!=='base'&&config?.getGroup?.(o.group)?.visible===false)continue;
    drawStroke(ctx,o,bm);
    if(capture)capture.push(o)
   }
   for(const l of labels){
    if(l.group!=='base'&&config?.getGroup?.(l.group)?.visible===false)continue;
    ctx.save();ctx.globalAlpha*=(bm.styles?.[l.group]?.opacity??100)/100;drawLabel(ctx,l,bm.scale*bm.userUnit);ctx.restore();
    if(capture&&!opts.bmEditor)capture.push(labelObject(l,bm.scale*bm.userUnit))
   }
  }finally{ctx.restore()}
 });
 Object.defineProperty(task,'promise',{value:done});
 return task
}
export const hex=n=>n.toString(16).padStart(4,'0');
export function unicodeMap(style){
 const rows=Object.entries(widths[style]).map(([char,[id]])=>{
  const txt=terms[char.charCodeAt(0)-0xe000]||char;
  return '<'+hex(id)+'> <'+[...txt].map(t=>hex(t.charCodeAt(0))).join('')+'>'
 });
 let body='';
 while(rows.length){const r=rows.splice(0,90);body+=r.length+' beginbfchar\n'+r.join('\n')+'\nendbfchar\n'}
 return '/CIDInit /ProcSet findresource begin\n12 dict begin\nbegincmap\n/CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def\n/CMapName /BMUnicode def\n/CMapType 2 def\n1 begincodespacerange\n<0000> <FFFF>\nendcodespacerange\n'+body+'endcmap\nCMapName currentdict /CMap defineresource pop\nend end'
}
