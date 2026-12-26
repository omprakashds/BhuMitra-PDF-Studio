import {atlasFactory} from "./atlas.js";
import {worldPoints} from "./sheet-coordinates.js";
const fields = ["district", "anchal", "mauza", "thana_no", "survey", "sheet_no", "scale"];


export function normalize(text) {
  return String(text).toLowerCase().replace(/[०-९]/g, d => d.charCodeAt(0) - 2406).trim();
}

function database() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("naapi-stored-sheets", 2);
    request.onblocked = () => reject(new Error("Close other BhuMitra tabs and refresh."));
    request.onupgradeneeded = event => {
      const db = request.result;
      const index = db.createObjectStore("metadata", {keyPath:"id"});
      if (!event.oldVersion) db.createObjectStore("sheets", {keyPath:"id"});
      else request.transaction.objectStore("sheets").openCursor().onsuccess = event => {
        const cursor = event.target.result;
        if (!cursor) return;
        const {file, ...entry} = cursor.value;
        index.put(entry);
        cursor.continue();
      };
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function transact(mode, operation) {
  const db = await database();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(["sheets","metadata"], mode);
      const request = operation(tx.objectStore("metadata"), tx.objectStore("sheets"));
      tx.oncomplete = () => resolve(request.result);
      tx.onabort = tx.onerror = () => reject(tx.error || request.error);
    });
  } finally {
    db.close();
  }
}

export async function saveSheet(entry, file) {
  entry={...entry,bytes:file.size};
  await transact("readwrite", (index, files) => {
    files.put({...entry, file});
    return index.put(entry);
  });
  window.dispatchEvent(new CustomEvent("sheet-saved", {detail:entry}));
}

export async function indexSheet(id,labels){
 if(!id||!labels.length)return;
 await transact("readwrite",(store,files)=>{
  const req=files.get(id);
  req.onsuccess=()=>{
   if(!req.result)return;
   const {file,...entry}=req.result;
   const updated={...entry,labels:labels.map(({x,y,w,h,text,exactInk,detailOCR,confidence,review,vertical})=>({x,y,w,h,text,exactInk,detailOCR,confidence,review,vertical}))};
   store.put(updated);files.put({...updated,file});
   window.dispatchEvent(new CustomEvent("sheet-saved",{detail:updated}))
  };
  return req;
 })
}
export function createSheetCatalog(React, jsx) {
  const Atlas=atlasFactory(React,jsx,transact);
  return function SheetCatalog({ openOfficial, translate, onOpen, onBusy, locked, villages, jump, findLive }) {
    const hindi = translate("Map library") !== "Map library";
    const label = (en, hi) => hindi ? hi : en;
    const [sheets, setSheets] = React.useState([]);
    const [query, setQuery] = React.useState("");
    const [limit, setLimit] = React.useState(12);
    const [current,setCurrent]=React.useState(null);
    const [adding, setAdding] = React.useState(false);
    const [busy, setBusy] = React.useState(false);
    const [message, setMessage] = React.useState("");

    React.useEffect(() => {
      let active = true;
      fetch("/map-sheets/catalog.json").then(response => {
        if (!response.ok) throw new Error("The shared catalog is unavailable.");
        return response.json();
      }).then(entries => {
        if (active) setSheets(previous => [...entries, ...previous.filter(sheet => !sheet.path)]);
      }).catch(error => {
        if (active) setMessage(error.message);
      });
      transact("readonly", store => store.getAll()).then(stored => {
        if (active) setSheets(previous => [...previous.filter(sheet => sheet.path), ...stored]);
      }).catch(() => {
        if (active) setMessage(label("Device storage is unavailable.", "डिवाइस स्टोरेज उपलब्ध नहीं है।"));
      });
      const saved = ({detail}) => setSheets(items => [detail, ...items.filter(item => item.id !== detail.id)]);
      window.addEventListener("sheet-saved", saved);
      return () => { active = false; window.removeEventListener("sheet-saved", saved); };
    }, []);

    async function run(action) {
      setBusy(true);
      onBusy(true);
      setMessage("");
      try {
        await action();
      } catch (error) {
        setMessage(error.message);
      } finally {
        setBusy(false);
        onBusy(false);
      }
    }

    function save(event) {
      event.preventDefault();
      event.stopPropagation();
      const data = new FormData(event.currentTarget);
      const file = data.get("sheet");
      void run(async () => {
        if (!file?.size || !/\.(pdf|png|jpe?g)$/i.test(file.name) || file.size > 40 * 1024 * 1024) {
          throw new Error(label("Choose a PDF, JPG, or PNG up to 40 MB.", "40 MB तक की PDF, JPG या PNG चुनें।"));
        }
        const scale = String(data.get("scale")).trim();
        if (scale && !/^1\s*:\s*[1-9]\d{0,6}$/.test(scale)) {
          throw new Error(label("Enter the printed scale as 1:3960, or leave it blank.", "स्केल 1:3960 जैसे लिखें या खाली छोड़ें।"));
        }
        const entry = {
          id: crypto.randomUUID(), filename: file.name, state: data.get("state"),
          ...Object.fromEntries(fields.map(field => [field, String(data.get(field) || "").trim()])),
          scale: scale.replace(/\s/g, ""),
        };
        const world=data.get("world");
        if(world?.size) {
          if(world.size>4096 || /\.pdf$/i.test(file.name))throw Error(label("Pair a small world file with a JPG or PNG.","JPG या PNG के साथ वर्ल्ड फ़ाइल दें।"));
          const image=await createImageBitmap(file);
          try {
            entry.geoPoints=worldPoints(await world.text(),data.get("projection"),image.width,image.height);
          } finally {image.close();}
        }
        await saveSheet(entry, file);
        setQuery("");
        setAdding(false);
        setMessage(label("Sheet saved on this device.", "शीट इस डिवाइस पर सेव हो गई।"));
      });
    }

    async function open(sheet,jumpPoint) {
      if(sheet.path && sheet.selection){
        if(await openOfficial(sheet)){setCurrent(sheet);setQuery("");}
        return;
      }
      await run(async () => {
        const file=(await transact("readonly", (_,files)=>files.get(sheet.id)))?.file;
        if(!file)throw new Error(label("Import this file again.","फ़ाइल फिर से जोड़ें।"));
        await onOpen(file, { ...sheet, file: undefined, source: "stored-sheet",jumpPoint }, file.name);
        setCurrent(sheet);
        if(sheet.selection)setQuery("");
      });
    }

    const siblings=current?.selection ? sheets.filter(s=>s.selection && s.selection.slice(0,6).join(",")===current.selection.slice(0,6).join(",")).sort((a,b)=>a.sheet_no.localeCompare(b.sheet_no)) : [];
    const words = normalize(query).split(/\s+/).filter(Boolean);
    const matches = sheets.filter(sheet => {
      const index = normalize([sheet.state, sheet.name_hi, ...fields.map(field => sheet[field]), sheet.filename].join(" "));
      return words.every(word => index.includes(word));
    });

    const [villageLimit,setVillageLimit]=React.useState(6);
    const deferred=React.useDeferredValue(query);
    const found=React.useMemo(()=>{
      const q=normalize(deferred);
      if(!villages || q.length<2)return [];
      const terms=q.split(/\s+/);
      const exact=[],prefix=[],related=[];
      for(const item of villages) {
        if(!terms.every(word=>item.search.includes(word)))continue;
        if(item.folded.includes("("+q+")") || item.folded.split("(")[0].trim()===q)exact.push(item);
        else if(item.folded.startsWith(terms[0]))prefix.push(item);
        else related.push(item);
      }
      return exact.concat(prefix,related);
    },[deferred,villages]);
    const inputLabels = [
      ["district", "District", "जिला", true], ["anchal", "Anchal", "अंचल", true],
      ["mauza", "Mauza", "मौजा", true], ["thana_no", "Thana no.", "थाना नंबर", false],
      ["sheet_no", "Sheet no.", "शीट नंबर", true], ["scale", "Printed scale", "छपा स्केल", false],
    ];

    return jsx.jsxs("section", {
      className: "stored-sheet-catalog",
      children: [
        jsx.jsx(Atlas,{sheets,open,onOpen,run,locked:locked||busy,remove:async id=>{
          await transact("readwrite",(index,files)=>{index.delete(id);return files.delete(id)});
          setSheets(prev=>prev.filter(s=>s.id!==id));setMessage("Device copy removed.");
        }}),
        jsx.jsx("input", {
          type: "search", className: "mauza-search", value: query,
          "aria-label": label("Search sheets and mauzas", "सेव शीट खोजें"),
          placeholder: label("Mauza, district or thana no.", "मौजा या थाना नंबर खोजें"),
          onChange: event => { setQuery(event.currentTarget.value); setLimit(12); setVillageLimit(6); },
        }),
        siblings.length>1 && !words.length && jsx.jsxs("div",{className:"sheet-switch",children:[
          jsx.jsx("small",{children:current.mauza+" · "+current.survey}),
          ...siblings.map(item=>jsx.jsx("button",{type:"button","aria-label":item.mauza+" "+label("sheet ","शीट ")+item.sheet_no,
            disabled:locked || busy,onClick:()=>void open(item),children:item.sheet_no},item.id))
        ]}),
        !words.length && jsx.jsx("small",{children:label("Ready to open","उपलब्ध शीट")+" · "+matches.length+(villages?"  /  "+villages.length.toLocaleString("en-IN")+label(" indexed mauzas"," सूचीबद्ध मौजे"):"")}),
        jsx.jsx("div", {
          className: "stored-sheet-results",
          children: matches.slice(0,limit).map(sheet => jsx.jsxs("button", {
            type: "button", disabled: locked || busy, onClick: () => void open(sheet),
            children: [
              jsx.jsx("strong", { children: [sheet.mauza, sheet.thana_no && !sheet.mauza.includes("(" + sheet.thana_no + ")") && "(" + sheet.thana_no + ")"].filter(Boolean).join(" ") }),
              jsx.jsx("small", { children: [sheet.district, sheet.anchal, sheet.survey, label("Sheet ", "शीट ") + sheet.sheet_no, sheet.path ? label("Ready · ","उपलब्ध · ")+sheet.source_name : label("On device","डिवाइस पर"), sheet.quality==="hd" && "HD", (sheet.mapReference || sheet.geoPoints) && "GPS"].filter(Boolean).join(" · ") }),
            ],
          }, sheet.id)),
        }),
        matches.length > limit && jsx.jsx("button", {type:"button", onClick:() => setLimit(limit+12), children:label("Show more","और देखें") + " · " + (matches.length-limit)}),
        deferred===query && found.length>0 && jsx.jsxs("div",{className:"village-choices",children:[
          jsx.jsx("small",{children:label("Mauzas · choose survey and sheet","मौजा · सर्वे और शीट चुनें")+" ("+found.length+")"}),
          jsx.jsx("div",{className:"stored-sheet-results",children:found.slice(0,villageLimit).map(item=>jsx.jsxs("button",{
            type:"button",disabled:locked,onClick:()=>{setQuery("");jump(item)},
            children:[jsx.jsx("strong",{children:item.title}),jsx.jsx("small",{children:item.area})]
          },item.key))}),
          found.length>villageLimit && jsx.jsx("button",{type:"button",onClick:()=>setVillageLimit(v=>v+12),children:label("More mauzas","और मौजे")})
        ]}),
        words.length > 0 && jsx.jsx("button", {type:"button", disabled:locked, onClick:() => findLive(query), children:label("Find in Bihar by mauza →","बिहार में मौजा खोजें →")}),
        !matches.length && deferred===query && !found.length && jsx.jsx("small", { children: label("No stored sheets match.", "कोई सेव शीट नहीं मिली।") }),
        jsx.jsx("button", {
          type: "button", disabled: locked || busy, onClick: () => setAdding(value => !value),
          children: adding ? label("Cancel import", "आयात रद्द करें") : label("Add a map sheet", "मैप शीट जोड़ें"),
        }),
        adding && jsx.jsxs("form", {
          className: "stored-sheet-form", onSubmit: save,
          children: [
            jsx.jsxs("label", { children: [
              label("Map file", "मैप फ़ाइल"),
              jsx.jsx("input", { type: "file", name: "sheet", required: true, accept: ".pdf,.png,.jpg,.jpeg" }),
            ] }),
            jsx.jsxs("label", { children: [
              label("State", "राज्य"),
              jsx.jsx("select", { name: "state", children: ["Bihar", "Jharkhand"].map(state => jsx.jsx("option", { children: state }, state)) }),
            ] }),
            jsx.jsxs("details",{children:[
              jsx.jsx("summary",{children:label("GPS from a world file (optional)","वर्ल्ड फ़ाइल से GPS (वैकल्पिक)")}),
              jsx.jsx("small",{children:label("For JPG or PNG only. Select the image’s actual coordinate system.","केवल JPG या PNG। चित्र की सही निर्देशांक प्रणाली चुनें।")}),
              jsx.jsx("input",{type:"file",name:"world",accept:".jgw,.jpgw,.pgw,.pngw,.wld,.tfw,.txt","aria-label":label("World file","वर्ल्ड फ़ाइल")}),
              jsx.jsx("select",{name:"projection","aria-label":label("Coordinate system","निर्देशांक प्रणाली"),children:[
                ["",label("Select projection","प्रोजेक्शन चुनें")],["32645","UTM 45N"],["32644","UTM 44N"],["4326","WGS 84"],["3857","Web Mercator"]
              ].map(([code,name])=>jsx.jsx("option",{value:code?"EPSG:"+code:"",children:code?name+" · EPSG:"+code:name},name))})
            ]}),
            ...inputLabels.map(([name, en, hi, required]) => jsx.jsxs("label", {
              children: [label(en, hi), jsx.jsx("input", { name, required, maxLength: 120 })],
            }, name)),
            jsx.jsxs("label", { children: [
              label("Survey", "सर्वे"),
              jsx.jsx("select", { name: "survey", children: ["CS", "RS", "SS", "Chakbandi", "Other"].map(survey => jsx.jsx("option", { children: survey }, survey)) }),
            ] }),
            jsx.jsx("button", { type: "submit", className: "primary-button", disabled: locked || busy, children: label("Save to this device", "इस डिवाइस पर सेव करें") }),
          ],
        }),
        jsx.jsx("small", { role: "status", children: busy ? label("Working…", "प्रक्रिया जारी है…") : message }),
      ],
    });
  };
}
