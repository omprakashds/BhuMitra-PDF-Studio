// Width is stored in physical millimetres. PDF transforms may include
// scaled form XObjects, page rotation and non-default UserUnit.
export function pdfWidth(g,m){
 const z=Math.sqrt(Math.abs(m.a*m.d-m.b*m.c));
 return g.current?.lineWidth* z*25.4/72/(g.ctx.bmScale||1)
}
const hex=c=>/^#[0-9a-f]{6}$/i.test(c);
export function layerPen(bm,group,name,objects,selected){
 const style=bm.styles?.[group],votes=new Map();
 let best=0,sample=null;
 for(const o of objects){
  if(o.type!=='line'||o.group!==group||o.removed||o.filled||o.draw)continue;
  const key=o.ink+'/'+o.mm,score=(votes.get(key)||0)+Math.max(1,o.points.length-1);
  votes.set(key,score);
  if(score>best){best=score;sample=o}
 }
 if(selected?.group===group&&selected.type==='line'&&!selected.filled)sample=selected;
 const ink=style?.ink||(hex(sample?.ink)?sample.ink:/red|लाल/i.test(name)?'#d32f2f':/blue|नील/i.test(name)?'#1757cc':'#151515');
 const sampled=Number.isFinite(sample?.mm)?sample.mm:sample?.draw?.width;
 const width=style?.width||(sampled??.25);
 return {group,ink,width,fallback:!style?.width&&sampled==null}
}
export function resolvePen(pen,styles){
 if(!pen)return null;
 const style=styles?.[pen.group];
 return {...pen,ink:(!pen.independent&&style?.ink)||pen.ink,width:(!pen.independent&&style?.width)||pen.width}
}
export function surveyPen(bm,key){
 const p=resolvePen(bm?.pens?.[key],bm?.styles);
 return p&&{...p,weight:p.width*72/25.4*bm.scale}
}
const classInk=p=>p.classificationColorOptIn===true&&p.colorMode==='classification'
 ? ({canal:'#0284c7',road:'#475569',building:'#a16207',water:'#0ea5e9',other:'#be185d'}[p.featureClass]||
    {government:'#7c3aed',raiyati:'#007a63',bandobasti:'#d97706'}[p.landClass]||null)
 : null;
export function surveyLines(plots,division,bm){
 const lines=plots.filter(p=>!p.onSheet&&p.sqm>0).map(p=>{
  const ink=classInk(p),base=surveyPen(bm,'draw/'+p.id);
  const draw=ink?{...(base||{group:'base',width:.25,weight:.25*72/25.4*bm.scale}),ink,independent:true}:base;
  return {...p,draw,closed:true}
 });
 for(const line of lines)if(line.draw?.reference&&line.draw.reference!==JSON.stringify(line.points))delete line.draw.reference;
 if(!division)return lines;
 const draw=surveyPen(bm,'cut/'+division.id);
 if(!draw)return lines.concat(division);
 // Only send actual cuts to the PDF. Piece outlines include the parent
 // perimeter and repeat every shared edge twice.
 const edges=dividers(division);
 for(const points of edges.length?edges:division.cuts||[])if(points.length>1)lines.push({points,closed:false,draw});
 return lines
}

// Only shared intervals between finished pieces form division lines.
// The editor's draggable guides can extend beyond the plot or curve.
export function dividers(pieces){
 const groups=new Map(),out=[];
 for(const piece of pieces)for(const ps of [piece.points,...(piece.holes||[])]){
  ps.forEach((a,i)=>{
   const b=ps[(i+1)%ps.length],dx=b.x-a.x,dy=b.y-a.y,d=Math.hypot(dx,dy);
   if(d<1e-7)return;
   const sign=(Math.abs(dx)>Math.abs(dy)?dx:dy)<0?-1:1,x=sign*dx/d,y=sign*dy/d,h=x*a.y-y*a.x;
   const key=[Math.round(x*1e8),Math.round(y*1e8),Math.round(h*1e5)].join('/');
   if(!groups.has(key))groups.set(key,[]);
   const events=groups.get(key);
   events.push({p:a,t:x*a.x+y*a.y,k:sign},{p:b,t:x*b.x+y*b.y,k:-sign})
  })
 }
 for(const events of groups.values()){
  if(events.length<4)continue;
  let depth=0,start;
  for(const e of events.sort((a,b)=>a.t-b.t||b.k-a.k)){
   depth+=e.k;
   if(depth===2&&e.k===1)start=e;
   if(depth===1&&e.k===-1&&start&&e.t-start.t>1e-7)out.push([start.p,e.p])
  }
 }
 return out
}
