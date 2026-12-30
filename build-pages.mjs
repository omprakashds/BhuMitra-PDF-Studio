// Publish the static editor under GitHub Pages' project path.
import {rollup} from 'rollup';
import fs from 'node:fs';
import path from 'node:path';
const source='published-studio/dist', out='dist';
const base='/BhuMitra-PDF-Studio';
const version='studio-v154';
const qv='?v='+version;
const cacheName='naapi-field-'+version;
const chunks='_next/static/chunks';
const versioned='_next/static/'+version;
const names=fs.readdirSync(source).map(s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'));
const asset=new RegExp("([\\x22'\x60(])/(?=(?:"+names.join('|')+")(?:/|[\\x22'\x60?#)\\\\]))","g");
fs.rmSync(out,{recursive:true,force:true});
fs.cpSync(source,out,{recursive:true});
// Only local PDF and image workflows ship to Pages.
for(const file of ["geojson-map.js", "satellite-picker.js", "google-satellite.js", "sheet-catalog.js", "sheet-coordinates.js", "embedded-map-library.js", "bihar-sheet.js", "atlas.js", "vendor/proj4.js", "vendor/proj4-license.txt", "map-sheets"])fs.rmSync(path.join(out,file),{recursive:true,force:true});
const versionedRootJs=new Set(fs.readdirSync(out).filter(f=>f.endsWith('.js')&&f!=='sw.js'&&f!=='writer.js'));
const absModPattern=new RegExp("([\\x22'\x60])"+base.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+"/([a-z0-9_-]+\\.js)\\1","gi");
const relModPattern=/(["'`])\.\/([a-z0-9_-]+\.js)\1/gi;
const addVersionToModuleRefs=s=>s
 .replace(relModPattern,(m,q,name)=>versionedRootJs.has(name)?`${q}./${name}${qv}${q}`:m)
 .replace(absModPattern,(m,q,name)=>versionedRootJs.has(name)?`${q}${base}/${name}${qv}${q}`:m);
for(const file of fs.readdirSync(out,{recursive:true})){
 const target=path.join(out,file);
 if(!fs.statSync(target).isFile())continue;
 if(file==='manifest.webmanifest'||file==='offline-files.json'){
  const data=JSON.parse(fs.readFileSync(target,'utf8'));
  fs.writeFileSync(target,JSON.stringify(data,(_,v)=>{
   if(typeof v!=='string'||!v.startsWith('/'))return v;
   const next=base+v.replace(chunks,versioned);
   if(file==='offline-files.json'){
    const leaf=v.slice(1);
    if(versionedRootJs.has(leaf))return next+qv;
   }
   return next;
  },2));
 }else if(/\.(js|mjs|css|html)$/.test(file)&&!file.startsWith('tesseract/')&&!file.startsWith('vendor/')){
  let s=fs.readFileSync(target,'utf8').replace(asset,'$1'+base+'/');
  if(file.startsWith('_next/static/chunks/index-')&&s.includes('Unable to preload CSS')){
   const loader='Hc=function(e){return`/`+e}';
   if(!s.includes(loader))throw Error('Review module preload paths');
   s=s.replace(loader,'Hc=function(e){return '+JSON.stringify(base+'/')+'+e}');
  }
  if(file==='index.html'||file.includes('page-B'))s=s.replace(/(["'`])\/manual\1/g,'$1https://github.com/omprakashds/BhuMitra-PDF-Studio#readme$1');
  if(file==='index.html'){
   s=s.replace('<title>BhuMitra PDF Studio</title>', '<title>BhuMitra PDF Studio · '+version.slice(7)+'</title>');
   s=s.replace(`href="${base}/phone.css"`,`href="${base}/phone.css${qv}"`).replace(`href="${base}/bhumitra.css"`,`href="${base}/bhumitra.css${qv}"`);
  }
  if(file.endsWith('/page-B0C3LDIf.js'))s=s.replace('studioView.current={setPdfTools','studioView.current={fileName:U,setPdfTools');
  if(file==='offline.js'){
   s=s.replace('path!=="/"','path!=="'+base+'/"').replaceAll('"naapi-field-19"',JSON.stringify(cacheName));
  }
  if(file==='sw.js'){
   s=s
    .replaceAll('"naapi-field-19"',JSON.stringify(cacheName))
    .replace('self.clients.claim()',`caches.keys().then(ks=>Promise.all(ks.filter(k=>k.startsWith("naapi-field-")&&k!==offlineName).map(k=>caches.delete(k)))).then(()=>self.clients.claim())`)
    .replace('(url.search&&!home)',`(url.search&&!home&&url.search!==${JSON.stringify(qv)})`);
  }
  s=s.replaceAll(chunks+'/',versioned+'/');
  // Append release version query string to root ES module URLs so browsers never mix old and new modules after a deploy.
  if(/\.(js|html)$/.test(file)&&file!=='sw.js'&&file!=='writer.js'){
   s=addVersionToModuleRefs(s);
  }
  // The optional Assistant has no standalone CSS in the public source.
  s=s.replaceAll('_next/static/css/Assistant.lOSpUejG.css','_next/static/css/index.CRS0HfBH.css');
  fs.writeFileSync(target,s);
 }
}
fs.renameSync(path.join(out,chunks),path.join(out,versioned));
const stripQuery=u=>u.split('?')[0];
const files=JSON.parse(fs.readFileSync(out+'/offline-files.json'));
for(const name of files){
 const clean=stripQuery(name);
 if(!clean.startsWith(base+'/')||!fs.existsSync(out+clean.slice(base.length)))throw Error(name);
}
// Group the shell's static dependencies in one request. Keep their public
// entry points for editor tools that import the same modules later.
const page=versioned+'/page-B0C3LDIf.js';
const root=path.resolve(out);
const startup=new Set();
const bundle=await rollup({
 input:path.join(root,page),preserveEntrySignatures:'strict',
 plugins:[{
  name:'studio-shell',
  resolveDynamicImport(spec){if(typeof spec==='string')return false},
  resolveId(spec,parent){
   if(!parent)return null;
   spec=stripQuery(spec);
   const file=spec.startsWith(base+'/')?path.join(root,spec.slice(base.length)):path.resolve(path.dirname(parent),spec);
   const name=path.relative(root,file).split(path.sep).join('/');
   if(name.startsWith('_next/'))return {id:file,external:'relative'};
   if(name.startsWith('..')||['writer.js','pdf-editor.js'].includes(name))throw Error('Unexpected startup dependency '+name);
   if(!startup.has(file)){
    startup.add(file);
    this.emitFile({type:'chunk',id:file,fileName:name,preserveSignature:'strict'})
   }
   return file
  }
 }]
});
const {output}=await bundle.generate({
 format:'es',entryFileNames:page,chunkFileNames:'[name]-[hash].js',compact:true,
 manualChunks:id=>startup.has(id)?'map-shell':undefined
});
await bundle.close();
const shell=output.find(c=>c.name==='map-shell'&&!c.isEntry);
if(!shell||!shell.modules[path.join(root,'worked.js')])throw Error('Missing map shell');
for(const chunk of output){
 if(chunk!==shell&&!files.some(f=>stripQuery(f)===base+'/'+chunk.fileName))throw Error('Unexpected chunk '+chunk.fileName);
 fs.writeFileSync(path.join(root,chunk.fileName),chunk.code)
}
files.push(base+'/'+shell.fileName);
fs.writeFileSync(out+'/offline-files.json',JSON.stringify(files,null,2));
const preload='<link rel="modulepreload" href="'+base+'/'+shell.fileName+'">';
const html=fs.readFileSync(out+'/index.html','utf8').replace('</head>',preload+'</head>');
fs.writeFileSync(out+'/index.html',html);

for(const [,url] of html.matchAll(/(?:src|href)="(\/[^"]+)"/g)){
 const clean=stripQuery(url);
 if(!clean.startsWith(base+'/')||!fs.existsSync(out+clean.slice(base.length)))throw Error(url);
}
// Regression guard: ensure Excel Scale imports the matching versioned rakba-import.js
const excelScaleOut=fs.readFileSync(path.join(out,'excel-scale.js'),'utf8');
if(!excelScaleOut.includes(`./rakba-import.js${qv}`))throw Error('excel-scale.js is missing versioned rakba-import.js import');
const pdfEditorOut=fs.readFileSync(path.join(out,'pdf-editor.js'),'utf8');
if(!pdfEditorOut.includes(`./excel-scale.js${qv}`))throw Error('pdf-editor.js is missing versioned excel-scale.js import');
const swOut=fs.readFileSync(path.join(out,'sw.js'),'utf8');
if(!swOut.includes(cacheName))throw Error('sw.js cache name was not updated');
console.log('Built Studio',version,'for',base,'with',files.length,'offline entries and',versionedRootJs.size,'versioned root modules');
