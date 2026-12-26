export function layout(entries,limit=3900){
 const refs=entries.map(x=>x.mapReference),epsg=refs[0]?.epsg;
 if(!epsg||refs.length<2||refs.some(r=>r?.epsg!==epsg||!r.bounds?.every(Number.isFinite)))throw Error("Select sheets with the same coordinate system.");
 const bounds=[0,1,2,3].map(i=>(i<2?Math.min:Math.max)(...refs.map(r=>r.bounds[i])));
 const [west,south,east,north]=bounds,span=Math.max(east-west,north-south);
 const res=Math.max(span/limit,Math.min(...refs.map(r=>(r.bounds[2]-r.bounds[0])/r.width)));
 if(!(res>0))throw Error("Invalid bounds");
 const width=Math.round((east-west)/res),height=Math.round((north-south)/res);
 const boxes=refs.map(({bounds:[l,b,r,t]})=>[(l-west)/res,(north-t)/res,(r-l)/res,(t-b)/res]);
 if(boxes.some(b=>Math.min(b[2],b[3])<100))throw Error("Sheets are too far apart. Choose neighbouring sheets.");
 return {mapReference:{bounds,width,height,epsg},boxes};
}
export function atlasFactory(I,L,transact){
 const h=(type,props,...children)=>L.jsx(type,{...props,children:!children.length?undefined:children.length===1?children[0]:children});
 const name=s=>[s.mauza,s.survey,s.sheet_no,s.quality==="hd"?"HD":"",s.path?"ready":"saved"].filter(Boolean).join(" · ");
 const stored=id=>transact("readonly",(_,files)=>files.get(id));
 const read=async s=>s.path?(await fetch(s.path)).blob():(await stored(s.id))?.file;
 return function Atlas({sheets,open,remove,run,locked,onOpen}){
  const [a,A]=I.useState(""),[b,B]=I.useState(""),[alpha,change]=I.useState(50),[pair,setPair]=I.useState(null);
  const [stars,star]=I.useState(()=>{try{return JSON.parse(localStorage.getItem("sheet-stars")||"[]")}catch{return []}});
  const [q,query]=I.useState(""),[hits,found]=I.useState([]),[info,say]=I.useState("");
  const canvas=I.useRef(),one=sheets.find(x=>x.id===a),two=sheets.find(x=>x.id===b),local=sheets.filter(s=>!s.path);
  const eligible=sheets.filter(s=>s.mapReference);
  function choose(value,set,list,label){return h("select",{"aria-label":label,value,onChange:e=>{set(e.target.value);setPair(null);say("")}},h("option",{value:""},label),...list.map(s=>h("option",{value:s.id},name(s))))}
  function button(text,action,disabled=false){return h("button",{type:"button",disabled:locked||disabled,onClick:action},text)}
  I.useEffect(()=>{
   if(!pair||!canvas.current)return;
   const c=canvas.current,g=c.getContext("2d");c.width=pair.ref.width;c.height=pair.ref.height;
   g.fillStyle="white";g.fillRect(0,0,c.width,c.height);
   pair.layers.forEach((img,i)=>{g.globalAlpha=i?alpha/100:1;g.drawImage(img,...pair.boxes[i])});
  },[pair,alpha]);
  I.useEffect(()=>()=>pair?.layers.forEach(img=>img.close()),[pair]);
  const sameSurvey=(a,b)=>{
    const ids=s=>s.biharIds||s.selection;
    if(ids(a)&&ids(b))return ids(a).slice(0,6).join(",")===ids(b).slice(0,6).join(",");
    return a.mauza===b.mauza&&a.survey===b.survey&&a.anchal===b.anchal&&a.district===b.district&&a.thana_no===b.thana_no;
  };
  const group=new Map();
  if(one?.mapReference)for(const s of eligible){
   if(sameSurvey(one,s)&&(!group.has(s.sheet_no)||s.quality==="hd"))group.set(s.sheet_no,s)
  }
  const village=[...group.values()].sort((a,b)=>a.sheet_no.localeCompare(b.sheet_no));
  async function combine(join,items=[one,two]){
   if(join&&items.some((s,i)=>!sameSurvey(one,s)||items.slice(0,i).some(t=>t.sheet_no===s.sheet_no)))throw Error("Join different sheets of one village and survey.");
   const {mapReference:ref,boxes}=layout(items,join?3900:1600);
   const [x,y]=boxes;
   if(!join&&[0,1].some(i=>Math.max(x[i],y[i])>=Math.min(x[i]+x[i+2],y[i]+y[i+2])))throw Error("No overlap for comparison.");
   if(!join){
    const layers=[];try{for(const s of items)layers.push(await createImageBitmap(await read(s)))}catch(err){layers.forEach(l=>l.close());throw err}
    change(50);setPair({layers,ref,boxes});return
   }
   const c=document.createElement("canvas");c.width=ref.width;c.height=ref.height;
   const g=c.getContext("2d");g.fillStyle="white";g.fillRect(0,0,c.width,c.height);g.globalCompositeOperation="multiply";
   for(const [i,s] of items.entries()){
    const im=await createImageBitmap(await read(s));try{g.drawImage(im,...boxes[i])}finally{im.close()}
   }
   const blob=await new Promise(resolve=>c.toBlob(resolve));c.width=c.height=1;
   if(!blob)throw Error("Could not render joined sheet.");
   const numbers=items.map(s=>s.sheet_no);const file=new File([blob],one.mauza+" joined "+numbers.join("-")+".png",{type:"image/png"});
   await onOpen(file,{district:one.district,anchal:one.anchal,mauza:one.mauza,survey:one.survey,sheet_no:numbers.join(" + "),source:"bhu-bihar-wms",mapReference:ref},file.name)
  }
  return h("details",{className:"field-tools"},h("summary",{},"Saved sheets · Join · Compare"),
   h("div",{},h("small",{},local.length+" saved on this device · "+(local.reduce((n,s)=>n+(s.bytes||0),0)/1048576).toFixed(1)+" MB measured (older files excluded)"),
    ...sheets.filter(s=>stars.includes(s.id)).map(s=>button("★ "+name(s),()=>open(s))),
    choose(a,A,sheets,"Choose sheet A"),
    one&&h("div",{className:"pair"},button("Open",()=>open(one)),button(stars.includes(a)?"★ Remove star":"☆ Favourite",()=>{const v=stars.includes(a)?stars.filter(x=>x!==a):[...stars,a];localStorage.setItem("sheet-stars",JSON.stringify(v));star(v)}),
     !one.path&&button("Delete copy",()=>{if(confirm("Delete only this saved sheet and its search index? "+name(one)))run(async()=>{await remove(a);A("");setPair(null);found([])})})),
    village.length>1&&button("Join all "+village.length+" available sheets",()=>run(()=>combine(true,village))),
    choose(b,B,eligible.filter(s=>s.id!==a),"Choose GPS sheet B"),
    h("div",{className:"pair"},...["Join sheets","Compare"].map((t,i)=>button(t,()=>run(()=>combine(!i)),!one?.mapReference||!two||one===two))),
    h("small",{},"Uses map coordinates. Verify common landmarks before measuring. Save live sheets first."),
    pair&&h("div",{},h("canvas",{ref:canvas,style:{width:"100%",background:"white",filter:"grayscale(1) contrast(1.4)"}}),h("label",{},"B "+alpha+"%",h("input",{type:"range",min:0,max:100,value:alpha,onChange:e=>change(+e.target.value)}))),
    h("strong",{},"Search across saved sheets"),
    h("small",{},"Open a saved copy and run Read plot numbers once per sheet. Printed labels may be misread."),
    h("input",{placeholder:"Khesra · खेसरा",type:"search",value:q,onChange:e=>{query(e.target.value);found([]);say("")}}),
    button("Search indexed sheets",()=>run(async()=>{
      const key=q.trim().replace(/[०-९]/g,d=>d.charCodeAt(0)-2406);let count=0,results=[];
      for(const s of local){if(!s.labels?.length)continue;count++;const pt=s.labels.find(p=>p.text.replace(/[०-९]/g,d=>d.charCodeAt(0)-2406)===key);if(pt)results.push({s,pt})}
      say(results.length+" matches · "+count+" indexed");found(results)
    }),!q.trim()),h("small",{role:"status"},info),...hits.map(({s,pt})=>button(name(s),()=>open(s,pt)))
   ))
 }
}
