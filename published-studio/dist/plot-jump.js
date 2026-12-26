export function plotMatches(anchors,query){
  const clean=t=>String(t).trim().replace(/[०-९]/g,d=>String(d.charCodeAt(0)-2406)).toLowerCase();
  const prefix=clean(query);
  if(!/^\d*[a-z/0-9]*$/.test(prefix))return [];
  const hits=[];
  for(const point of anchors){
    const value=clean(point.text);
    if(!/^\d+[a-z]?(?:\/\d+[a-z]?)*$/.test(value)||!value.startsWith(prefix)||
      !Number.isFinite(point.x)||!Number.isFinite(point.y))continue;
    if(hits.length<6||value===prefix)hits.push({...point,value});
    if(value===prefix && hits.filter(h=>h.value===prefix).length>=6)break;
  }
  return hits.sort((a,b)=>Number(b.value===prefix)-Number(a.value===prefix)).slice(0,6);
}
export function plotJump(jsx,anchors,query,go,hi,busy){
  const matches=plotMatches(anchors,query);
  if(!matches.length)return null;
  return jsx.jsxs("div",{className:"plot-jump",children:[
    jsx.jsx("small",{children:hi?"नंबर पर जाएँ · नक्शे से मिलाएँ":"Jump to label · Verify on sheet"}),
    ...matches.map((point,i)=>jsx.jsx("button",{type:"button",disabled:busy,
      className:"ghost-button",onClick:()=>go(point),children:point.value},i))
  ]});
}
