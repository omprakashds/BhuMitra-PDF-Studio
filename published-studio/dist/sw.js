// Only explicitly prepared, same-origin application files are available offline.
const offlineName="naapi-field-19";
const shell=new URL(self.registration.scope);
self.addEventListener("activate",e=>e.waitUntil(self.clients.claim()));
self.addEventListener("fetch",event=>{
 const req=event.request,url=new URL(req.url);
 if(req.method!=="GET"||url.origin!==self.location.origin||!url.pathname.startsWith(shell.pathname)||url.pathname.startsWith("/api/")||url.pathname.startsWith(shell.pathname+"api/"))return;
 // Release/share query parameters may decorate a navigation to the app root.
 // Never drop query parameters from asset or API cache keys.
 const appNavigation=req.mode==="navigate"&&(url.pathname===shell.pathname||url.pathname===shell.pathname+"index.html");
 if(url.search&&!appNavigation)return;
 event.respondWith(fetch(req).catch(async()=>{
  const hit=await caches.match(req,{cacheName:offlineName});
  if(hit)return hit;
  return (appNavigation&&await caches.match(shell.href,{cacheName:offlineName}))||Response.error()
 }))
});
