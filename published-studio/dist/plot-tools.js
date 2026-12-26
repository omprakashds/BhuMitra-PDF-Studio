// History snapshots predate lock changes. Reject entire destructive transactions,
// including merges, and retain today's lock flags through harmless history moves.
export function guarded(prev,next){
  if(!next||prev===next||prev.doc===next.doc)return next;
  const before=new Map(prev.doc.plots.map(p=>[p.id,p]));
  const after=new Map(next.doc.plots.map(p=>[p.id,p]));
  for(const p of before.values()){
    if(!p.locked)continue;
    const q=after.get(p.id);
    if(!q||next.doc.openPlotId===p.id||Object.keys({...p,...q}).some(k=>k!=="locked"&&q[k]!==p[k]))return prev;
  }
  return {...next,doc:{...next.doc,plots:next.doc.plots.map(p=>{
    const old=before.get(p.id);
    return old&&!!old.locked!==!!p.locked?{...p,locked:!!old.locked}:p
  })}};
}
export function matchLabel(label,number){
  return label.split(/[^0-9a-z/]+/).includes(number)
}
export function dictate(set,status){
 const Speech=window.SpeechRecognition||window.webkitSpeechRecognition;
 if(!Speech)return status("Speech unavailable. Type the number.");
 const mic=new Speech();mic.lang="hi-IN";
 mic.onresult=e=>{
   const digits=e.results[0][0].transcript.replace(/शून्य|जीरो|एक|दो|तीन|चार|पाँच|पांच|छह|छः|सात|आठ|नौ|बटा|स्लैश/g,k=>({शून्य:0,जीरो:0,एक:1,दो:2,तीन:3,चार:4,पाँच:5,पांच:5,छह:6,"छः":6,सात:7,आठ:8,नौ:9,बटा:"/",स्लैश:"/"})[k]).replace(/[^0-9०-९/]/g,"");
   if(digits)set(digits);status(digits?"Check the number before searching.":"Please type the number.")
 };
 mic.onerror=()=>status("Voice unavailable. Type the number.");
 try{mic.start();status("Listening · खेसरा नंबर बोलें")}catch{status("Voice unavailable.")}
}
