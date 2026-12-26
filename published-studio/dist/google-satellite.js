// Only accept the Google Maps share dialog's map URL. Never render pasted HTML.
export function sharedMapUrl(value) {
  const input=value.trim();
  if(input.length>16000)return null;
  const raw=input.startsWith("<") ? input.match(/^<iframe\b[^>]*?\ssrc\s*=\s*["']([^"']+)["']/i)?.[1] : input;
  try{
    const url=new URL(raw?.replace(/&amp;/g,"&"));
    if(url.origin!=="https://www.google.com" || url.username || url.password || url.pathname!=="/maps/embed")return null;
    const pb=url.searchParams.get("pb");
    if(!pb?.startsWith("!")||pb.length<12)return null;
    return "https://www.google.com/maps/embed?pb="+encodeURIComponent(pb);
  }catch{return null;}
}

export function googleSatelliteLink(point,width=1000) {
  if(!point || !Number.isFinite(point.lat)||!Number.isFinite(point.lon)||Math.abs(point.lat)>90||Math.abs(point.lon)>180)return null;
  const zoom=Math.max(1,Math.min(21,Math.round(Math.log2(156543.03392*Math.cos(point.lat*Math.PI/180)*600/width))));
  const params=new URLSearchParams({api:"1",map_action:"map",center:point.lat+","+point.lon,zoom,basemap:"satellite"});
  return "https://www.google.com/maps/@?"+params;
}

let personal=false;
export function usesPersonalKey(){return personal;}
export function createGooglePanel(React,jsx) {
  const el=jsx.jsx;
  return function GooglePanel({point,width,tr,keyActive,setKey,onLive,loadGoogle,hi}) {
    const [frame,setFrame]=React.useState("");
    const [error,setError]=React.useState("");
    const [pending,setPending]=React.useState(false);
    const input=React.useRef(null),code=React.useRef(null);
    const link=googleSatelliteLink(point,width);
    const button=(text,action,disabled=false)=>el("button",{type:"button",className:"ghost-button",onClick:action,disabled,children:text});
    async function connect(){
      const value=input.current.value.trim();
      if(!/^AIza[\w-]{35}$/.test(value))return setError(tr("Check the Google browser key format.","Google ब्राउज़र कुंजी जाँचें।"));
      setPending(true);setError("");
      try{
        await loadGoogle(value,hi?"hi":"en");
        personal=true;
        input.current.value="";
        setKey(value);
      }catch{
        setError(tr("Google Maps could not load. Check the network and key restrictions.","Google Maps लोड नहीं हुआ। नेटवर्क और कुंजी की जाँच करें।"));
      }finally{setPending(false);}
    }
    return jsx.jsxs("section",{className:"google-panel",children:[
      el("strong",{children:tr("Google satellite","Google उपग्रह")}),
      keyActive && button(tr("Open live Google map here","यहीं Google नक्शा खोलें"),()=>{
        const zoom=Number(new URL(link).searchParams.get("zoom"));
        void onLive(point.lat,point.lon,zoom,tr("Sheet center","शीट केंद्र"),false);
      },!link),
      link ? el("a",{href:link,rel:"noopener noreferrer",target:"_blank",children:tr("View this area in Google Maps ↗","Google Maps में यह क्षेत्र देखें ↗")})
        :el("small",{children:tr("Enter coordinates above or use your location.","ऊपर निर्देशांक डालें या अपना स्थान चुनें।")}),
      jsx.jsxs("details",{children:[
        el("summary",{children:tr("Show a shared Google map here","साझा Google नक्शा यहाँ देखें")}),
        el("small",{children:tr("On desktop Google Maps, choose Share → Embed a map → Copy HTML. The shared view is for comparison only.","कंप्यूटर पर Google Maps में Share → Embed a map → Copy HTML चुनें। यह केवल तुलना के लिए है।")}),
        el("textarea",{ref:code,rows:2,maxLength:16000,placeholder:tr("Paste Google’s embed code","Google का एम्बेड कोड डालें"),"aria-label":tr("Google Maps embed code","Google Maps एम्बेड कोड")}),
        button(tr("Show map","नक्शा दिखाएँ"),()=>{
          const url=sharedMapUrl(code.current.value);
          setFrame(url||"");setError(url?"":tr("Use the embed code from Google Maps, not a sharing link.","Google Maps का एम्बेड कोड डालें।"));if(url)code.current.value="";
        }),
        frame&&el("iframe",{title:"Google Maps",src:frame,referrerPolicy:"strict-origin-when-cross-origin",allowFullScreen:true}),
        frame&&button(tr("Remove view","नक्शा हटाएँ"),()=>setFrame(""))
      ]}),
      !keyActive && jsx.jsxs("details",{children:[
        el("summary",{children:tr("Enable live Google Maps","लाइव Google Maps चालू करें")}),
        el("small",{children:tr("Use a Maps JavaScript API browser key restricted to this site. Google billing may apply. Reload to clear it.","इस साइट तक सीमित Maps JavaScript API कुंजी डालें। Google शुल्क लग सकता है। हटाने के लिए पेज रीफ़्रेश करें।")}),
        el("code",{children:location.origin+"/*"}),
        el("a",{href:"https://developers.google.com/maps/documentation/javascript/get-api-key",target:"_blank",rel:"noopener noreferrer",children:tr("Google key setup ↗","Google कुंजी सेटअप ↗")}),
        el("input",{ref:input,type:"password",autoComplete:"off",maxLength:80,placeholder:"AIza…","aria-label":tr("Google Maps browser key","Google Maps ब्राउज़र कुंजी"),onKeyDown:e=>{if(e.key==="Enter"){e.preventDefault();if(!pending)void connect()}}}),
        button(pending?tr("Loading Google Maps…","लोड हो रहा है…"):tr("Connect for this tab","इस टैब में जोड़ें"),connect,pending)
      ]}),
      keyActive && personal && el("small",{children:tr("Personal key in use. Reload to clear it.","निजी कुंजी उपयोग में है। हटाने के लिए पेज रीफ़्रेश करें।")}),
      error&&el("small",{role:"alert",children:error})
    ]});
  };
}
