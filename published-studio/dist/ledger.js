// Read the first worksheet locally. Bound expanded XML and never evaluate formulas.
export async function workbook(file,strict=false,onBatch){
 if(!file||file.size>8e6)throw Error("Choose an XLSX file under 8 MB.");
 const data=await file.arrayBuffer(),v=new DataView(data);
 const u=i=>v.getUint16(i,true),d=i=>v.getUint32(i,true),dec=new TextDecoder();
 let end=data.byteLength-22;
 while(end>=0&&d(end)!==0x06054b50)end--;
 if(end<0)throw Error("Select a valid .xlsx workbook.");
 const files={};
 for(let i=0,j=d(end+16);i<u(end+10);i++){
  if(d(j)!==0x02014b50)throw Error("Invalid directory");
  const name=dec.decode(data.slice(j+46,j+46+u(j+28)));
  if(name==="xl/_rels/workbook.xml.rels"||/^xl\/(workbook|sharedStrings|worksheets\/sheet[0-9]+)\.xml$/.test(name))files[name]=j;
  j+=46+u(j+28)+u(j+30)+u(j+32);
 }
 async function xml(path,tag,rowsOnly=false){
  const j=files[path];if(j===undefined)return [];
  const h=d(j+42),start=h+30+u(h+26)+u(h+28);
  let stream=file.slice(start,start+d(j+20)).stream();
  if(u(j+10)===8)stream=stream.pipeThrough(new DecompressionStream("deflate-raw"));
  if(rowsOnly)return stream;
  const reader=stream.getReader();let text="",len=0;
  for(;;){const {done,value}=await reader.read();if(done)break;
   if((len+=value.length)>12e6){await reader.cancel();throw Error("Worksheet too large.")}
   text+=dec.decode(value,{stream:true});
  }
  text+=dec.decode();if(/<!DOCTYPE/i.test(text))throw Error("Invalid XML.");
  const doc=new DOMParser().parseFromString(text,"application/xml");
  if(doc.querySelector('parsererror'))throw Error('Invalid worksheet XML.');
  return [...doc.getElementsByTagNameNS("*",tag)];
 }
 const shared=(await xml("xl/sharedStrings.xml","si")).map(s=>s.textContent);
 const first=(await xml("xl/workbook.xml","sheet"))[0];
 const rel=(await xml("xl/_rels/workbook.xml.rels","Relationship")).find(x=>x.getAttribute("Id")===first?.getAttribute("r:id"));
 const path=rel?.getAttribute("Target")?.replace(/^\/?(xl\/)?/,"xl/")||Object.keys(files).find(k=>k.includes("worksheets/"));
 if(!path||!files[path])throw Error('Missing first worksheet.');
 if(!onBatch)return (await xml(path,"row")).map(decodeRow);
 // Excel Scale can stop decompression as soon as its layer is complete.
 // Keep the worksheet namespace declarations for prefixed cells.
 const stream=await xml(path,"row",true);
 if(!stream.getReader)throw Error('Missing worksheet.');
 const reader=stream.getReader();
 let buffer='',total=0,root='',endTag='',index=0;
 try{
  for(;;){
   const {done,value}=await reader.read();
   if((total+=value?.length||0)>12e6)throw Error("Worksheet too large.");
   buffer+=dec.decode(value,{stream:!done});
   if(/<!DOCTYPE/i.test(buffer))throw Error("Invalid XML.");
   if(!root){
    const m=buffer.match(/<((?:[\w.-]+:)?worksheet)\b[^>]*>/);
    if(m){root=m[0];endTag='</'+m[1]+'>';buffer=buffer.slice(m.index+root.length)}
   }
   while(root){
    const re=/<\/(?:[\w.-]+:)?row\s*>|<(?:[\w.-]+:)?row\b[^>]*\/>/g;
    let end=0,n=0;
    while(n<96&&re.exec(buffer)){end=re.lastIndex;n++}
    if(!end)break;
    const start=buffer.search(/<(?:[\w.-]+:)?row\b/);
    const doc=new DOMParser().parseFromString(root+buffer.slice(start,end)+endTag,'application/xml');
    if(doc.querySelector('parsererror'))throw Error('Invalid worksheet rows.');
    buffer=buffer.slice(end);
    const batch=[...doc.getElementsByTagNameNS('*','row')].map(r=>decodeRow(r,index++));
    if(await onBatch(batch))return;
   }
   if(done){if(!root||/<(?:[\w.-]+:)?row\b/.test(buffer))throw Error('Incomplete worksheet.');return}
  }
 }finally{await reader.cancel()}
 function decodeRow(r,i){
  const row=[];
  if(strict)row.number=Number(r.getAttribute('r'))||i+1;
  for(const c of r.children){
   const letters=c.getAttribute("r")?.match(/^([A-Z]+)\d+$/)?.[1];
   if(!letters)continue;
   const col=[...letters].reduce((v,c)=>v*26+c.charCodeAt(0)-64,0)-1;
   if(col>16383)throw Error('Invalid worksheet column.');
   if(c.querySelector('f')||['e','b','d'].includes(c.getAttribute('t'))){
    if(strict)row[col]='#CHECK';
    continue
   }
   const raw=c.querySelector("v")?.textContent??c.textContent;
   row[col]=String(c.getAttribute("t")==="s"?shared[Number(raw)]??"":raw).trim()
  }
  return row;
 }
}
export function rowsToRecords(rows){
 const head=rows.shift()?.map(v=>v.toLowerCase().replace(/[ ._()-]/g,""))||[];
 const index=re=>head.findIndex(v=>v&&re.test(v));
 const p=index(/^(khesr?a|khesara|plot|खेसरा|प्लॉट|खसरा)/),k=index(/^(khata|खाता)/),a=index(/^(area|decimal|rakba|rakawa|रकबा|डिसमिल)/);
 if(p<0)throw Error("Use Khesra, Khata and Rakba (decimal) as column headings.");
 return rows.filter(r=>r[p]).map(r=>[r[p],r[k]||"",r[a]||""]);
}
export function ledgerUI(I,L){
 const h=L.jsx;
 return function Ledger({plots,backup,restore,download,focus,keyId}){
  const [list,set]=I.useState([]),[q,search]=I.useState(""),[status,say]=I.useState(""),[,bumpLang]=I.useReducer(n=>n+1,0);
  I.useEffect(()=>{
   if(typeof MutationObserver==="undefined")return;
   const obs=new MutationObserver(bumpLang);
   obs.observe(document.documentElement,{attributes:true,attributeFilter:["lang"]});
   return()=>obs.disconnect()
  },[]);
  const isHi=typeof document!=="undefined"&&document.documentElement.lang==="hi";
  const key="naapi:records:"+keyId;
  I.useEffect(()=>{try{set(JSON.parse(localStorage.getItem(key)||"[]"))}catch{set([])}search("");say("")},[key]);
  const filtered=list.filter(r=>r.join(" ").includes(q));
  return h("details",{className:"field-tools",children:[
   h("summary",{children:isHi?"भूमि रिकॉर्ड व पुरानी JSON":"Land records & legacy JSON"}),
   h("div",{children:[
    h("small",{children:"First Excel sheet · Khesra, Khata, Rakba (decimal). Stored separately on this device. Export records separately for backup."}),
    h("input",{type:"file",accept:".xlsx","aria-label":"Import Excel records",disabled:!keyId,onChange:async e=>{
      const file=e.target.files[0];e.target.value="";if(!file)return;
      try{const records=rowsToRecords(await workbook(file));if(!records.length)throw Error("No records found.");
       if(list.length&&!confirm("Replace the saved records for this map?"))return;
       localStorage.setItem(key,JSON.stringify(records));set(records);search("");say(records.length+" records saved.")
      }catch(error){say(error.message)}
    }}),
    status&&h("small",{role:"status",children:status}),
    !!list.length&&h("button",{onClick:()=>download([["Khesra","Khata","Rakba (decimal)"],...list]),children:"Export "+list.length+" records"}),
    !!list.length&&h("input",{type:"search",value:q,placeholder:"Khesra / Khata",onChange:e=>search(e.target.value)}),
    h("details",{children:[
     h("summary",{children:isHi?"पुरानी JSON फ़ाइलें":"Legacy project files"}),
     h("button",{onClick:backup,children:isHi?"JSON सहेजें":"Export JSON"}),
     h("label",{children:[isHi?"JSON खोलें":"Import JSON",h("input",{type:"file",accept:".json",onChange:e=>{const f=e.target.files[0];e.target.value="";if(f)restore(f)}})]})
    ]}),
    h("div",{className:"record-list",children:filtered.slice(0,80).map(([p,k,a],i)=>h("button",{onClick:()=>focus(p),children:p+" · Khata "+(k||"—")+" · "+(a||"—")+" dec"},i))})
   ]})
  ]})
 }
}
