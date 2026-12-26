import {indexBitmap} from "./parcel-detail.js";
import {prepareOffline} from "./offline.js";
import {fetchBiharSheet} from "./bihar-sheet.js";
import { createSheetCatalog, normalize, saveSheet } from "./sheet-catalog.js";
import { renderGeoJsonMap } from "./geojson-map.js";

export function createMapLibrary(React, jsx) {
  const SheetCatalog = createSheetCatalog(React, jsx);
  const levels = [
    ["District", "जिला"], ["Subdivision", "अनुमंडल"], ["Circle", "अंचल"],
    ["Mauza", "मौजा"], ["Survey type", "सर्वे प्रकार"],
    ["Map instance", "नक्शा संस्करण"], ["Sheet number", "शीट नंबर"],
  ];

  const catalog = new Map();
  const cacheKey = "naapi-bihar-catalog-v2";
  try {
    const saved = JSON.parse(sessionStorage.getItem(cacheKey) || "[]");
    for (const [key, entries] of saved) catalog.set(key, entries);
  } catch {}

  let directory;
  function getDirectory() {
    if(!directory)directory=Promise.all(["bihar-districts","bihar-subdivisions","bihar-0","bihar-1","bihar-2","bihar-3"].map(async name=>{
      const response=await fetch("/map-sheets/"+name+".json");
      if(!response.ok)throw Error("Directory unavailable");
      return response.json();
    })).then(([districts,subdivisions,...groups])=>{
      const index=Object.assign({},...groups);
      const all={"":districts,...subdivisions,...index};
      const choices=[];
      for(const [key,entries] of Object.entries(all)){
        catalog.set(key,entries);
        const ids=key.split(",");
        if(ids.length!==3)continue;
        const parents=ids.map((id,i)=>all[ids.slice(0,i).join(",")]?.find(item=>item.id===id));
        if(parents.some(entry=>!entry))continue;
        const names=parents.map(item=>item.name.replace(/^\d+\s+/,""));
        for(const entry of entries){
          const title=entry.name.replace(/^\d+\s+/,"");
          const area=names.join(" · ");
          choices.push({key:key+","+entry.id,title,area,search:normalize(title+" "+area),folded:normalize(title),path:[...parents,entry]});
        }
      }
      choices.sort((a,b)=>a.folded<b.folded?-1:a.folded>b.folded?1:0);
      return {all,choices};
    }).catch(error=>{directory=null;throw error});
    return directory;
  }

  async function mapChoices(selections, signal) {
    const key = selections.join(",");
    if(selections.length>=2)await getDirectory().catch(()=>null);
    if(signal.aborted)throw new DOMException("Aborted","AbortError");
    if (catalog.has(key)) return catalog.get(key);
    const localPath = selections.length === 0 ? "/map-sheets/bihar-districts.json"
      : selections.length === 1 ? "/map-sheets/bihar-subdivisions.json" : null;
    if (localPath) {
      try {
        const response = await fetch(localPath, { signal });
        if (response.ok) {
          const list = await response.json();
          const entries = selections.length === 0 ? list : list[selections[0]];
          if (Array.isArray(entries) && entries.length > 0) { catalog.set(key, entries); return entries; }
        }
      } catch (error) {
        if (signal.aborted) throw error;
      }
    }
    const data = await (await load("options", selections, signal)).json();
    const entries = Array.isArray(data) ? data : data?.entries;
    if (!Array.isArray(entries)) throw new Error("Bhu Naksha returned an invalid catalog.");
    if (entries.length) catalog.set(key, entries);
    for (const [branch, choices] of Object.entries(data?.branches || {})) {
      if (Array.isArray(choices)) catalog.set(branch, choices);
    }
    try {
      sessionStorage.setItem(cacheKey, JSON.stringify([...catalog].slice(-75)));
    } catch {}
    return entries;
  }

  async function load(resource, selections, signal) {
    const query = new URLSearchParams({ selections: selections.join(",") });
    const response = await fetch("/api/bhu/" + resource + "?" + query, { signal });
    if (!response.ok) {
      const data = await response.json().catch(() => ({}));
      throw new Error(data.error || "The official map service is unavailable.");
    }
    return response;
  }

  return function MapLibrary({ translate, onOpen }) {
    const hindi = translate("Map library") !== "Map library";
    const label = (english, translated) => hindi ? translated : english;
    const [selections, setSelections] = React.useState([]);
    const [options, setOptions] = React.useState([]);
    const [loading, setLoading] = React.useState(true);
    const [opening, setOpening] = React.useState(false);
    const [error, setError] = React.useState("");
    const [retry, setRetry] = React.useState(0);
    const panel = React.useRef(null);
    const pending = React.useRef(null);
    const [hd,setHD]=React.useState(true);
    const [sheetStatus,setSheetStatus]=React.useState("");
    const [keep, setKeep] = React.useState(false);
    React.useEffect(() => () => pending.current?.abort(), []);
    const [index,setIndex]=React.useState(null);

    React.useEffect(()=>{getDirectory().then(setIndex).catch(()=>{});},[]);
    function jump(item) {
      setError("");
      setMauzaQuery("");
      setSheetStatus("");
      setLoading(true);
      setOptions(item.path.map((_,i)=>index.all[item.path.slice(0,i).map(e=>e.id).join(",")]));
      setSelections(item.path);
      panel.current.open=true;
      requestAnimationFrame(()=>panel.current?.scrollIntoView({block:"nearest"}));
    }
    const [ready,setReady] = React.useState([]);
    React.useEffect(()=>{
      let active=true;
      fetch("/map-sheets/catalog.json").then(r=>r.json()).then(items=>{if(active)setReady(items)}).catch(()=>{});
      return ()=>{active=false};
    },[]);
    const [mauzaQuery, setMauzaQuery] = React.useState("");

    React.useEffect(() => {
      if (selections.length === levels.length) return;
      const controller = new AbortController();
      const level = selections.length;
      setLoading(true);
      setError("");
      mapChoices(selections.map(item => item.id), controller.signal)
        .then(entries => {
          if (controller.signal.aborted) return;
          setOptions(previous => [...previous.slice(0, level), entries]);
          if (entries.length === 1 && level >= 1 && !(level===3 && mauzaQuery.trim())) {
            setSelections(previous => previous === selections ? [...previous, entries[0]] : previous);
          }
        })
        .catch(error => { if (!controller.signal.aborted) setError(error.message); })
        .finally(() => { if (!controller.signal.aborted) setLoading(false); });
      return () => controller.abort();
    }, [selections, retry]);

    function choose(level, id) {
      setSheetStatus("");
      const selected = options[level]?.find(item => item.id === id);
      setOptions(previous => previous.slice(0, level + 1));
      setSelections(previous => [...previous.slice(0, level), ...(selected ? [selected] : [])]);
      setError("");
      setLoading(level < levels.length - 1 || !selected);
    }

    function nextSheet(event, item) {
      const path=[...selections.slice(0,6),item];
      setSelections(path);
      setError("");
      return openSheet(event,false,path);
    }
    async function offlinePack(all){
      if(opening)return;
      const ctl=new AbortController();pending.current=ctl;setOpening(true);
      try{
        await prepareOffline(ctl.signal,setSheetStatus);
        if(!all){setSheetStatus("Offline app saved. Reopen this site at / to use device sheets.");return}
        const base=selections.slice(0,6),missing=[];let saved=0,standard=0;
        const name=i=>base[i].name.replace(/^\d+\s+/,"");
        for(const item of options[6]){
          if(ctl.signal.aborted)throw Error("Cancelled");
          const ids=[...base,item].map(s=>s.id),id="bihar-"+ids.join("-")+(hd?"-hd":"");
          setSheetStatus("Saving sheet "+item.id+" · "+saved+" saved");
          try{
            const {blob,ref,high}=await fetchBiharSheet(ids,hd,ctl.signal);
            const filename=name(3)+" - "+ids[4]+" "+ids[5]+" - "+item.id+(high?" HD":"")+".png";
            await saveSheet({id:high?id:id.replace(/-hd$/,""),district:name(0),anchal:name(2),mauza:name(3),state:"Bihar",survey:ids[4],sheet_no:item.id,filename,biharIds:ids,mapReference:ref,quality:high?"hd":"standard",scale:""},new File([blob],filename,{type:"image/png"}));
            saved++;if(!high)standard++
          }catch(err){if(ctl.signal.aborted)throw err;missing.push(item.id)}
        }
        setSheetStatus(saved+" of "+options[6].length+" saved · "+standard+" standard"+(missing.length?" · Failed: "+missing.join(", "):""));
      }catch(err){setSheetStatus(ctl.signal.aborted?"Cancelled. Completed copies remain saved.":err.message)}
      finally{pending.current=null;setOpening(false)}
    }
    async function openSheet(event, example = false, path=selections) {
      event?.preventDefault();
      if(opening || (!example && path.length!==levels.length))return false;
      const controller=new AbortController();
      pending.current=controller;
      setOpening(true);
      setError("");

      setSheetStatus(hd?label("Requesting a detailed sheet…","विस्तृत शीट आ रही है…"):label("Opening sheet…","शीट खुल रही है…"));
      try {
        const ids=example ? example.selection : path.map(item=>item.id);
        const {blob,ref,high,cached,date}=await fetchBiharSheet(ids,hd,controller.signal,
          ()=>setSheetStatus(label("HD unavailable. Trying standard…","HD उपलब्ध नहीं। सामान्य शीट खुल रही है…"))).catch(async err=>{
          if(!example?.path||controller.signal.aborted)throw err;
          const r=await fetch(example.path,{signal:controller.signal});if(!r.ok)throw err;
          return {blob:await r.blob(),ref:example.mapReference,high:false}
        });
        if(controller.signal.aborted)return false;
        pending.current=null;
        const title=item=>item.name.replace(/^\d+\s+/,"");
        const metadata=example ? {...example} : {
          district:title(path[0]),anchal:title(path[2]),mauza:title(path[3]),
          survey:ids[4],sheet_no:ids[6],scale:""
        };
        const name=example?example.filename:[metadata.mauza,ids[4],ids[5],"Sheet "+ids[6]].join(" - ")+".png";
        const file=new File([blob],high?name.replace(/\.png$/i," - HD.png"):name,{type:"image/png"});
        Object.assign(metadata,{biharIds:ids,mapReference:ref,filename:file.name,source:"bhu-bihar-wms",quality:high?"hd":"standard"});
        metadata.labels=await indexBitmap(blob,ref).catch(()=>[]);
        if(controller.signal.aborted)return false;
        const info=[hd&&!high?label("HD unavailable · Standard","HD अनुपलब्ध · सामान्य"):high?"HD":label("Standard","सामान्य"),
          ref.width+" × "+ref.height+" px",cached&&date?label("Cached ","सेव ")+new Date(date).toLocaleDateString("en-IN"):""].filter(Boolean);
        if(keep){
          try{
            metadata.deviceId="bihar-"+ids.join("-")+(high?"-hd":"");
            const {path:assetPath,selection,...local}=metadata;
            await saveSheet({...local,id:"bihar-"+ids.join("-")+(high?"-hd":""),
              state:"Bihar",thana_no:metadata.thana_no || metadata.mauza.match(/\(([0-9/]+)\)/)?.[1] || ""},file);
            info.push(label("Saved on device","डिवाइस पर सेव"));
          }catch{info.push(label("Device save failed","सेव नहीं हुआ"))}
        }
        await onOpen(file,metadata,file.name);
        setSheetStatus(info.join(" · "));
        return true;
      } catch (error) {
        setSheetStatus(controller.signal.aborted?"":error.message);
        return false;
      } finally {
        pending.current=null;
        setOpening(false);
      }
    }

    async function importGeoJson(event) {
      const input = event.currentTarget;
      const geojson = input.files?.[0];
      input.value = "";
      if (!geojson || opening) return;
      setOpening(true);
      setError("");
      try {
        const file = await renderGeoJsonMap(geojson);
        await onOpen(file, {
          district: "GeoJSON", anchal: "", mauza: geojson.name,
          survey: "other", sheet_no: "", scale: "", source: "geojson",
        }, file.name);
      } catch (error) {
        setError(error.message);
      } finally {
        setOpening(false);
      }
    }

    return jsx.jsxs("div", {
      className: "embedded-map-library",
      children: [
        jsx.jsxs("details",{className:"bm-quality",children:[
          jsx.jsx("summary",{children:label("Sheet quality","शीट गुणवत्ता")+" · "+(hd?"HD":"Standard")}),
          jsx.jsxs("div",{className:"sheet-quality",children:[
          jsx.jsx("strong",{children:label("Bihar sheet detail","बिहार शीट की गुणवत्ता")}),
          jsx.jsx("div",{role:"group","aria-label":label("Sheet resolution","शीट रिज़ॉल्यूशन"),children:
            [label("Standard","सामान्य"),label("HD · 3200 px","HD · 3200 px")].map((title,i)=>jsx.jsx("button",{
              type:"button",disabled:opening,"aria-pressed":hd===Boolean(i),onClick:()=>{setHD(Boolean(i));setSheetStatus("")},children:title
            },i))}),
          hd && jsx.jsx("small",{children:label("Up to 3200 px from Bihar. Falls back to standard if needed.","बिहार से 3200 px तक। उपलब्ध न होने पर सामान्य शीट खुलेगी।")}),
          jsx.jsxs("label",{className:"keep-sheet",children:[
            jsx.jsx("input",{type:"checkbox",checked:keep,disabled:opening,onChange:e=>setKeep(e.target.checked)}),
            label("Save a copy on this device","इस डिवाइस पर सेव करें")
          ]}),
          ]})]}),
          sheetStatus && jsx.jsx("small",{role:"status",children:sheetStatus}),
          opening && pending.current && jsx.jsx("button",{type:"button",onClick:()=>pending.current?.abort(),children:label("Cancel request","रोकें")}),
        jsx.jsxs("details",{className:"field-tools",children:[
          jsx.jsx("summary",{children:label("Offline access","ऑफ़लाइन सुविधा")}),
          jsx.jsx("div",{children:label("Saves this app on this device. Use only on a trusted device. Live services need internet.","केवल निजी डिवाइस पर सेव करें। लाइव सेवा हेतु इंटरनेट चाहिए।")}),
          jsx.jsx("button",{type:"button",disabled:opening,onClick:()=>offlinePack(false),children:"Save app for offline use"}),
          jsx.jsx("button",{type:"button",disabled:opening,onClick:async()=>{await caches.delete("naapi-field-19");setSheetStatus("Offline app removed. Saved sheets kept.")},children:"Remove offline app files"})
        ]}),
        jsx.jsx(SheetCatalog, { openOfficial:item=>openSheet(null,item), translate, onOpen, onBusy: setOpening, locked:opening, villages:index?.choices, jump, findLive: value => {
          setMauzaQuery(value);
          if (selections.length > 3) choose(3, "");
          panel.current.open = true;
          requestAnimationFrame(() => panel.current?.scrollIntoView({block:"nearest"}));
        }}),
        jsx.jsxs("details", {ref:panel,
          children: [
            jsx.jsx("summary", { children: label("Browse live Bhu Naksha Bihar", "भू नक्शा बिहार लाइव खोजें") }),
            jsx.jsx("form", {
      className: "live-map-library",
      onSubmit: event => openSheet(event),
      children: [
        jsx.jsx("small", {children: label("Choose a district, subdivision and circle to search mauzas. Live sheets depend on Bihar’s server.", "मौजा खोजने के लिए जिला, अनुमंडल और अंचल चुनें। शीट बिहार सर्वर से आती है।")}),
        ...levels.map(([english, translated], level) => {
          const entries = options[level] || [];
          if (level > selections.length) return null;
          const query = normalize(mauzaQuery);
          const visible = level === 3 && query ? entries.filter(item => query.split(/\s+/).every(word => normalize(item.name+" "+item.id).includes(word)) || item.id === selections[level]?.id) : entries;
          return jsx.jsxs(React.Fragment, {
            children: [
              level === 3 && (entries.length > 8 || mauzaQuery.length > 0) && jsx.jsx("input", {
                type: "search", className: "mauza-search",
                "aria-label": label("Filter mauzas", "मौजा खोजें"),
                placeholder: label("Mauza name or thana no.", "मौजा का नाम या थाना नंबर"),
                disabled: opening, value: mauzaQuery,
                onChange: event => { setMauzaQuery(event.currentTarget.value); if(selections.length>3) choose(3,""); },
              }),
              level === 3 && query && !loading && !visible.length && jsx.jsx("small",{children:label("No match in this circle. Clear the filter or change circle.","इस अंचल में नहीं मिला। खोज हटाएँ या अंचल बदलें।")}),
              jsx.jsxs("label", {
                children: [
                  label(english, translated),
                  jsx.jsx("select", {
                    value: selections[level]?.id || "",
                    "aria-busy": loading && level === selections.length,
                    disabled: opening || !entries.length || level > selections.length,
                    onChange: event => choose(level, event.currentTarget.value),
                    children: [
                      jsx.jsx("option", { value: "", children: loading && level === selections.length
                        ? label("Loading…", "लोड हो रहा है…") : label("Select", "चुनें") }),
                      ...visible.map(item => jsx.jsx("option", { value: item.id, children: item.name }, item.id)),
                    ],
                  }),
                ],
              }),
            ],
          }, english);
        }),
        selections.length>=6 && options[6]?.length>0 && jsx.jsx("button",{type:"button",disabled:opening,onClick:()=>offlinePack(true),children:label("Save app + this survey offline · ","ऑफ़लाइन सर्वे सेव करें · ")+options[6].length+label(" sheets"," शीट")}),
        options[6]?.length>1 && jsx.jsxs("div",{className:"sheet-switch live-switch",children:[
          jsx.jsx("small",{children:label("Open sheet directly","सीधे शीट खोलें")}),
          ...options[6].map(item=>jsx.jsx("button",{type:"button",disabled:opening,
            "aria-label":label("Open sheet ","शीट खोलें ")+item.id,"aria-pressed":selections[6]?.id===item.id,
            onClick:event=>nextSheet(event,item),children:item.id},item.id))
        ]}),
        sheetStatus && jsx.jsx("small",{role:"status",children:sheetStatus}),
        opening && pending.current && jsx.jsx("small",{role:"status",children:label("Waiting for Bihar’s map server. This may take a minute.","बिहार के नक्शा सर्वर से शीट आ रही है। एक मिनट लग सकता है।")}),
        opening && pending.current && jsx.jsx("button",{type:"button",onClick:()=>pending.current?.abort(),children:label("Cancel request","रोकें")}),
        jsx.jsx("button", {
          type: "submit", className: "primary-button",
          disabled: opening || selections.length !== levels.length,
          children: opening ? label("Opening sheet…", "शीट खुल रही है…") : label("Open map sheet", "नक्शा खोलें"),
        }),
        ...ready.filter(item => selections.length>0 && !options[6]?.length && item.selection && selections.every((entry,i)=>item.selection[i]===entry.id)
          && (!mauzaQuery.trim() || normalize(item.mauza+" "+item.thana_no+" "+item.name_hi).includes(normalize(mauzaQuery))))
          .map(item=>jsx.jsx("button",{
            type:"button",className:"ghost-button",disabled:opening,
            onClick:event=>openSheet(event,item),
            children:label("Available here · ","यहाँ उपलब्ध · ")+(hindi&&item.name_hi?item.name_hi:item.mauza)+" ("+item.thana_no+") · "+item.survey+" "+item.sheet_no
          },item.id)),
        jsx.jsxs("label", {
          className: "geojson-import",
          children: [
            label("Open GeoJSON file", "GeoJSON फ़ाइल खोलें"),
            jsx.jsx("input", {
              type: "file", accept: ".geojson,.json,application/geo+json,application/json",
              disabled: opening, onChange: importGeoJson,
            }),
          ],
        }),
        jsx.jsx("div", {
          role: "status",
          children: error || (loading ? label("Loading ", "लोड हो रहा है · ") + levels[selections.length]?.[hindi ? 1 : 0] + "…"
            : options.at(-1)?.length === 0 ? label("No maps at this selection.", "इस चयन में कोई नक्शा नहीं है।") : ""),
        }),
        (error || options.at(-1)?.length === 0) && !loading && selections.length < levels.length && jsx.jsx("button", {
          type: "button", onClick: () => setRetry(value => value + 1), children: label("Retry", "फिर कोशिश करें"),
        }),
        jsx.jsx("small", { children: label(
          "Verify the map scale before measuring. For Jharkhand, open a saved sheet using Upload a map.",
          "मापने से पहले नक्शे का स्केल जाँचें। झारखंड की शीट के लिए अपना नक्शा अपलोड करें।",
        ) }),
      ],
            }),
          ],
        }),
      ],
    });
  };
}
