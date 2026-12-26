import {createGooglePanel} from "./google-satellite.js";
import {normalize} from "./sheet-catalog.js";

export function parseCenter(value) {
  const parts = normalize(value).split(/\s*,\s*|\s+/);
  if (parts.length !== 2 || !parts.every(x=>/^[+-]?\d+(?:\.\d+)?$/.test(x))) return null;
  const [lat,lon] = parts.map(Number);
  return Math.abs(lat)<85 && Math.abs(lon)<179.9 ? {lat,lon} : null;
}

export function satellitePoints({lat,lon}, span, size) {
  const dy = span / 2 / 111320;
  const dx = dy / Math.cos(lat * Math.PI/180);
  return [[0,0],[size,0],[size,size],[0,size]].map(([x,y])=>({
    pixel:{x,y}, lat:lat+(y?-dy:dy), lon:lon+(x?dx:-dx)
  }));
}

export function createSatellitePicker(React,jsx,fit,tiles,providers,position) {
  const el = jsx.jsx;
  const GooglePanel=createGooglePanel(React,jsx);
  return function SatellitePicker({hi,center,open,overlay,close,keyActive,setKey,onLive,loadGoogle}) {
    const tr = (en,hindi)=>hi?hindi:en;
    const [value,setValue] = React.useState(center || "");
    const [span,setSpan] = React.useState(1000);
    const [provider,setProvider] = React.useState("satellite");
    const [busy,setBusy] = React.useState(false);
    const [message,setMessage] = React.useState("");
    const [preview,setPreview] = React.useState(null);
    const serial = React.useRef(0);
    React.useEffect(()=>()=>{serial.current++},[]);
    function reset() { serial.current++; setPreview(null); setMessage(""); setBusy(false); }
    function locate() {
      reset();
      const id=serial.current;
      const fail=()=>{if(id===serial.current){setBusy(false);setMessage(tr("Location unavailable. Enter latitude and longitude.","स्थान नहीं मिला। अक्षांश और देशांतर डालें।"));}};
      if(!navigator.geolocation) return fail();
      setBusy(true);
      setMessage(tr("Finding location…","स्थान खोज रहे हैं…"));
      navigator.geolocation.getCurrentPosition(({coords})=>{
        if(id!==serial.current)return;
        setValue(coords.latitude.toFixed(7)+", "+coords.longitude.toFixed(7));
        setMessage(tr("Device accuracy ±","डिवाइस सटीकता ±")+Math.round(coords.accuracy)+" m");
        setBusy(false);
      },fail,{enableHighAccuracy:true,timeout:12000});
    }
    async function load(text=value) {
      reset();
      const point=parseCenter(text);
      if(!point)return setMessage(tr("Enter coordinates such as 26.050334, 87.483900.","निर्देशांक ऐसे लिखें 26.050334, 87.483900"));
      const id=serial.current;
      setBusy(true);
      const size=1024, controls=satellitePoints(point,span,size), transform=fit(controls);
      try {
        const result=await tiles(size,size,transform,provider,(n,total)=>{
          if(id===serial.current)setMessage(tr("Loading map ","नक्शा लोड हो रहा है ")+n+"/"+total);
        },()=>serial.current!==id);
        if(id!==serial.current)return;
        if(result.failed)throw Error();
        const {canvas}=result,ctx=canvas.getContext("2d");
        ctx.fillStyle="rgba(255,255,255,.9)";
        ctx.fillRect(0,size-27,410,27);
        ctx.font="16px sans-serif";
        ctx.fillStyle="#173930";
        ctx.fillText(providers[provider].attribution,8,size-8);
        setPreview({canvas,transform,controls});
        setMessage(tr("Click the preview to recenter. Check landmarks before measuring.","केंद्र बदलने के लिए नक्शे पर दबाएँ। मापने से पहले स्थल जाँचें।"));
      } catch {
        if(id===serial.current)setMessage(tr("Map incomplete. Retry or switch map source.","नक्शा अधूरा है। फिर प्रयास करें या स्रोत बदलें।"));
      } finally {if(id===serial.current)setBusy(false);}
    }
    async function useMap() {
      setBusy(true);
      try {
        const blob=await new Promise(resolve=>preview.canvas.toBlob(resolve,"image/png"));
        if(!blob)throw Error();
        const file=new File([blob],providers[provider].label+" "+value+".png",{type:"image/png"});
        file.geoPoints=preview.controls;
        await open(file,{district:providers[provider].label,anchal:value,mauza:providers[provider].attribution,survey:"GPS",sheet_no:"",source:"geojson",scale:""});
        close();
      } catch {setMessage(tr("Could not open the image.","चित्र नहीं खुला।"));}
      finally {setBusy(false);}
    }
    const button=(text,action,disabled=false,primary=false)=>el("button",{type:"button",disabled,className:primary?"primary-button":"ghost-button",onClick:action,children:text});
    return jsx.jsxs("div",{className:"sat-picker",children:[
      overlay && button(tr("Add satellite under this sheet","इस शीट के नीचे उपग्रह चित्र जोड़ें"),()=>{close();overlay("satellite")},busy,true),
      el("label",{children:tr("Latitude, longitude","अक्षांश, देशांतर"),htmlFor:"sat-center"}),
      el("input",{id:"sat-center",type:"text",value,placeholder:"26.050334, 87.483900",onChange:e=>{reset();setValue(e.target.value)}}),
      button(tr("Use my location","मेरा स्थान"),locate,busy),
      jsx.jsxs("div",{className:"sat-options",children:[
        el("select",{"aria-label":tr("Source","स्रोत"),value:provider,onChange:e=>{reset();setProvider(e.target.value)},children:Object.keys(providers).map(key=>el("option",{value:key,children:key==="satellite"?"Esri World Imagery":"OpenStreetMap"},key))}),
        el("select",{"aria-label":tr("Map width","नक्शे की चौड़ाई"),value:span,onChange:e=>{reset();setSpan(+e.target.value)},children:[250,500,1000,2000,4000].map(v=>el("option",{value:v,children:v+" m"},v))})
      ]}),
      busy ? button(tr("Cancel","रोकें"),reset) : button(tr("Preview map","नक्शा देखें"),()=>load(),false,true),
      preview && el("canvas",{width:1024,height:1024,ref:node=>{if(node)node.getContext("2d").drawImage(preview.canvas,0,0)},onClick:e=>{
        const rect=e.currentTarget.getBoundingClientRect();
        const p=position(preview.transform,{x:(e.clientX-rect.left)*1024/rect.width,y:(e.clientY-rect.top)*1024/rect.height});
        const next=p.lat.toFixed(7)+", "+p.lon.toFixed(7);
        setValue(next);void load(next);
      }}),
      el("small",{role:"status",children:message}),
      preview && button(tr("Open as measurement map","मापने के लिए खोलें"),useMap,busy,true),
      el("small",{children:providers[provider].attribution}),
      el(GooglePanel,{point:parseCenter(value),width:span,tr,hi,keyActive,setKey,onLive,loadGoogle})
    ]});
  };
}
