import {zip,crc} from './_next/static/chunks/colourNames-BoETVYye.js';

const max=200*1024*1024;
const check=ok=>{if(!ok)throw Error('Incomplete or damaged BhuMitra backup. Choose another copy.')};
const suffix=/^[1-9]\d*(?::(?:styles|pens|limits))?$/;
const decoder=new TextDecoder('utf-8',{fatal:true});
function belongs(k,prefix){
 if(typeof k!=='string'||!prefix)return false;
 const base='excel-session/1/'+prefix;
 if(k.startsWith(base))return /^[1-9]\d*(\/progress)?$/.test(k.slice(base.length));
 try{
  const a=JSON.parse(k);
  return Array.isArray(a)&&a.length===6&&Number.isInteger(a[1])&&a[1]>0&&a[0]===prefix+a[1]
 }catch{return false}
}
async function records(prefix,entries){
 if(!prefix)return [];
 const {database}=await import('./rakba-save.js');
 const db=await database();
 try{return await new Promise((resolve,reject)=>{
  const tx=db.transaction('projects',entries?'readwrite':'readonly'),store=tx.objectStore('projects'),out=[];
  tx.oncomplete=()=>resolve(out);
  tx.onabort=()=>reject(tx.error||Error('Could not access Excel progress.'));
  if(entries){
   try{for(const [key,value] of entries)store.add(value,key)}catch(e){tx.abort();reject(e)}
  }else{
   const cursor=store.openCursor();
   cursor.onsuccess=()=>{const c=cursor.result;if(!c)return;if(belongs(c.key,prefix))out.push([c.key,c.value]);c.continue()}
  }
 })}finally{db.close()}
}
// Excel sheets keep row metadata on arrays, which ordinary JSON drops.
function encode(k,v){
 if(v instanceof Map)return {$bm:'map',data:[...v]};
 if(v instanceof Set)return {$bm:'set',data:[...v]};
 if(Array.isArray(v)&&(v.number!==undefined||v.manualMatch!==undefined))
  return {$bm:'row',number:v.number,manualMatch:v.manualMatch,data:[...v]};
 return v
}
function decode(k,v){
 check(!['__proto__','prototype','constructor'].includes(k));
 if(v?.$bm==='map')return new Map(v.data);
 if(v?.$bm==='set')return new Set(v.data);
 if(v?.$bm==='row'){check(Array.isArray(v.data));return Object.assign(v.data,{number:v.number,manualMatch:v.manualMatch})}
 return v
}
export async function saveBundle(project,files,bm,io=records){
 const prefix=bm?bm.key.slice(0,bm.key.lastIndexOf(':')+1):'';
 const edits=[];
 if(prefix){
  for(let i=0;i<localStorage.length;i++){
   const k=localStorage.key(i);
   if(k.startsWith(prefix)&&suffix.test(k.slice(prefix.length)))edits.push([k.slice(prefix.length),localStorage.getItem(k)])
  }
 }
 if(files.some(f=>!f?.size)||files.length!==1+project.sheets.length)throw Error('Wait for all map sheets to finish loading.');
 if(files.reduce((n,f)=>n+f.size,0)>max)throw Error('Backup exceeds 200 MB.');
 const manifest={format:'BhuMitra',version:1,date:new Date().toISOString(),project,prefix,edits,excel:await io(prefix)};
 const entries=[{name:'manifest.json',data:JSON.stringify(manifest,encode)}];
 for(const [i,f] of files.entries())entries.push({name:'source-'+i,data:new Uint8Array(await f.arrayBuffer())});
 const result=zip(entries);
 if(result.size>max)throw Error('Backup exceeds 200 MB.');
 return result
}
async function unpack(blob){
 check(blob.size>=22&&blob.size<=max);
 const b=new Uint8Array(await blob.arrayBuffer()),d=new DataView(b.buffer),end=b.length-22;
 const u=i=>d.getUint32(i,true),s=i=>d.getUint16(i,true);
 check(u(end)===0x06054b50&&s(end+8)===s(end+10)&&s(end+10)>=2);
 const start=u(end+16),parts=[];
 let p=0,c=start;
 for(let i=0;i<s(end+10);i++){
  check(c+46<=end&&p+30<=start&&u(c)===0x02014b50&&u(p)===0x04034b50&&u(c+42)===p&&s(p+8)===0);
  const name=i?'source-'+(i-1):'manifest.json',a=p+30+name.length,n=u(p+18);
  check(s(p+26)===name.length&&s(c+28)===name.length&&decoder.decode(b.subarray(p+30,a))===name&&decoder.decode(b.subarray(c+46,c+46+name.length))===name);
  check(n>0&&a+n<=start&&u(p+22)===n&&u(c+20)===n&&u(c+24)===n);
  const data=b.subarray(a,a+n);
  check(crc(data)===u(p+14)&&u(c+16)===u(p+14));
  parts.push(data);p=a+n;c+=46+name.length
 }
 check(c===end&&p===start&&end-start===u(end+12));
 return parts
}
export async function openBundle(blob,io=records,verify){
 const [json,...parts]=await unpack(blob);
 const m=JSON.parse(decoder.decode(json),decode);
 if(m.format!=='BhuMitra'||m.version!==1)throw Error('Unsupported backup version.');
 const {project,prefix}=m;
 check(project&&typeof project.fileName==='string'&&Number.isInteger(project.page)&&project.page>0&&Array.isArray(project.sheets)&&parts.length===project.sheets.length+1);
 check(Array.isArray(project.plots)&&project.plots.every(t=>Array.isArray(t.points)&&t.points.length>=3&&t.points.every(p=>Number.isFinite(p.x)&&Number.isFinite(p.y))));
 check(prefix===''||/^bhumitra:pdf:1:[\w-]+:$/.test(prefix));
 const files=parts.map((b,i)=>{
  const meta=i?project.sheets[i-1]:project;
  const pdf=decoder.decode(b.slice(0,5).map(x=>x>127?0:x))==='%PDF-';
  check(b.length<=40*1024*1024&&(pdf||b[0]===137&&b[1]===80||b[0]===255&&b[1]===216||b[0]===82&&b[1]===73));
  check(pdf===Boolean(meta.fileType==='application/pdf'||/\.pdf$/i.test(meta.fileName||meta.name)));
  return new Blob([b],{type:pdf?'application/pdf':b[0]===137?'image/png':b[0]===255?'image/jpeg':'image/webp'})
 });
 if(verify)for(const [i,file] of files.entries())await verify(file,i?project.sheets[i-1].page||1:project.page);
 const id=crypto.randomUUID(),scope=prefix?'bhumitra:pdf:1:copy-'+id+':':'';
 project.recoveryId=id;project.id=project.fileId+':'+project.page+':'+id;
 const move=s=>s.split(prefix).join(scope);
 const excel=m.excel.map(([k,v])=>{
  check(belongs(k,prefix)&&belongs(move(k),scope));
  return [move(k),JSON.parse(move(JSON.stringify(v,encode)),decode)]
 });
 const edits=m.edits.map(([k,v])=>{
  check(prefix&&suffix.test(k)&&typeof v==='string');
  JSON.parse(v,decode);return [scope+k,move(v)]
 });
 const written=[];
 try{
  for(const [k,v] of edits){check(localStorage.getItem(k)===null);localStorage.setItem(k,v);written.push(k)}
  if(excel.length)await io(scope,excel)
 }catch(e){for(const k of written)localStorage.removeItem(k);throw e}
 return {project,files}
}
