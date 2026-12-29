import {referenceName} from './layers.js';
import lib from './writer.js';
import {write} from './vector.js';
import {sheetMatrix} from './map-export.js';
import {applyPaper} from './print-layout.js';

const {PDFDocument,PDFName,PDFOperator,PDFHexString}=lib,N=PDFName.of;
export const presets={
 khanapuri:['Khanapuri Map','Worked SS in black, including applied changes.','Khanapuri',['work']],
 rsMap:['RS Map','Original RS in red.','RS_Map',['rs']],
 kistwar:['SS Map (Kistwar)','Original SS in blue, before editing.','SS_Kistwar',['ss']],
 compareSS:['Kistwar vs Khanapuri','Original SS in blue and worked SS in black. Toggle either in the PDF Layers panel.','Kistwar_vs_Khanapuri',['ss','work']],
 compareRS:['RS vs Khanapuri','Original RS in red and worked SS in black. Toggle either in the PDF Layers panel.','RS_vs_Khanapuri',['rs','work']]
};
const titles={rs:'RS',ss:'Kistwar SS',work:'Khanapuri SS'};
const colours={rs:'#d3202c',ss:'#005cd6',work:'#000000'};
export function filename(name,page,key,plan){
 const stem=(name||'BhuMitra').replace(/\.pdf$/i,'').replace(/[^\p{L}\p{M}\p{N}-]+/gu,'_').replace(/^_+|_+$/g,'').slice(0,95);
 return [stem||'BhuMitra',page>1?'Page_'+page:'',presets[key][2],plan.multi?'Tiled_'+plan.tiles.length+'_sheets':'',plan.boundary?'Detail':'',plan.target?'1-'+plan.target:''].filter(Boolean).join('_')+'.pdf'
}
// Resolve each side independently from the original bytes. Only the working
// side is allowed to receive editor patches or active survey linework.
export async function surveyPDF({data,page,key,sources,changes,objects,plots,plan,dashed}){
 const roles=presets[key][3],dest=await PDFDocument.create(),ctx=dest.context;
 const vp=page.getViewport({scale:page.bm.scale});
 const groups=[],props=ctx.obj({});
 let out;
 for(const role of roles){
  const s=sources[role],work=role==='work';
  if(!s)throw Error('Choose the '+titles[role]+' source first.');
  const sheet=s.sheet;
  const src=sheet?{pageNumber:sheet.page,userUnit:sheet.pdfPage.userUnit||1,bm:{scale:sheet.renderScale},getViewport:o=>sheet.pdfPage.getViewport(o)}:page;
  const mode=sheet?{layers:sheet.layerIds}:s.ids?{layers:s.ids,survey:work}:s.color;
  if(sheet&&!sheet.layerIds?.length)throw Error('Reopen the copied PDF layer before printing.');
  const useEdits=work&&!sheet;
  const printed=await write(sheet?await sheet.file.arrayBuffer():data,src,mode,
    useEdits?changes:{},useEdits?objects:[],useEdits?plots.filter(p=>p.draw):[],[],[],undefined,
    {flatten:true,sheetInk:colours[role],surveyInk:true,dashed:role==='ss'&&dashed&&roles.length>1,plan:{factor:plan.factor}});
  const file=await PDFDocument.load(printed),p=file.getPage(0);
  if(!out){
   const base=sheet?(await PDFDocument.load(data)).getPage(page.pageNumber-1):p;
   const media=base.getMediaBox(),crop=base.getCropBox();
   out=dest.addPage([media.width,media.height]);
   out.setMediaBox(media.x,media.y,media.width,media.height);
   out.setCropBox(crop.x,crop.y,crop.width,crop.height);out.setRotation(base.getRotation());
   if(page.userUnit&&page.userUnit!==1)out.node.set(N('UserUnit'),ctx.obj(page.userUnit));
   out.node.normalizedEntries().Resources.set(N('Properties'),props)
  }
  const {x,y,width,height}=p.getMediaBox();
  const form=await dest.embedPage(p,{left:x,bottom:y,right:x+width,top:y+height},[1,0,0,1,0,0]);
  const matrix=sheet?sheetMatrix(vp,sheet,sheet.pdfPage.getViewport({scale:sheet.renderScale})):[1,0,0,1,0,0];
  const tag=props.uniqueKey('Survey'),obj=out.node.newXObject('Map',form.ref);
  const ref=ctx.register(ctx.obj({Type:'OCG',Name:PDFHexString.fromText(titles[role])}));
  props.set(tag,ref);groups.push(ref);
  out.pushOperators(PDFOperator.of('/OC '+tag+' BDC q '+matrix.map(v=>v.toFixed(10)).join(' ')+' cm '+obj+' Do Q EMC'))
 }
 dest.catalog.set(N('OCProperties'),ctx.obj({OCGs:groups,D:{Order:groups,ON:groups}}));
 applyPaper(out,page.userUnit||1,plan);
 return dest.save()
}

export function mapChoices(groups,sheets,objects=[]){
 const sets=new Map();
 for(const [id,g] of groups){
  const name=(g.name||id).replace(/\s+-\s+Default$/i,'').trim();
  if(!sets.has(name))sets.set(name,{name,ids:[],key:'layer:'+id});
  sets.get(name).ids.push(id)
 }
 const items=[...sets.values()];
 for(const item of items){
  const inks=new Set();
  for(const o of objects)if(item.ids.includes(o.group)&&!o.source&&!o.filled){
   const ink=o.ink||o.color;
   if(!/^#[a-f0-9]{6}$/i.test(ink))continue;
   const [r,g,b]=[1,3,5].map(i=>parseInt(ink.slice(i,i+2),16));
   if(r>Math.max(g,b)+20)inks.add('rs');
   if(b>Math.max(r,g)+20)inks.add('ss')
  }
  const name=item.name.replace(/[_-]/g,' ');
  const red=referenceName(item.name)||/\b(red|rs)\b|लाल/i.test(name),blue=/\b(blue|ss|kistwar)\b|नील/i.test(name);
  item.role=inks.size===1?[...inks][0]:inks.size===0&&red!==blue?red?'rs':'ss':null
 }
 for(const [i,sheet] of sheets.entries())if(sheet.kind==='pdf'&&sheet.layerIds?.length)
  items.push({sheet,key:'sheet:'+i,name:'Copied sheet · '+sheet.name});
 for(const color of ['red','blue'])items.push({key:color,color,name:color==='red'?'Red lines and text':'Blue lines and text',role:groups.length?null:color==='red'?'rs':'ss'});
 return items
}
