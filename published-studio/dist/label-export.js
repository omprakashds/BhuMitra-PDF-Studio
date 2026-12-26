import {paintCode} from './print-layout.js';
import lib from './writer.js';
import {geometry,hex,unicodeMap} from './map-labels.js';
import {widths} from './fonts/metrics.js';
const {PDFName,PDFString,PDFOperator}=lib,N=PDFName.of;
const num=v=>String(+v.toFixed(7));
async function embed(ctx,style,load){
 const name='BhuMitraMap-'+style,bytes=await load(style);
 const file=ctx.register(ctx.flateStream(bytes,{Length1:bytes.length}));
 const descriptor=ctx.register(ctx.obj({Type:'FontDescriptor',FontName:name,Flags:4,FontBBox:[-500,-500,9000,1200],ItalicAngle:0,Ascent:1069,Descent:-293,CapHeight:714,StemV:style==='Bold'?140:85,FontFile2:file}));
 const W=Object.values(widths[style]).sort((a,b)=>a[0]-b[0]).flatMap(([id,w])=>[id,[w]]);
 const cid=ctx.register(ctx.obj({Type:'Font',Subtype:'CIDFontType2',BaseFont:name,CIDSystemInfo:{Registry:PDFString.of('Adobe'),Ordering:PDFString.of('Identity'),Supplement:0},FontDescriptor:descriptor,CIDToGIDMap:'Identity',W}));
 return ctx.register(ctx.obj({Type:'Font',Subtype:'Type0',BaseFont:name,Encoding:'Identity-H',DescendantFonts:[cid],ToUnicode:ctx.register(ctx.flateStream(unicodeMap(style)))}))
}
export async function loadFont(style){
 const res=await fetch(new URL('./fonts/'+style+'.ttf',import.meta.url));
 if(!res.ok)throw Error('Map font unavailable.');
 return new Uint8Array(await res.arrayBuffer())
}
export async function printLabels(file,page,labels,vp,bm,load=loadFont){
 const ctx=file.context,fonts=new Map(),props=new Map();
 const res=page.node.normalizedEntries().Resources;
 let properties=res.lookup(N('Properties'));
 if(!properties){properties=ctx.obj({});res.set(N('Properties'),properties)}
 const groups=new Map(ctx.enumerateIndirectObjects().filter(([,o])=>o.get?.(N('Type'))===N('OCG')).map(([r])=>[r.objectNumber+'R'+(r.generationNumber||''),r]));
 for(const l of labels){
  if(!/^#[a-f\d]{6}$/i.test(l.color))throw Error('Invalid label colour.');
  const {origin,a,style,str}=geometry(l,bm.scale*(bm.userUnit||1));
  if(!fonts.has(style))fonts.set(style,page.node.newFontDictionary('BM'+style,await embed(ctx,style,load)));
  const [x,y]=vp.convertToPdfPoint(origin.x,origin.y),[u,v]=vp.convertToPdfPoint(origin.x+Math.cos(a),origin.y+Math.sin(a));
  const angle=Math.atan2(v-y,u-x),c=Math.cos(angle),s=Math.sin(angle);
  const ink=[1,3,5].map(i=>num(parseInt(l.color.slice(i,i+2),16)/255)).join(' ');
  const data=[...str].map(k=>hex(widths[style][k][0])).join('');
  let command='q '+paintCode(ctx,res,l,1,null,true)+ink+' rg BT '+fonts.get(style)+' '+num(l.size/(bm.userUnit||1))+' Tf 0 Tr 0 Tc 0 Tw 100 Tz 0 Ts '+[c,s,-s,c,x,y].map(num).join(' ')+' Tm <'+data+'> Tj ET Q';
  if(l.group!=='base'){
   if(!groups.has(l.group))throw Error('Could not identify the layer for '+l.text);
   if(!props.has(l.group)){
    const name=properties.uniqueKey('BMLabel');
    properties.set(name,groups.get(l.group));props.set(l.group,name)
   }
   command='/OC '+props.get(l.group)+' BDC '+command+' EMC'
  }
  page.pushOperators(PDFOperator.of(command))
 }
}
