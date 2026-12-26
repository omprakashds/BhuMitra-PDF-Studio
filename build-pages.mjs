// Publish the static editor under GitHub Pages' project path.
import fs from 'node:fs';
import path from 'node:path';
const source='published-studio/dist', out='dist';
const base='/BhuMitra-PDF-Studio';
const chunks='_next/static/chunks';
const versioned='_next/static/studio-v66';
const names=fs.readdirSync(source).map(s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'));
const asset=new RegExp("([\\x22'\x60(])/(?=(?:"+names.join('|')+")(?:/|[\\x22'\x60?#)]))","g");
fs.rmSync(out,{recursive:true,force:true});
fs.cpSync(source,out,{recursive:true});
// Only local PDF and image workflows ship to Pages.
for(const file of ["geojson-map.js", "satellite-picker.js", "google-satellite.js", "sheet-catalog.js", "sheet-coordinates.js", "embedded-map-library.js", "bihar-sheet.js", "atlas.js", "vendor/proj4.js", "vendor/proj4-license.txt", "map-sheets"])fs.rmSync(path.join(out,file),{recursive:true,force:true});
for(const file of fs.readdirSync(out,{recursive:true})){
 const target=path.join(out,file);
 if(!fs.statSync(target).isFile())continue;
 if(file==='manifest.webmanifest'||file==='offline-files.json'){
  const data=JSON.parse(fs.readFileSync(target,'utf8'));
  fs.writeFileSync(target,JSON.stringify(data,(_,v)=>typeof v==='string'&&v.startsWith('/')?base+v.replace(chunks,versioned):v,2));
 }else if(/\.(js|mjs|css|html)$/.test(file)&&!file.startsWith('tesseract/')&&!file.startsWith('vendor/')){
  let s=fs.readFileSync(target,'utf8').replace(asset,'$1'+base+'/');
  if(file.startsWith('_next/static/chunks/index-')&&s.includes('Unable to preload CSS')){
   const loader='Hc=function(e){return`/`+e}';
   if(!s.includes(loader))throw Error('Review module preload paths');
   s=s.replace(loader,'Hc=function(e){return '+JSON.stringify(base+'/')+'+e}');
  }
  if(file==='index.html'||file.includes('page-B'))s=s.replace(/(["'`])\/manual\1/g,'$1https://github.com/omprakashds/BhuMitra-PDF-Studio#readme$1');
  if(file==='offline.js')s=s.replace('path!=="/"', 'path!=="'+base+'/"');
  s=s.replaceAll(chunks+'/',versioned+'/');
  // The optional Assistant has no standalone CSS in the public source.
  s=s.replaceAll('_next/static/css/Assistant.lOSpUejG.css','_next/static/css/index.CRS0HfBH.css');
  fs.writeFileSync(target,s);
 }
}
fs.renameSync(path.join(out,chunks),path.join(out,versioned));
const files=JSON.parse(fs.readFileSync(out+'/offline-files.json'));
for(const name of files){
 if(!name.startsWith(base+'/')||!fs.existsSync(out+name.slice(base.length)))throw Error(name);
}
const html=fs.readFileSync(out+'/index.html','utf8');
for(const [,url] of html.matchAll(/(?:src|href)="(\/[^"]+)"/g)){
 if(!url.startsWith(base+'/')||!fs.existsSync(out+url.slice(base.length)))throw Error(url);
}
console.log('Built Studio for',base,'with',files.length,'offline entries');
