import {balance} from './rakba-balance.js';
import {plotId} from './plot-id.js';
import {infer} from './rakba-match.js';
import {overlaps} from './rakba-geometry.js';
import {workbook} from './ledger.js';
import {inside} from './pdf-offset.js';
import {area} from './pdf-objects.js';
export const headings=['RS Plot','RS Rakba','SS Plot','SS Rakba'];
export const example=[headings,['1',10,'1',3],['1',10,'',4],['1',10,'3',3],['2',15,'4',5],['2',15,'5',5],['2',15,'6',5]];
export const canonical=s=>String(s??'').trim().toLowerCase().replace(/[०-९]/g,d=>String(d.charCodeAt(0)-2406)).replace(/[⁄∕]/g,'/').replace(/\s+/g,'');
export const factor=scale=>scale>0?scale*scale/40.468564224:0;
export function csv(text){return [...csvRows(text)]}
export function* csvRows(text){
 text=text.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n');
 const delim=[',',';','\t'].sort((a,b)=>text.split('\n',1)[0].split(b).length-text.split('\n',1)[0].split(a).length)[0];
 let field='',row=[],quote=false,line=1;
 row.number=line;
 for(let i=0;i<=text.length;i++){
  const c=text[i]??'\n';
  if(c==='"'){
   if(quote&&text[i+1]==='"'){field+='"';i++}else quote=!quote
  }else if(!quote&&(c===delim||c==='\n')){
   row.push(field.trim());field='';
   if(c==='\n'){yield row;row=[];row.number=line+1}
  }else field+=c;
  if(c==='\n')line++
 }
 if(quote)throw Error('Unclosed quotation mark in CSV.');
}
export async function loadTable(file,mapping=false){
 if(!file||file.size>8e6)throw Error('Choose a CSV or XLSX under 8 MB.');
 const rows=/\.csv$/i.test(file.name)?csv(await file.text()):await workbook(file,true);
 const table=rows.filter(r=>r.some(s=>String(s).trim()));
 // Do not consume a numeric first record as column headings.
 if(mapping&&table.length&&table[0].some(v=>/^\d/.test(canonical(v)))&&autoMap(table[0]).every(i=>i<0)){
  const header=Array(table[0].length).fill('');
  header.number=0;table.unshift(header)
 }
 if(table.length<2)throw Error('Use a header row followed by the plot records on the first worksheet.');
 return table
}
export function autoMap(header){
 const keys=Array.from(header,s=>canonical(s).replace(/आर[.]?एस/g,'rs').replace(/एस[.]?एस/g,'ss').replace(/रकबा|रकवा|क्षेत्रफल/g,'area').replace(/[^a-z]/g,''));
 return ['rs','rs','ss','ss'].map((k,i)=>keys.findIndex(s=>s.startsWith(k)&&(i%2?/(area|rakba|rakwa|rakaba|rakva|decimal)/.test(s):!/(area|rakba|rakwa|rakaba|rakva|decimal)/.test(s))))
}
const amount=v=>/^(?:\d+\.?\d*|\.\d+)$/.test(v)&&isFinite(+v)&&+v>0?+v:null;
export function records(table,map){
 if(new Set(map).size!==4||map.some((n,i)=>n<0&&i!==2))throw Error('Select RS Plot, RS Rakba and SS Rakba. SS Plot is optional.');
 let prior='',rakba='';
 const out=[],seen=new Map(),groups=new Map();
 for(const [i,row] of table.slice(1).entries()){
  if(!row.some(v=>String(v).trim()))continue;
  const raw=map.map(n=>String(row[n]??'').trim());
  const [rs,a,ss,t]=raw.map((v,k)=>k%2?canonical(v):plotId(v));
  if(rs&&rs!==prior)rakba='';
  if(rs)prior=rs;
  if(a)rakba=a;
  const r={rs:prior,ss,parent:amount(rakba),target:amount(t),raw,row:row.number||i+2,errors:[]};
  if(!prior||prior==='#check')r.errors.push('Missing RS number');
  if(ss==='#check')r.errors.push('Missing SS number');
  if(!r.parent||!r.target)r.errors.push('Enter positive Rakba');
  if(ss&&seen.has(ss)){
   const first=seen.get(ss),reason=first.rs===prior?'Duplicate RS–SS pair':'SS under multiple parents';
   if(!first.errors.includes(reason))first.errors.push(reason);
   r.errors.push(reason)
  }else if(ss)seen.set(ss,r);
  if(!groups.has(prior))groups.set(prior,[]);
  groups.get(prior).push(r);out.push(r)
 }
 for(const list of groups.values())if(new Set(list.map(r=>r.parent).filter(Boolean)).size>1)for(const r of list)r.errors.push('Inconsistent RS Rakba');
 return out
}
function contains(c,p){
 const b=c.box;
 return p.x>=b.x&&p.y>=b.y&&p.x<=b.x+b.width&&p.y<=b.y+b.height&&inside(c.points,p)
}
// Cache the local match BEFORE cross-RS validation and provisional numbers.
// Recheck ownership and reservations across the worksheet on each correction.
const copyMatch=g=>({...g,errors:[...g.errors],warnings:[...g.warnings],
 rows:g.rows.map(r=>({...r,errors:[...r.errors]}))});
const touchesBox=(a,b)=>a&&a.x<=b.x+b.width&&b.x<=a.x+a.width&&a.y<=b.y+b.height&&b.y<=a.y+a.height;
export function match(records,red,blue,scale,choices={},prior=new Map(),cache=null){
 const previous=cache?.red===red&&cache.scale===scale?cache.entries:null;
 const entries=new Map(),pairs=previous?cache.pairs:new WeakMap();
 const changed=new Set(),boxes=[];
 if(previous&&cache.blue!==blue){
  const old=cache.blue;
  if(old.cells!==blue.cells){
   // Re-rendering a PDF replaces even numerically identical point arrays.
   const key=c=>JSON.stringify(c.points.map(p=>[p.x,p.y]));
   const oldKeys=new Set(old.cells.map(key)),newKeys=new Set(blue.cells.map(key));
   for(const c of old.cells)if(!newKeys.has(key(c)))boxes.push(c.box);
   for(const c of blue.cells)if(!oldKeys.has(key(c)))boxes.push(c.box)
  }
  const byId=ls=>{
   const m=new Map();
   for(const l of ls){if(!m.has(l.value))m.set(l.value,[]);m.get(l.value).push(l)}
   return m
  };
  const a=byId(old.labels),b=byId(blue.labels);
  for(const v of new Set([...a.keys(),...b.keys()]))if(JSON.stringify(a.get(v))!==JSON.stringify(b.get(v))){
   changed.add(v);
   for(const l of [...a.get(v)||[],...b.get(v)||[]]){
    boxes.push({x:l.x,y:l.y,width:0,height:0});
    for(const layer of [old,blue])for(const c of layer.cells)if(contains(c,l))boxes.push(c.box)
   }
  }
 }
 const parents=new Map();
 if(cache)for(const r of records)if(r.ss){
  if(!parents.has(r.ss))parents.set(r.ss,new Set());
  parents.get(r.ss).add(r.rs)
 }
 const groups=new Map(),f=factor(scale),reserved=new Set(records.map(r=>r.ss).filter(Boolean));
 for(const r of records){
  if(!groups.has(r.rs))groups.set(r.rs,{id:r.rs,rows:[],errors:[],warnings:[]});
  groups.get(r.rs).rows.push({...r,errors:[...r.errors]})
 }
 for(const g of groups.values()){
  const last=previous?.get(g.id);
  const signature=cache&&JSON.stringify([g.rows,choices['rs:'+g.id],g.rows.map(r=>[choices['ss:'+r.row],Array.from(parents.get(r.ss)||[])])]);
  if(last&&last.signature===signature&&!boxes.some(b=>touchesBox(last.base.box,b))&&
     !g.rows.some(r=>changed.has(r.ss))&&last.local.every(v=>!changed.has(v)&&reserved.has(v)===cache.reserved.has(v))){
   entries.set(g.id,{...last});
   groups.set(g.id,copyMatch(last.base));
   continue
  }
  const local=[];
  const labels=red.labels.filter(l=>l.value===g.id);
  g.options=red.cells.filter(c=>labels.some(l=>contains(c,l)));
  const cell=g.options.length===1&&labels.length===1?g.options[0]:g.options[choices['rs:'+g.id]];
  if(!cell){
   g.missing=g.options.length?'Choose outline':labels.length?'No closed outline':'Label missing';
   g.errors.push(g.options.length?'Choose RS outline':labels.length?'RS label found, but no closed red boundary surrounds it. Check the boundary layer.':'No matching RS outline · check RS number and red layer')
  }

  if(!f)g.errors.push('Verify map scale');
  if(cell){
   g.ring=cell.points;g.box=cell.box;
   if(red.labels.some(p=>p.value!==g.id&&contains(cell,p)))g.errors.push('Multiple RS labels inside boundary');
   const insideBlue=blue.labels.filter(p=>contains(cell,p));
   if(cache)for(const l of insideBlue)local.push(l.value);
   // A repeated number can represent a second share of a single blue parcel.
   // Keep the first occurrence and resolve just the extra row before validation.
   const repeated=g.rows.filter(r=>r.errors.includes('Duplicate RS–SS pair'));
   if(repeated.length===2&&repeated[0].ss===repeated[1].ss&&
      g.rows.every(r=>r.errors.every(msg=>msg==='Duplicate RS–SS pair'))&&
      insideBlue.filter(l=>l.value===repeated[0].ss).length===1&&
      blue.labels.filter(l=>l.value===repeated[0].ss).length===1){
    for(const r of repeated)r.errors=[];
    repeated[1].duplicateOf=repeated[1].ss;repeated[1].ss=''
   }
   infer(g,insideBlue,blue,f,reserved,contains);
   const extra=insideBlue.filter(l=>!g.rows.some(r=>r.ss===l.value));
   if(extra.length)g.errors.push('Unlisted SS inside parent · '+extra.map(l=>l.value).join(', '));
   g.total=g.rows.reduce((n,r)=>n+(r.target||0),0);
   g.available=f?area(g.ring)*f:null;
   g.delta=g.available-g.total;
   g.partial=g.rows.some(r=>r.neighbor);
   if(!g.partial&&f&&Math.abs(g.delta)>.005)g.warnings.push('Measured RS minus SS targets '+g.delta.toFixed(3)+' decimal');
   if(!g.partial&&Math.abs(g.total-g.rows[0].parent)>.005)g.warnings.push('Excel parent and child totals differ');

  }
  if(g.rows.some(r=>r.errors.length))g.errors.push('Correct the Excel rows for this RS');
  for(const r of g.rows){
   if(r.unlabelled){r.options=[];continue}
   const hits=blue.labels.filter(p=>p.value===r.ss),local=hits.filter(p=>cell&&contains(cell,p));
   r.options=local.flatMap(l=>blue.cells.filter(c=>contains(c,l)).map(c=>({l,c})));
   const pick=r.options.length===1?r.options[0]:r.options[choices['ss:'+r.row]];
   r.label=pick?.l||(local.length===1?local[0]:null);r.old=pick?.c.points;
   if(hits.length&&!local.length&&cell)g.errors.push('SS '+r.ss+' is outside this RS');
   if((r.options.length>1||local.length>1)&&!pick)g.errors.push('Choose SS '+r.ss+' outline');
   if(!r.old)g.warnings.push('SS '+r.ss+' needs a proposed boundary');

   if(r.old&&blue.labels.some(l=>l!==r.label&&contains(pick.c,l)))g.warnings.push('Check shared blue outline');
  }
  g.errors=[...new Set(g.errors)];g.warnings=[...new Set(g.warnings)];
  if(cache)entries.set(g.id,{signature,local,base:copyMatch(g)})
 }
 const owners=new Map();
 for(const g of groups.values())for(const r of g.rows)if(r.ss){
  const owner=owners.get(r.ss);
  if(owner&&owner!==g){
   const msg='SS '+r.ss+' occurs in two RS outlines';
   g.errors.push(msg);owner.errors.push(msg)
  }
  owners.set(r.ss,g)
 }
 const ordered=[...groups.values()].filter(g=>g.ring).sort((a,b)=>a.box.x-b.box.x);
 for(const [i,g] of ordered.entries()){
  const a=g.box;
  for(let j=i+1;j<ordered.length;j++){
   const h=ordered[j],b=h.box;
   if(b.x>=a.x+a.width)break;
   if(a.y>=b.y+b.height||b.y>=a.y+a.height)continue;
   let comparisons=pairs.get(g.ring);
   if(!comparisons){comparisons=new WeakMap();pairs.set(g.ring,comparisons)}
   if(!comparisons.has(h.ring))comparisons.set(h.ring,overlaps(g.ring,h.ring));
   if(comparisons.get(h.ring)){
    g.errors.push('Overlaps RS '+h.id);
    h.errors.push('Overlaps RS '+g.id)
   }
  }
 }
 balance([...groups.values()],blue,choices,prior);
 if(cache){
  for(const [id,g] of groups){
   const entry=entries.get(id);
   const checks=JSON.stringify([g.errors,g.warnings,g.rows.map(r=>r.ss),prior.get(id)?.when]);
   if(entry.checks===checks)groups.set(id,entry.result);
   else Object.assign(entry,{checks,result:g})
  }
  Object.assign(cache,{red,blue,scale,reserved,entries,pairs})
 }
 return [...groups.values()]
}

// Inspect the candidate worksheet independently of the active map session.
export function validateMapping(table,columns,labels={}){
 const issues=[],affected=new Set(),groups=new Map(),seen=new Set();
 const width=table.reduce((n,row)=>Math.max(n,row.length),0);
 const header=Array.from({length:width},(_,i)=>table[0][i]||'');
 const map=columns.slice(),first=table[0].number??1;
 const add=(row,col,message,value='')=>{
  issues.push({row:row===0?'Header':row,col,message,value});
  if(typeof row==='number'&&row!==first)affected.add(row)
 };
 const letters=i=>i<0?'':letters(Math.floor(i/26)-1)+String.fromCharCode(65+i%26);
 const field=i=>(columns[i]>=0?letters(columns[i])+' · ':'')+headings[i];
 for(let i=0;i<4;i++){
  const col=columns[i];
  if(col<0||seen.has(col)){
   if(col>=0)add(first,field(i),'Column used twice. Choose a different column or leave blank.');
   if(i===2)map[i]=-1;
   else{
    if(col<0)add(first,field(i),'Missing column. Map it here or fill values later.');
    map[i]=header.push(headings[i]+' (missing)')-1
   }
  }else{
   seen.add(col);
   if(!header[col]||autoMap([header[col]])[i]!==0)add(first,field(i),'Check selected header',header[col])
  }
 }
 const names=new Set(),used=new Set();
 for(const row of table)for(const k of Object.keys(row)){
  if(/^\d+$/.test(k)&&String(row[k]??'').trim())used.add(+k)
 }
 header.slice(0,width).forEach((v,i)=>{
  if(!used.has(i))return;
  const key=canonical(v);
  if(!key||names.has(key))add(first,letters(i),key?'Repeated column heading':'Blank column heading',v);
  names.add(key)
 });
 const input=records(table,map);
 let prev=first;
 for(const r of input){
  if(r.row>prev+1)add(prev+2===r.row?String(prev+1):(prev+1)+'–'+(r.row-1),'Row','Blank row inside worksheet');
  prev=r.row;
  for(const reason of r.errors){
   if(reason==='Enter positive Rakba')continue;
   const i=reason.includes('Rakba')?1:reason==='Missing RS number'?0:2;
   add(r.row,field(i),reason,r.raw[i])
  }
  for(const [i,v] of [[1,r.parent],[3,r.target]])if(!v)
   add(r.row,field(i),r.raw[i]==='#CHECK'?'Formula, unsupported type or cell error. Paste values.':r.raw[i]?'Expected positive Rakba in decimal':'Missing Rakba',r.raw[i]);
  for(const [i,id,set] of [[0,r.rs,labels.rs],[2,r.ss,labels.ss]]){
   if(!id||id==='#check')continue;
   if(!/^\d+[a-z]?(?:\/\d+[a-z]?)*$/.test(id))add(r.row,field(i),'Check plot number format',id);
   else if(set&&!set.has(id))add(r.row,field(i),'Number missing from selected map layer',id)
  }
  if(!groups.has(r.rs))groups.set(r.rs,[]);
  groups.get(r.rs).push(r)
 }
 for(const list of groups.values()){
  const r=list[0];
  if(!r.rs||!r.parent||!list.every(x=>x.target&&x.parent===r.parent))continue;
  const total=list.reduce((n,x)=>n+x.target,0);
  if(Math.abs(total-r.parent)>.000005){
   add(r.row,field(3),'RS '+r.rs+' · SS total '+Number(total.toFixed(5))+' differs from RS Rakba',r.parent);
   for(const child of list)affected.add(child.row)
  }
 }
 return {map,header,issues,affected,width,count:input.length}
}
