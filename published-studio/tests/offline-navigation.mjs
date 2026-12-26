import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const source=readFileSync(new URL('../dist/sw.js',import.meta.url),'utf8');
for(const scope of ['https://test.example/','https://test.example/BhuMitra-PDF-Studio/']){
  const handlers={};
  let network=false,cacheReads=[];
  const cachedShell=new Response('shell');
  const cachedAsset=new Response('asset');
  vm.runInNewContext(source,{
    URL,Response,
    self:{registration:{scope},location:{origin:new URL(scope).origin},addEventListener:(type,fn)=>handlers[type]=fn},
    fetch:async()=>{if(network)return new Response('online');throw Error('offline')},
    caches:{match:async key=>{const url=typeof key==='string'?key:key.url;cacheReads.push(url);return url===scope?cachedShell:url===scope+'writer.js'?cachedAsset:undefined}}
  });
  async function request(path,mode='navigate',method='GET'){
    cacheReads=[];
    let response;
    handlers.fetch({request:{url:new URL(path,scope).href,mode,method},respondWith:p=>response=p});
    return response?await response:undefined;
  }
  network=true;
  assert.equal(await (await request('?release=63')).text(),'online');
  assert.equal(cacheReads.length,0);
  network=false;
  assert.equal(await request(''),cachedShell);
  assert.equal(await request('?release=63'),cachedShell);
  assert.equal(await request('index.html?release=63'),cachedShell);
  assert.equal(await request('writer.js','cors'),cachedAsset);
  assert.equal(await request('writer.js?v=63','cors'),undefined);
  assert.equal(cacheReads.length,0);
  assert.equal(await request('api/hello'),undefined);
  assert.equal(await request('/api/hello'),undefined);
  assert.equal(await request('?release=63','navigate','POST'),undefined);
  assert.equal(await request('https://else.example/'),undefined);
  assert.equal((await request('missing.js','cors')).type,'error');
  assert.deepEqual(cacheReads,[scope+'missing.js']);
  assert.equal(await request('unknown?release=63'),undefined);
}
console.log('Offline app shell queries, exact asset cache keys, and exclusions passed at root and Pages paths.');
