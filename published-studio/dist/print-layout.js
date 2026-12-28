import lib from './writer.js';
const N=lib.PDFName.of;
const papers={A0:[841,1189],A1:[594,841],A2:[420,594],A3:[297,420],A4:[210,297]};
export function layout(mm,{paper='Original',fit=false,margin=0,custom,orientation='Auto',boundary=null,source=0,target=0,border=false,multi=false}={}){
 const [w,h]=boundary?.mm||mm;
 if(target&&(!(source>0)||!Number.isFinite(source)))throw Error('Enter the original scale denominator or calibrate the map first.');
 let size=paper==='Original'?[...mm]:paper==='Custom'?custom:papers[paper];
 if(!size||size.some(v=>!Number.isFinite(v)||v<1||v>5000)||!(margin>=0&&margin<=100))throw Error('Check paper dimensions and margin.');
 if(paper!=='Original'&&paper!=='Custom'&&(orientation==='Landscape'||orientation==='Auto'&&w>h))size=[size[1],size[0]];
 const ratio=Math.min((size[0]-2*margin)/w,(size[1]-2*margin)/h);
 const factor=target?source/target:fit?ratio:1;
 if(ratio<=0)throw Error('Margin is larger than the sheet.');
 if(!multi&&target&&factor>ratio+1e-8)throw Error('At 1:'+target+' this area needs '+Math.ceil(w*factor)+' × '+Math.ceil(h*factor)+' mm. Select a smaller boundary or larger paper.');
 if(!multi&&!target&&!fit&&ratio<.9999999)throw Error('Page does not fit at 100%. Choose larger paper, reduce margins or explicitly select Fit.');
 return {size,factor,boundary,border,source,target,paper,orientation,margin,fit,multi,change:paper!=='Original'||!!margin||!!boundary||Math.abs(factor-1)>1e-9}
}
export function applyPaper(page,userUnit,plan){
 if(!plan?.change)return;
 const box=plan.boundary?.box||page.getCropBox(),rot=page.getRotation().angle%180;
 const [w,h]=(rot?[plan.size[1],plan.size[0]]:plan.size).map(v=>v*72/25.4/userUnit);
 const k=plan.factor,x=(w-k*box.width)/2-k*box.x,y=(h-k*box.height)/2-k*box.y;
 if(page.node.Annots()?.size())throw Error('This page has PDF annotations. Use Original paper to preserve their positions.');
 const ctx=page.doc.context;
 const pathForBoundary=b=>b.pdf.map(({x,y},i)=>x.toFixed(8)+' '+y.toFixed(8)+(i?' l':' m')).join(' ')+' h';
 const path=plan.boundary?pathForBoundary(plan.boundary):[box.x,box.y,box.width,box.height].join(' ')+' re';
 const clips=[...(plan.clipBoundaries||[]).map(pathForBoundary)];
 if(plan.clipPage){const crop=page.getCropBox();clips.push([crop.x,crop.y,crop.width,crop.height].join(' ')+' re')}
 const prefix=ctx.register(ctx.flateStream('q '+[k,0,0,k,x,y].map(v=>v.toFixed(10)).join(' ')+' cm q '+path+' W n'+clips.map(p=>' q '+p+' W n').join(' ')+'\n'));
 const border=plan.border&&plan.boundary?' 0 G '+(0.25*72/25.4/userUnit/k).toFixed(8)+' w '+path+' S ':'';
 page.node.normalizedEntries();
 page.node.wrapContentStreams(prefix,ctx.register(ctx.flateStream('\n'+('Q '.repeat(1+clips.length))+border+'Q\n')));
 page.setMediaBox(0,0,w,h);page.setCropBox(0,0,w,h);
 for(const key of ['TrimBox','ArtBox','BleedBox'])page.node.delete(N(key))
}
const textSafe=s=>String(s||'').replace(/[^\x20-\x7e]/g,'?');
function drawTileDetails(page,plan,index,total,userUnit,rotation=0,encodeLabel){
 const f=plan.furniture||{},u=72/25.4/userUnit,pt=1/userUnit,box=page.getMediaBox(),rot=((rotation%360)+360)%360,width=rot%180?box.height:box.width,height=rot%180?box.width:box.height,pad=Math.max(4*u,(plan.margin||0)*u*.35),black=lib.rgb(0.08,0.1,0.2),gray=lib.rgb(.32,.35,.42);
 const point=(x,y)=>rot===90?{x:box.width-y,y:x}:rot===180?{x:box.width-x,y:box.height-y}:rot===270?{x:y,y:box.height-x}:{x,y};
 const line=(a,b,thickness,color)=>page.drawLine({start:point(a.x,a.y),end:point(b.x,b.y),thickness,color});
 const labels=[];
 const put=(text,x,y,size=8,color=black)=>{
  text=String(text||'').replaceAll('·',' - ').slice(0,120);if(!text)return;
  try{encodeLabel(text)}catch{text=textSafe(text)}
  const ink=color===black?'#141a33':'#52596b';labels.push({text,x,y,angle:0,size:size*pt,align:'left',color:ink,group:'base'})
 };
 if(f.title)put(f.title,pad,height-pad-10,10);
 if(f.legend&&f.legendItems?.length){
  const items=f.legendItems.slice(0,8),x=pad,y=height-pad-(f.title?24:12);
  put('Legend',x,y,8,gray);
  items.forEach((item,i)=>{
   const yy=y-13-(i%4)*12,xx=x+Math.floor(i/4)*Math.min(180,width*.42);
   const color=/^#[0-9a-f]{6}$/i.test(item.color||'')?lib.rgb(...[1,3,5].map(n=>parseInt(item.color.slice(n,n+2),16)/255)):gray;
   line({x:xx,y:yy+3*u},{x:xx+13*u,y:yy+3*u},1.2*u,color);
   put(item.label,xx+17*u,yy,7,gray)
  });
  if(f.legendItems.length>8)put('+'+(f.legendItems.length-8)+' more',x+Math.min(180,width*.42),y-61,7,gray)
 }
 if(f.northArrow){
  const x=width-pad-15*u,y=height-pad-27*u;
  put('N',x-3*u,y+14*u,8);
  line({x,y},{x,y:y+12*u},1.2*u,black);
  line({x,y:y+12*u},{x:x-3*u,y:y+7*u},1.2*u,black);
  line({x,y:y+12*u},{x:x+3*u,y:y+7*u},1.2*u,black)
 }
 if(f.scaleBar){
  const x=pad,y=pad+9*u,len=20*u,denom=plan.target||plan.source/(plan.factor||1),label=denom>0?'20 mm = '+(20*denom/1000).toFixed(denom>=1000?1:2)+' m':'20 mm';
  line({x,y},{x:x+len,y},1.4*u,black);
  for(const dx of [0,len/2,len])line({x:x+dx,y:y-2*u},{x:x+dx,y:y+2*u},1*u,black);
  put(label,x,y+4*u,7,gray)
 }
 if(f.pageNumbers)put('Page '+(index+1)+' of '+total+' · Row '+(plan.tile.row+1)+' · Column '+(plan.tile.column+1),Math.max(pad,width-pad-130*u),pad,8,gray);
 if(f.guides){
  const x0=(plan.margin||0)*u,y0=x0,x1=width-x0,y1=height-y0,l=4*u;
  for(const [x,y,sx,sy] of [[x0,y0,1,1],[x1,y0,-1,1],[x0,y1,1,-1],[x1,y1,-1,-1]]){
   line({x,y},{x:x+sx*l,y},.55*u,gray);
   line({x,y},{x,y:y+sy*l},.55*u,gray)
  }
  for(let x=x0+50*u;x<x1;x+=50*u){
   line({x,y:y0-2*u},{x,y:y0+2*u},.55*u,gray);
   line({x,y:y1-2*u},{x,y:y1+2*u},.55*u,gray)
  }
  for(let y=y0+50*u;y<y1;y+=50*u){
   line({x:x0-2*u,y},{x:x0+2*u,y},.55*u,gray);
   line({x:x1-2*u,y},{x:x1+2*u,y},.55*u,gray)
  }
 }
 return labels
}
export async function tilePdf(data,page,plan){
 if(!Array.isArray(plan.tiles)||!plan.tiles.length)throw Error('Create a tiled layout before exporting.');
 const source=await lib.PDFDocument.load(data),dest=await lib.PDFDocument.create();
 const {printLabels}=await import('./label-export.js'),{encodeLabel}=await import('./map-labels.js');
 if(source.getPageCount()!==1)throw Error('Tiled export expects one source map page.');
 for(let i=0;i<plan.tiles.length;i++){
  const [out]=await dest.copyPages(source,[0]);dest.addPage(out);
  const tile=plan.tiles[i];
  applyPaper(out,page.userUnit||1,{...plan,boundary:tile.boundary,clipBoundaries:tile.clipBoundary?[tile.clipBoundary]:[],clipPage:true,change:true});
  if(plan.furniture){
   const labels=drawTileDetails(out,{...plan,tile},i,plan.tiles.length,page.userUnit||1,page.rotate||0,encodeLabel);
   if(labels.length){const box=out.getMediaBox(),rotation=((page.rotate||0)%360+360)%360,point=(x,y)=>rotation===90?[box.width-y,x]:rotation===180?[box.width-x,box.height-y]:rotation===270?[y,box.height-x]:[x,y];
    await printLabels(dest,out,labels,{convertToPdfPoint:(x,y)=>point(x,y)},{scale:1,userUnit:1})
   }
  }
 }
 return dest.save()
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
