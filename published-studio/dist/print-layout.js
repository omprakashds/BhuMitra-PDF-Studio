import lib from './writer.js';
const N=lib.PDFName.of;
const papers={A0:[841,1189],A1:[594,841],A2:[420,594],A3:[297,420],A4:[210,297]};
export function layout(mm,{paper='Original',fit=false,margin=0,custom,orientation='Auto',boundary=null,source=0,target=0,border=false}={}){
 const [w,h]=boundary?.mm||mm;
 if(target&&(!(source>0)||!Number.isFinite(source)))throw Error('Enter the original scale denominator or calibrate the map first.');
 let size=paper==='Original'?[...mm]:paper==='Custom'?custom:papers[paper];
 if(!size||size.some(v=>!Number.isFinite(v)||v<1||v>5000)||!(margin>=0&&margin<=100))throw Error('Check paper dimensions and margin.');
 if(paper!=='Original'&&paper!=='Custom'&&(orientation==='Landscape'||orientation==='Auto'&&w>h))size=[size[1],size[0]];
 const ratio=Math.min((size[0]-2*margin)/w,(size[1]-2*margin)/h);
 const factor=target?source/target:fit?ratio:1;
 if(ratio<=0)throw Error('Margin is larger than the sheet.');
 if(target&&factor>ratio+1e-8)throw Error('At 1:'+target+' this area needs '+Math.ceil(w*factor)+' × '+Math.ceil(h*factor)+' mm. Select a smaller boundary or larger paper.');
 if(!target&&!fit&&ratio<.9999999)throw Error('Page does not fit at 100%. Choose larger paper, reduce margins or explicitly select Fit.');
 return {size,factor,boundary,border,target,change:paper!=='Original'||!!margin||!!boundary||Math.abs(factor-1)>1e-9}
}
export function applyPaper(page,userUnit,plan){
 if(!plan?.change)return;
 const box=plan.boundary?.box||page.getCropBox(),rot=page.getRotation().angle%180;
 const [w,h]=(rot?[plan.size[1],plan.size[0]]:plan.size).map(v=>v*72/25.4/userUnit);
 const k=plan.factor,x=(w-k*box.width)/2-k*box.x,y=(h-k*box.height)/2-k*box.y;
 if(page.node.Annots()?.size())throw Error('This page has PDF annotations. Use Original paper to preserve their positions.');
 const ctx=page.doc.context;
 const path=plan.boundary?plan.boundary.pdf.map(({x,y},i)=>x.toFixed(8)+' '+y.toFixed(8)+(i?' l':' m')).join(' ')+' h':[box.x,box.y,box.width,box.height].join(' ')+' re';
 const prefix=ctx.register(ctx.flateStream('q '+[k,0,0,k,x,y].map(v=>v.toFixed(10)).join(' ')+' cm q '+path+' W n\n'));
 const border=plan.border&&plan.boundary?' 0 G '+(0.25*72/25.4/userUnit/k).toFixed(8)+' w '+path+' S ':'';
 page.node.normalizedEntries();
 page.node.wrapContentStreams(prefix,ctx.register(ctx.flateStream('\nQ '+border+' Q\n')));
 page.setMediaBox(0,0,w,h);page.setCropBox(0,0,w,h);
 for(const key of ['TrimBox','ArtBox','BleedBox'])page.node.delete(N(key))
}
export function paintCode(ctx,res,s,unit,m,text=false,mono=false){
 let code='';
 if(s?.opacity<100){
  let states=res.lookup(N('ExtGState'));
  if(!states){states=ctx.obj({});res.set(N('ExtGState'),states)}
  let name=N('BMAlpha'+s.opacity);
  if(!states.has(name))states.set(name,ctx.register(ctx.obj({Type:'ExtGState',CA:s.opacity/100,ca:s.opacity/100})));
  code+=name+' gs '
 }
 if(!text&&s?.width){
  const z=Math.sqrt(Math.abs(m[0]*m[3]-m[1]*m[2]));
  if(z>1e-8)code+=(s.width*72/25.4/unit/z).toFixed(7)+' w '
 }
 if(mono)code+=text?'0 g 0 G ':'0 G ';
 else if(!text&&s?.ink)code+=[1,3,5].map(i=>(parseInt(s.ink.slice(i,i+2),16)/255).toFixed(6)).join(' ')+' RG ';
 return code
}
