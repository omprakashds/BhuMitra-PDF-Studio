// A secondary, page-specific snapshot. Never resurrect a deleted project.
let database;
function open(){
 if(!database)database=new Promise((resolve,reject)=>{
  const req=indexedDB.open('bhumitra-pdf-recovery',1);
  req.onupgradeneeded=()=>req.result.createObjectStore('pages');
  req.onerror=()=>reject(req.error);
  req.onblocked=()=>reject(Error('Recovery database is busy'));
  req.onsuccess=()=>{
   const db=req.result;
   db.onversionchange=()=>{db.close();database=null};
   resolve(db);
  };
 }).catch(error=>{database=null;throw error});
 return database;
}
export async function snapshotPage(key,raw){
 try{
  const db=await open();
  const tx=db.transaction('pages','readwrite');
  tx.objectStore('pages').put({raw,time:Date.now()},key);
  tx.onabort=()=>console.warn('Secondary recovery snapshot unavailable');
 }catch{} // The primary save has already succeeded.
}
async function previous(key){
 const db=await open();
 return new Promise((resolve,reject)=>{
  const request=db.transaction('pages').objectStore('pages').get(key);
  request.onsuccess=()=>resolve(request.result);
  request.onerror=()=>reject(request.error);
 });
}
function parse(raw){
 const edits=JSON.parse(raw);
 if(!edits||typeof edits!=='object'||Array.isArray(edits))throw Error('Invalid edits');
 return edits;
}
export async function loadEdits(key,storage=globalThis.localStorage,backup=previous,ask=message=>window.confirm(message)){
 if(!storage)return {};
 const raw=storage.getItem(key);
 if(raw===null)return {};
 try{return parse(raw)}catch{}
 let saved,edits;
 try{saved=await backup(key);edits=parse(saved.raw)}
 catch{throw Error('Saved PDF edits are unreadable. Restore a project backup or open a separate copy.')}
 if(!ask('Saved edits are damaged. Restore the snapshot from '+new Date(saved.time).toLocaleString()+'? Cancel leaves the page untouched.'))throw Error('Restore cancelled. Saved edits were left untouched.');
 storage.setItem(key,saved.raw);
 return edits;
}
