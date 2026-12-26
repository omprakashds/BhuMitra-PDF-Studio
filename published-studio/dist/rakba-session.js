import {check} from './rakba-geometry.js';
const points=ring=>ring?.map(p=>[p.x,p.y]);
const signature=g=>JSON.stringify([g.factor,points(g.ring),g.rows.map(r=>[r.row,r.ss,r.target,r.parent,points(r.old),r.label?.x,r.label?.y])]);
const pack=item=>({method:item.method,parts:item.parts.map(ps=>ps.map(({x,y})=>({x,y})))});
export function drafts(groups){
 const out=new Map();
 for(const g of groups){
  if(g.approved||!g.item||!(g.checked.size||g.locks.size||g.undo.length||g.redo.length||g.dirty||g.skipJoins))continue;
  out.set(g.id,{source:signature(g),skipJoins:!!g.skipJoins,item:pack(g.item),checked:[...g.checked],locks:[...g.locks],
   undo:g.undo.slice(-20).map(pack),redo:g.redo.slice(-20).map(pack)})
 }
 return out
}
export function recover(g,data){
 if(!data||g.errors.length||data.source!==signature(g))return false;
 const unpack=v=>{
  const checked=check(g,v.parts,g.factor);
  return checked.ok?{...checked,method:v.method}:null
 };
 const item=unpack(data.item);
 if(!item)return false;
 g.skipJoins=!!data.skipJoins;g.item=item;g.dirty=true;g.approved=false;
 g.checked=new Set(data.checked);g.locks=new Set(data.locks);
 g.undo=data.undo.map(unpack).filter(Boolean);g.redo=data.redo.map(unpack).filter(Boolean);
 return true
}
// A checked SS stays within the RS. A completed RS advances in worksheet order.
export function afterReview(rows,current){
 const {g}=current;
 const index=rows.indexOf(current);
 if(index<0)return current;
 if(!g.approved){
  const pending=x=>x.g===g&&!g.checked.has(x.i);
  return rows.slice(index+1).find(pending)||rows.find(pending)||current
 }
 // Generated neighbours are appended after the Excel rows. Continue from
 // their parent's last worksheet row when one is checked last.
 let anchor=index;
 if(current.r.row==null){
  for(let j=index-1;j>=0;j--){
   if(rows[j].g===g&&rows[j].r.row!=null){anchor=j;break}
  }
 }
 return rows.slice(anchor+1).find(x=>x.g!==g&&x.r.row!=null)||current
}
export const rowKey=x=>x&&JSON.stringify([x.g.id,x.r.row,x.r.ss]);
export function resumeRow(rows,key){
 return rows.find(x=>rowKey(x)===key)||rows.find(x=>x.r.row!=null&&x.r.row===JSON.parse(key||'null')?.[1])
}
// Store the worksheet once. Navigation only updates the small review record.
export function journal(db,pageKey){
 const key='excel-session/1/'+pageKey;
 let token=null;
 return {
  load(){
   return new Promise((resolve,reject)=>{
    const tx=db.transaction('projects'),s=tx.objectStore('projects');
    const book=s.get(key),cursor=s.get(key+'/progress');
    tx.oncomplete=()=>{token=cursor.result?.token;resolve(book.result&&{...book.result,...cursor.result})};
    tx.onabort=()=>reject(Error('Could not read the saved worksheet.'))
   })
  },
  save(book,cursor){
   return new Promise((resolve,reject)=>{
    const tx=db.transaction('projects','readwrite'),s=tx.objectStore('projects');
    const previous=s.get(key+'/progress'),next=crypto.randomUUID();
    let conflict=false;
    previous.onsuccess=()=>{
     if((previous.result?.token??null)!==(token??null)){conflict=true;tx.abort();return}
     if(book)s.put(book,key);
     s.put({...cursor,token:next},key+'/progress')
    };
    tx.oncomplete=()=>{token=next;resolve()};
    tx.onabort=()=>reject(Error(conflict?'Excel changed in another tab. Reopen this page before continuing.':'Could not save Excel progress. Check browser storage.'))
   })
  }
 }
}
