export async function prepareOffline(signal,status){
 if(!navigator.serviceWorker||!window.caches)throw Error("Offline storage is unavailable in this browser.");
 await navigator.serviceWorker.register("/sw.js");
 const cache=await caches.open("naapi-field-19");
 const response=await fetch("/offline-files.json",{signal});
 if(!response.ok)throw Error("Cannot load offline file list.");
 const files=await response.json();let done=0;
 async function save(){
  while(files.length){
   const path=files.pop();if(!path.startsWith("/")||path.startsWith("//"))throw Error("Invalid cache path");
   const res=await fetch(path,{signal,redirect:"error"});
   if(!res.ok||path!=="/"&&res.headers.get("content-type")?.includes("text/html"))throw Error("Cannot save "+path);
   await cache.put(path,res);status("Saving app for offline use · "+(++done))
  }
 }
 const results=await Promise.allSettled([save(),save(),save(),save()]);
 const failed=results.find(r=>r.status==="rejected");
 if(failed)throw failed.reason;
}
