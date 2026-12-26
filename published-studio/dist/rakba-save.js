import {check,labelPoint} from './rakba-geometry.js';
import {bounds} from './print-boundary.js';
import {printLabels} from './label-export.js';
import {stack} from './reconcile-pdf.js';
import {allow} from './gis.js';
import lib from './writer.js';

export function verifyGreen(g,f,bm){
 if(g.errors.length||!g.item?.ok||!allow(bm,g.ring,true))throw Error('RS '+g.id+' needs review. Check the map lock and source records.');
 const result=check(g,g.item.parts,f);
 if(!result.ok)throw Error(result.reason);
 return result
}
export async function database(){
 return new Promise((resolve,reject)=>{
  const req=indexedDB.open('bhumitra-rakba',1);
  req.onupgradeneeded=()=>req.result.createObjectStore('projects');
  req.onerror=()=>reject(req.error);req.onsuccess=()=>resolve(req.result)
 })
}
export async function loadHistory(db,key){
 return new Promise((resolve,reject)=>{
  const q=db.transaction('projects').objectStore('projects').get(key);
  q.onerror=()=>reject(q.error);q.onsuccess=()=>resolve(q.result||[])
 })
}
export async function saveHistory(db,key,history,updates){
 const tx=db.transaction('projects','readwrite'),store=tx.objectStore('projects');
 return new Promise((resolve,reject)=>{
  const read=store.get(key);
  read.onsuccess=()=>{
   const current=read.result||[];
   if(current.length!==history.length){tx.abort();return}
   store.put([...current,...updates],key)
  };
  tx.oncomplete=()=>resolve([...history,...updates]);
  tx.onabort=()=>reject(Error('Could not save. Check device storage or reopen after changes in another tab.'))
 })
}
export function snapshot(g,f,meta){
 return {...meta,id:g.id,f,when:new Date().toISOString(),method:g.item.method,ring:g.ring.map(({x,y})=>({x,y})),parts:g.item.parts.map(p=>p.map(({x,y})=>({x,y}))),
  rows:g.rows.map(({row,rs,ss,parent,target,raw,original,old,label,inferred,neighbor,surplus,unlabelled})=>({surplus,unlabelled,row,rs,ss,parent,target,raw,original,old:old?.map(({x,y})=>({x,y})),source:unlabelled?'New SS from Excel':surplus?'Provisional surplus':neighbor?'Neighbour':inferred?'Rakba match':old?'Blue':'Generated',label:label?{x:label.x,y:label.y}:null})),
  stats:g.item.stats,warnings:g.warnings,engine:1}
}
export async function greenPDF(opts,approved){
 const {bm,page,vp}=opts;
 const source=await bm.doc.getData(),doc=await lib.PDFDocument.load(source),sheet=doc.getPage(page.pageNumber-1);
 const out=await lib.PDFDocument.create(),box=sheet.getMediaBox(),p=out.addPage([box.width,box.height]);
 p.setMediaBox(box.x,box.y,box.width,box.height);
 const labels=[],commands=['q 0 .48 .32 RG 1 j '+(.48/(page.userUnit||1))+' w'];
 const seen=new Set();
 for(const g of approved){
  const item=verifyGreen(g,g.factor,bm);
  for(const [i,ps] of item.parts.entries()){
   const r=g.rows[i],text=r.ss;
   if(seen.has(text))throw Error('Duplicate SS '+text);seen.add(text);
   commands.push(ps.map((v,j)=>vp.convertToPdfPoint(v.x,v.y).map(n=>+n.toFixed(7)).join(' ')+(j?' l':' m')).join(' ')+' h S');
   const b=bounds(ps),point=labelPoint(ps);
   const h=Math.min(b.width/(text.length+1),b.height*.35,9*bm.scale*(page.userUnit||1));
   labels.push({...point,size:h/(bm.scale*(page.userUnit||1)),group:'base',color:'#007a52',angle:0,align:'center',text})
  }
 }
 commands.push('Q');
 p.pushOperators(lib.PDFOperator.of(commands.join('\n')));
 await printLabels(out,p,labels,vp,bm);
 return stack(source,await out.save(),page.pageNumber,vp,[],{issues:new Map()},new Set(), 'Approved SS')
}
