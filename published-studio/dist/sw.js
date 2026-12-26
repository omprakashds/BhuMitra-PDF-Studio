// Only explicitly prepared, same-origin application files are available offline.
const offlineName="naapi-field-19";
self.addEventListener("activate",e=>e.waitUntil(self.clients.claim()));
self.addEventListener("fetch",event=>{
 const req=event.request,url=new URL(req.url);
 if(req.method!=="GET"||url.origin!==self.location.origin||url.search||url.pathname.startsWith("/api/"))return;
 event.respondWith(fetch(req).catch(async()=>{
  const hit=await caches.match(req,{cacheName:offlineName});
  return hit||Response.error()
 }))
});
