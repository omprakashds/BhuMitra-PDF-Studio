import {resolvePen} from './line-style.js';
import {drawnObjects} from './drawn-line.js';
import {applyPaper,paintCode} from './print-layout.js';
import {styled} from './layers.js';
import {encodeLabel} from './map-labels.js';
import {printLabels} from './label-export.js';
import lib from './writer.js'
const {PDFDocument,PDFName,PDFArray,decodePDFRawStream,rgb,degrees}=lib,N=s=>PDFName.of(s);
const bytes=s=>Uint8Array.from(s,c=>c.charCodeAt(0));
const num=x=>String(+x.toFixed(7));
function unpack(stream){
 const b=decodePDFRawStream(stream).decode();let s='';
 for(let i=0;i<b.length;i+=8192)s+=String.fromCharCode(...b.subarray(i,i+8192));
 return s
}
function* tokens(s){
 let i=0,args=[],start=0,depth=0;
 while(i<s.length){
  const a=i,c=s[i++];
  if(/[\s\0]/.test(c))continue;
  if(c==='%'){while(i<s.length&&!/[\r\n]/.test(s[i]))i++;continue}
  if(c==='('){let k=1;while(k&&i<s.length){const v=s[i++];if(v==='\\')i++;else if(v==='(')k++;else if(v===')')k--}}
  else if(c==='<'&&s[i]!=='<'){i=s.indexOf('>',i)+1;if(!i)throw Error('Malformed hex string')}
  else if(c==='['||c==='<'){if(c==='<')i++;depth++}
  else if(c===']'||c==='>'){if(c==='>')i++;depth--}
  else while(i<s.length&&!/[\s\0()<>\[\]{}%/]/.test(s[i]))i++;
  const v=s.slice(a,i);
  if(!depth&&/^[a-zA-Z*'"]+$/.test(v)&&!['true','false','null'].includes(v)){
   if(v==='BI')throw Error('Inline bitmap found. Export the complete unedited page.');
   yield {op:v,args,raw:s.slice(start,i)};args=[];start=i
  }else args.push(v)
 }
}
function ink(a){
 let [r,g,b,k]=a.map(Number);
 if(a.length===4)[r,g,b]=[r,g,b].map(t=>(1-t)*(1-k));
 return r>Math.max(g,b)+.08?'red':b>Math.max(r,g)+.08?'blue':'other'
}
const id=r=>r?.objectNumber?r.objectNumber+'R'+(r.generationNumber||''):'base';
const identity=[1,0,0,1,0,0];
function mul([a,b,c,d,e,f],[A,B,C,D,E,F]){return [a*A+c*B,b*A+d*B,a*C+c*D,b*C+d*D,a*E+c*F+e,b*E+d*F+f]}
function same(o,sub,[a,b,c,d,e,f],vp){
 if(!sub||![o.original.length,o.original.length+1].includes(sub.pts.length))return false;
 return o.original.every((p,i)=>{
  const [x,y]=sub.pts[i],[u,v]=vp.convertToViewportPoint(a*x+c*y+e,b*x+d*y+f);
  return Math.hypot(p.x-u,p.y-v)<.12
 })
}
function whitePaint(args){
 const values=args.map(Number);
 return values.length===4?values.every(v=>v===0):
  (values.length===1||values.length===3)&&values.every(v=>v===1)
}
function rewrite(s,res,env,outer='base',initial={m:identity},depth=0){
 if(depth>14)throw Error('Complex nested form.');
 const props=res?.lookup(N('Properties')),forms=res?.lookup(N('XObject')),ctx=env.doc.context;
 let out=[],g={...initial},stack=[],groups=[outer],path=[],cmds=[],curve=false,clip=false;
 const allow=(layer,color)=>(!env.layer||env.layer.has(layer))&&(!env.color||color===env.color);
 for(let {op,args,raw} of tokens(s)){
  let group=groups.at(-1);
  if(op==='q')stack.push({...g});
  if(op==='Q')g=stack.pop()||{...initial};
  if(op==='cm')g.m=mul(g.m,args.map(Number));
  if(['RG','K','G','SC','SCN'].includes(op)){g.stroke=ink(args);g.whiteStroke=whitePaint(args)}
  if(['rg','k','g','sc','scn'].includes(op)){g.fill=ink(args);g.whiteFill=whitePaint(args)}
  if(op==='BDC'||op==='BMC'){
   if(args[0]==='/OC'){
    if(env.flatten)raw=' /Span BMC ';
    group=id(props?.get(N(args[1]?.slice(1)||'')));
    if(group==='base'&&env.layer)throw Error('Unsupported layer definition.');
   }
   groups.push(group)
  }
  if(op==='EMC')groups.pop();
  if(op==='W'||op==='W*')clip=true;
  if(['m','l','re','h','v','y','c'].includes(op)){
   cmds.push(out.length);const [x,y,w,h]=args.map(Number);
   if(op==='re')path.push({pts:[[x,y],[x+w,y],[x+w,y+h],[x,y+h]],closed:true});
   else if(op==='m')path.push({pts:[[x,y]]});
   else if(op==='l')path.at(-1)?.pts.push([x,y]);
   else if(op==='h'&&path.length)path.at(-1).closed=true;else curve=true
  }
  if(/^(S|s|B\*?|b\*?|f\*?|F|n)$/.test(op)){
   const stroke=/^[SsBb]/.test(op),fill=/^[fbBF]/.test(op);
   const st=stroke&&allow(group,g.stroke),fl=fill&&allow(group,g.fill);
   if(st||fl)env.count++;
   if(!curve&&st&&env.lines.length&&path.length){
    const hit=env.lines.find(o=>!env.done.has(o.key)&&o.group===group&&same(o,path[o.index],g.m,env.vp));
    if(hit){
     if(clip)throw Error('Cannot safely edit a clipping path.');
     const parts=env.objects.filter(o=>o.key===hit.key).sort((a,b)=>a.index-b.index);
     if(parts.length!==path.length)throw Error('Complex path could not be verified.');
     const command=o=>o.points.map((v,i)=>{
       const p=env.vp.convertToPdfPoint(v.x,v.y),[a,b,c,d,e,f]=g.m,x=p[0]-e,y=p[1]-f;
       return num((d*x-c*y)/(a*d-b*c))+' '+num((a*y-b*x)/(a*d-b*c))+(i?' l':' m')
     }).join(' ')+(o.closed?' h':'');
     const commands=parts.filter(o=>!o.removed).map(command).join(' ');
     const extra=env.objects.filter(o=>o.source===hit.key&&o.inherit).map(command).join(' ');
     if(extra)raw+=' '+extra+' S ';
     for(const j of cmds)out[j]=' ';
     raw=' '+commands+' '+raw;env.done.add(hit.key)
    }
   }
   if(op!=='n'&&!fl&&!st)raw=' n\n';
   else if(stroke&&fill&&fl!==st)raw=st?(op.startsWith('b')?' s ':' S '):' f'+(op.endsWith('*')?'*':'')+' ';
   if(env.sheetInk&&(st||fl)&&!clip){
    // Preserve white paper, label halos and knockout shapes.
    const paint=(st&&!g.whiteStroke?env.sheetInk+' RG ':'')+(fl&&!g.whiteFill?env.sheetInk+' rg ':'');
    if(paint)raw=' q '+paint+raw+' Q '
   }else if(st&&!clip){
    const code=paintCode(ctx,res,env.styles[group],env.unit,g.m,false,env.mono);
    if(code)raw=' q '+code+raw+' Q '
   }
   path=[];cmds=[];curve=clip=false
  }
  if(['Tj','TJ',"'",'"'].includes(op)){
   const o=env.text.get(group)?.shift(),edit=o&&env.changes[o.key];
   if(!allow(group,g.fill))raw=' ';
   else if(edit){
    if(op==='Tj'&&args[0]?.startsWith('(')&&!args[0].includes('\\')&&/^[ -~]+$/.test(args[0])&&args[0].slice(1,-1)!==o.original)throw Error('Cannot verify label position.');
    raw=env.forceInk?' /Span << /ActualText () >> BDC q 3 Tr '+raw+' Q EMC ':' q 3 Tr '+raw+' Q ';if(edit.text!=='')env.labels.push(o);env.done.add(o.key);env.count++
   }else {
    env.count++;
    const code=env.sheetInk?
     (g.whiteStroke?'':env.sheetInk+' RG ')+(g.whiteFill?'':env.sheetInk+' rg '):
     paintCode(ctx,res,env.styles[group],env.unit,g.m,true,env.mono);
    if(code)raw=' q '+code+raw+' Q '
   }
  }
  if(op==='Do'){
   const form=forms?.lookup(N(args[0].slice(1))),oc=form?.dict.get(N('OC')),layer=oc?id(oc):group;
   if(form?.dict.get(N('Subtype'))===N('Form')){
    const m=form.dict.lookup(N('Matrix'))?.asArray().map(x=>x.asNumber())||identity;
    const k=ctx.addRandomSuffix('BM',10);
    const content=rewrite(unpack(form),form.dict.lookup(N('Resources'))||res,env,layer,{...g,m:mul(g.m,m)},depth+1);
    const stream=ctx.flateStream(bytes(content));
    for(const [a,b] of form.dict.entries())if(!['/Length','/Filter','/DecodeParms'].includes(String(a)))stream.dict.set(a,b);
    if(env.flatten)stream.dict.delete(N('OC'));
    forms.set(N(k),ctx.register(stream));raw=' /'+k+' Do '
   }else if(!allow(layer))raw=' ';else if(env.forceInk)throw Error('Khanapuri needs vector content; the selected layer contains an image.');else env.count++
  }
  if(op==='sh'&&!allow(group))raw=' ';else if(op==='sh'&&env.forceInk)throw Error('Khanapuri cannot safely recolour a shaded PDF object.');
  out.push(raw)
 }
 return out.join('')+'\n'
}
export async function write(data,page,mode,changes,objects,plots,masks=[],measures=[],fontLoader,options={}){
 const file=await PDFDocument.load(data),p=file.getPage(page.pageNumber-1),ctx=file.context,node=p.node,vp=page.getViewport({scale:page.bm.scale});
 const color=['red','blue'].includes(mode)?mode:null,layer=color||['all','drawing','plots'].includes(mode)?null:new Set(typeof mode==='string'?[mode]:mode.layers);
 if(layer&&!layer.size)throw Error('Select at least one PDF layer.');
 const survey=mode==='drawing'||mode==='plots'||mode.survey;
 const styles=options.original?{}:page.bm.styles||{},mono=!!options.mono;
 const forceInk=/^#[0-9a-f]{6}$/i.test(options.forceInk||'')?options.forceInk:null;
 const sheetInk=forceInk?[1,3,5].map(i=>num(parseInt(forceInk.slice(i,i+2),16)/255)).join(' '):!mono&&!options.original&&/^#[0-9a-f]{6}$/i.test(options.sheetInk)?
  [1,3,5].map(i=>num(parseInt(options.sheetInk.slice(i,i+2),16)/255)).join(' '):null;
 const env={sheetInk,forceInk,flatten:options.flatten,styles,mono,unit:(page.userUnit||1)*(options.paperFactor||options.plan?.factor||1),doc:file,vp,color,layer,changes,objects,text:new Map(),lines:[],done:new Set(),labels:[],count:0};
 const keys=Object.keys(changes);
 env.inherited=new Set(objects.filter(o=>o.inherit).map(o=>o.source));
 for(const o of objects){
  if(o.type==='line'&&!o.source&&(changes[o.key]||env.inherited.has(o.key)))env.lines.push(o);
  if(o.type==='text'&&keys.some(k=>k.startsWith('t/'+o.group+'/'))){
   if(!env.text.has(o.group))env.text.set(o.group,[]);
   env.text.get(o.group).push(o)
  }
 }
 if(mode==='plots'||options.blankBase)node.set(N('Contents'),ctx.obj([]));
 else if(sheetInk||color||layer||env.lines.length||env.text.size||mono||Object.values(styles).some(styled)){
  const c=node.Contents(),streams=c instanceof PDFArray?c.asArray().map(v=>ctx.lookup(v)):c?[c]:[];
  const output=rewrite(streams.map(unpack).join('\n'),node.Resources(),env);
  if(!color&&objects.some(o=>o.inherit&&(!layer||layer.has(o.group))&&!env.done.has(o.source)))throw Error('Could not verify the edited layer.');
  if(!color&&keys.some(k=>/^[tp]\//.test(k)&&(!layer||layer.has(k.split('/')[1]))&&!env.done.has(k)))throw Error('An edited object could not be located safely. Reset it and try again.');
  node.set(N('Contents'),ctx.register(ctx.flateStream(bytes(output))))
 }
 // Write native PDF strokes in the source layer before copying the page.
 const drawings=mode==='plots'||options.blankBase?[]:drawnObjects(changes);
 if(survey)for(const q of plots)if(q.draw&&q.points.length>1&&(!q.draw.reference||mode==='plots')){
  drawings.push({...q,group:q.draw.group})
 }
 if(drawings.length){
  const res=node.normalizedEntries().Resources;
  let props=res.lookup(N('Properties'));
  if(!props){props=ctx.obj({});res.set(N('Properties'),props)}
  const groups=new Map(ctx.enumerateIndirectObjects().filter(([,o])=>o.get?.(N('Type'))===N('OCG')).map(([r])=>[r.objectNumber+'R'+(r.generationNumber||''),r]));
  const tags=new Map();
  for(const o of drawings){
   if(layer&&!layer.has(o.group))continue;
   const style=styles[o.group],pen=resolvePen(o.draw,styles),ink=forceInk||pen.ink,width=pen.width;
   if(color){
    const [r,g,b]=[1,3,5].map(i=>parseInt(ink.slice(i,i+2),16));
    if(!(color==='red'?r>Math.max(g,b)+20:b>Math.max(g,r)+20))continue
   }
   const code=paintCode(ctx,res,{ink,width,opacity:forceInk?100:style?.opacity},env.unit,[1,0,0,1],false,mono);
   const path=o.points.map((q,i)=>vp.convertToPdfPoint(q.x,q.y).map(num).join(' ')+(i?' l':' m')).join(' ');
   let cmd='q 1 J 1 j '+code+(width===0?'0 w ':'')+path+(o.closed?' h':'')+' S Q';
   if(!env.flatten&&o.group!=='base'&&mode!=='plots'){
    if(!groups.has(o.group))throw Error('Could not locate the drawing layer.');
    if(!tags.has(o.group)){
     const tag=props.uniqueKey('BMLine');
     props.set(tag,groups.get(o.group));tags.set(o.group,tag)
    }
    cmd='/OC '+tags.get(o.group)+' BDC '+cmd+' EMC'
   }
   p.pushOperators(lib.PDFOperator.of(cmd));env.count++
  }
 }
 const printed=(changes.labels||[]).filter(l=>{
  if(options.blankBase||mode==='plots'||layer&&!layer.has(l.group))return false;
  if(!color)return true;
  const [r,g,b]=[1,3,5].map(i=>parseInt(l.color.slice(i,i+2),16));
  return color==='red'?r>Math.max(g,b)+20:b>Math.max(g,r)+20
 });
 // Preserve the original baseline and layer when replacing source labels.
 env.labels=env.labels.filter(o=>{
  try{encodeLabel(o.text)}catch{return true}
  const [a,b]=o.points,rad=Math.atan2(b.y-a.y,b.x-a.x);
  printed.push({text:o.text,group:o.group,x:a.x+Math.sin(rad)*o.h*.35,y:a.y-Math.cos(rad)*o.h*.35,
   size:o.h/(page.bm.scale*(page.userUnit||1)),angle:rad*180/Math.PI,align:'left',
   color:/^#[a-f0-9]{6}$/i.test(o.color)?o.color:'#111111'});
  return false
 });
 if(printed.length){await printLabels(file,p,printed.map(l=>({...l,group:env.flatten?'base':l.group,color:forceInk|| (mono?'#000000':l.color),opacity:forceInk?100:styles[l.group]?.opacity})),vp,page.bm,fontLoader);env.count+=printed.length}
 if(color||layer||mode==='plots')node.delete(N('Annots'));
 // Keep only printed groups in the viewer layer list, even though PDF
 // resources may still reference unused source groups after filtering.
 const hidden=N('BhuMitraOmitFromMap');
 if(options.map)for(const [ref,obj] of ctx.enumerateIndirectObjects()){
  if(obj.get?.(N('Type'))===N('OCG')&&(options.blankBase||layer&&!layer.has(id(ref))))obj.set(hidden,N('Yes'))
 }
 const dest=await PDFDocument.create(),[out]=await dest.copyPages(file,[page.pageNumber-1]);dest.addPage(out);
 const groups=dest.context.enumerateIndirectObjects().filter(([,obj])=>obj.get?.(N('Type'))===N('OCG')&&!(options.map&&obj.has(hidden))).map(([ref])=>ref);

 const pos=p=>vp.convertToPdfPoint(p.x,p.y),factor=1/(page.bm.scale*page.userUnit);
 for(const o of env.labels){
  const [x,y]=pos(o.points[0]),[u,v]=pos(o.points[1]),h=forceInk||(/^#[a-f0-9]{6}$/i.test(o.color)?o.color:'#111111');
  out.drawText(o.text,{x,y,size:o.h*factor,rotate:degrees(Math.atan2(v-y,u-x)*180/Math.PI),color:rgb(...[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)/255))})
 }
 if(!options.blankBase&&mode!=='plots'&&!layer&&!color){
  for(const {x,y,width:w,height:h,keep,strength} of masks){
   const box=(a,b,c,d)=>{
    if(c<=0||d<=0)return;
    const [u,v]=vp.convertToPdfPoint(a,b),[r,s]=vp.convertToPdfPoint(a+c,b+d);
    out.drawRectangle({x:Math.min(u,r),y:Math.min(v,s),width:Math.abs(r-u),height:Math.abs(s-v),color:rgb(1,1,1),opacity:strength??1})
   };
   if(!keep)box(x,y,w,h);else{
    box(0,0,vp.width,y);box(0,y+h,vp.width,vp.height-y-h);box(0,y,x,h);box(x+w,y,vp.width-x-w,h)
   }
  }
 }
 function draw(points,closed,color){
  if(!points?.length)return;
  const path=points.map((pt,i)=>{const [x,y]=pos(pt);return (i?'L':'M')+num(x)+' '+num(-y)}).join(' ')+(closed?' Z':'');
  out.drawSvgPath(path,{x:0,y:0,borderWidth:.8/page.userUnit,borderColor:forceInk?rgb(...[1,3,5].map(i=>parseInt(forceInk.slice(i,i+2),16)/255)):mono?rgb(0,0,0):color});env.count++
 }
 if(mode!=='plots'&&!color)for(const o of objects)if(o.source&&!o.draw&&!o.inherit&&(!layer||layer.has(o.group)))draw(o.points,o.closed,rgb(0,.47,.39));
 if(survey)for(const p of plots)if(!p.draw)draw(p.points,true,rgb(.1,.25,.8));
 if(survey)for(const line of measures){
  if(!line.pts?.length)continue;
  const color=mono?rgb(0,0,0):rgb(.66,.15,.08);draw(line.pts,false,color);
  const [x,y]=pos(line.pts[0]),label=(line.label||'').replace(/[^ -~°]/g,' ').trim();
  if(label)out.drawText(label,{x,y:y+3/page.userUnit,size:9/page.userUnit,color})
 }
 if((layer||color||mode==='plots')&&!env.count)throw Error('No matching content. Choose another layer or the full page.');
 if(options.sheets?.length){
  const {addSheets}=await import('./map-export.js');
  await addSheets(dest,out,vp,options.sheets,options,groups)
 }
 if(groups.length)dest.catalog.set(N('OCProperties'),dest.context.obj({OCGs:groups,D:{Order:groups,ON:groups}}));
 applyPaper(out,page.userUnit||1,options.plan);
 return dest.save()
}
