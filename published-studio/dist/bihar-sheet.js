// Each bitmap must travel with the dimensions supplied for that exact render.
export async function fetchBiharSheet(ids, hd, signal, onFallback=()=>{}) {
  const query=new URLSearchParams({selections:ids.join(",")});
  async function request(high) {
    if(high)query.set("quality","hd");
    else query.delete("quality");
    const response=await fetch("/api/bhu/sheet?"+query,{signal});
    if(!response.ok){
      const info=await response.json().catch(()=>({}));
      throw Error(info.error || "Sheet unavailable. Try again.");
    }
    const ref=JSON.parse(response.headers.get("X-Map-Reference")||"null");
    const blob=await response.blob();
    const data=new DataView(await blob.slice(0,24).arrayBuffer());
    if(!ref || data.byteLength<24 || data.getUint32(0)!==0x89504e47 ||
       ref.width!==data.getUint32(16) || ref.height!==data.getUint32(20) ||
       (high && Math.max(ref.width,ref.height)<2400))throw Error("Map resolution mismatch.");
    return {blob,ref,high,cached:response.headers.get("X-Sheet-Source")==="cached",date:response.headers.get("Last-Modified")};
  }
  if(hd){
    try{return await request(true)}
    catch(error){
      if(signal.aborted || error.name==="AbortError")throw error;
      onFallback();
    }
  }
  return request(false);
}

// Draw the existing pixels immediately. Only replace the visible rectangle
// when the official server confirms exactly the same projection and extent.
export async function detailCrop(sheet,rect,signal){
 const ref=sheet?.mapReference,ids=sheet?.biharIds;
 if(!ref||ids?.length!==7||signal?.aborted||navigator.onLine===false)return null;
 const {x,y,width:w,height:h}=rect;
 if(Math.max(w,h)>1750||Math.min(w,h)<8||x<0||y<0||x+w>ref.width||y+h>ref.height)return null;
 const query=new URLSearchParams({selections:ids.join(","),clip:[ref.width,ref.height,x,y,w,h].join(",")});
 try{
  const res=await fetch("/api/bhu/detail?"+query,{signal,cache:"default"});
  if(!res.ok)return null;
  const meta=JSON.parse(res.headers.get("X-Map-Reference")||"null");
  if(meta?.epsg!==ref.epsg||!meta.fullBounds?.every((n,i)=>n===ref.bounds[i]))return null;
  const image=await createImageBitmap(await res.blob());
  if(signal?.aborted||image.width!==meta.width||image.height!==meta.height){image.close();return null}
  return image;
 }catch{return null}
}
