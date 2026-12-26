// Only explicitly prepared, same-origin application files are available offline.
const offlineName="naapi-field-19";
self.addEventListener("install",()=>self.skipWaiting());
self.addEventListener("activate",e=>e.waitUntil(self.clients.claim()));
self.addEventListener("fetch",event=>{
 const req=event.request,url=new URL(req.url);
 const root=new URL(self.registration.scope);
 const home=req.mode==="navigate"&&url.pathname===root.pathname;
 if(req.method!=="GET"||url.origin!==self.location.origin||(url.search&&!home)||url.pathname.startsWith("/api/"))return;
 event.respondWith(fetch(req).catch(async()=>{
  const hit=await caches.match(home?root.href:req,{cacheName:offlineName});
  return hit||Response.error()
 }))
});
