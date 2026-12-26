import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {loadEdits} from '../dist/edit-recovery.js';
const files=JSON.parse(fs.readFileSync('dist/offline-files.json'));
assert.ok(files.includes('/edit-recovery.js'));
assert.ok(!files.some(p=>/^\/(map-sheets\/|vendor\/proj4|satellite-picker|google-satellite|sheet-catalog|sheet-coordinates|embedded-map-library|atlas\.js)/.test(p)));
const page=fs.readFileSync('dist/_next/static/chunks/page-B0C3LDIf.js','utf8');
assert.doesNotMatch(page,/navigator\.geolocation|createSatellitePicker|createMapLibrary|sheetControlPoints/);
assert.match(page,/verifiedScale/);
const root='https://example.org/BhuMitra-PDF-Studio/';
let fetcher;
vm.runInNewContext(fs.readFileSync('dist/sw.js','utf8'),{URL,self:{registration:{scope:root},location:new URL(root),addEventListener:(k,f)=>{if(k==='fetch')fetcher=f}},fetch:()=>Promise.reject(),caches:{match:q=>q}});
function lookup(path,mode='navigate'){
 let result;fetcher({request:{mode,method:'GET',url:root+path},respondWith:p=>result=p});return result;
}
assert.equal(await lookup('?edition=local'),root);
assert.equal(lookup('api/data?id=5'),undefined);
assert.equal(lookup('?data=1','cors'),undefined);
let raw=null;
const db={getItem:()=>raw,setItem:(k,x)=>raw=x};
const restore=async()=>({raw:'{"a":1}',time:1});
assert.deepEqual(await loadEdits('a',db,restore),{});
raw='damaged';
await assert.rejects(loadEdits('a',db,restore,()=>false),/cancelled/);
assert.equal(raw,'damaged');
assert.deepEqual(await loadEdits('a',db,restore,()=>true),{a:1});
assert.equal(raw,'{"a":1}');

// Open the map without fetching the editor or speculative OCR packs.
assert.doesNotMatch(page,/from\s*["']\/pdf-editor\.js["']|mauza-ocr-pack/);
assert.match(page,/import\("\/pdf-editor\.js"\)/);
