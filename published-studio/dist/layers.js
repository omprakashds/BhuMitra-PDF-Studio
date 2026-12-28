import {desktopGuidance} from './desktop-guidance.js';

// Preferences are independent of geometry history. Undo cannot unlock a layer.
export const styled=s=>!!s&&(s.opacity<100||s.width>0||!!s.ink);
export function lockedChange(prev,next,styles){
 for(const [id,opt] of Object.entries(styles)){
  if(!opt.lock)continue;
  const subset=d=>{
   const src=k=>k?.split('/')[1]===id;
   const copies=(d.copies||[]).filter(c=>src(c.source));
   return JSON.stringify([Object.keys(d).filter(k=>src(k)).sort().map(k=>[k,d[k]]),copies.map(c=>[c,d[c.key]]),(d.labels||[]).filter(l=>l.group===id)])
  };
  if(subset(prev)!==subset(next))return true
 }
 return false
}
export function manageLayers({bm,names,layers,hidden,active,apply}){
 const dlg=document.createElement('dialog');
 dlg.className='studio-dialog layer-panel';
 dlg.innerHTML=`<h2>PDF layers</h2><p>Show controls the workspace. Print sets the default export selection. Lock protects PDF geometry and labels.</p><div class="layer-actions"><button>Show all</button><button>Isolate active</button><button>Print visible</button></div><div class="layer-grid"></div><p>Opacity affects vector lines and text. Line width and ink override strokes. Leave mm blank for the original weight. The B&amp;W view can hide ink colours.</p><output role="status"></output><footer><button>Cancel</button><button class="primary">Apply layers</button></footer>`;
 desktopGuidance(dlg,'When a PDF has many layers, comparing visibility, print selection, locks and styles is easier on a wider screen. Mobile works, with more scrolling.','PDF में कई लेयर हों तो दृश्यता, प्रिंट चयन, लॉक और शैली की तुलना बड़ी स्क्रीन पर आसान है। मोबाइल पर भी काम होगा, पर स्क्रॉल अधिक करना पड़ेगा।');
 const [all,solo,print,cancel,ok]=dlg.querySelectorAll('button'),rows=[];
 const grid=dlg.querySelector('.layer-grid'),msg=dlg.querySelector('output');
 const options=bm.styles||{};
 for(const [id,name] of names){
  const row=document.createElement('section'),s=options[id]||{},group=layers.find(l=>l.ids.includes(id));
  row.innerHTML=`<div class="layer-title"><b></b><small></small><button>Reset style</button></div>
   <div class="layer-switch"><label><input type="checkbox">Show</label><label><input type="checkbox">Lock</label><label><input type="checkbox">Print</label></div>
   <div class="layer-values"><label>Opacity <input type="range" min="5" max="100" step="5"><span></span></label>
   <label>Line mm <input type="number" min="0.01" max="10" step="0.01" placeholder="PDF"></label>
   <label><input type="checkbox">Ink <input type="color"></label></div>`;
  const [show,lock,include,opacity,width,custom,ink]=row.querySelectorAll('input');
  row.querySelector('b').textContent=name;
  row.querySelector('small').textContent=active===id?'Active':'';
  if(active===id)row.classList.add('current');
  show.checked=!group||!hidden.includes(group.key);show.disabled=!group;
  if(!group)show.parentElement.title='Visibility follows the page for ungrouped content.';
  lock.checked=!!s.lock;include.checked=s.print??show.checked;
  const preview=()=>row.querySelector('span').textContent=opacity.value+'%';
  const load=o=>{opacity.value=o.opacity??100;width.value=o.width||'';custom.checked=!!o.ink;ink.value=o.ink||group?.color||'#161616';preview()};
  load(s);ink.oninput=()=>custom.checked=true;opacity.oninput=preview;row.querySelector('button').onclick=()=>load({});
  show.onchange=()=>{for(const r of rows)if(r.group===group)r.show.checked=show.checked};
  rows.push({group,id,show,include,lock,width,opacity,custom,ink});grid.append(row)
 }
 all.onclick=()=>rows.forEach(r=>r.show.checked=true);
 solo.disabled=!rows.some(r=>r.id===active&&r.group);
 solo.onclick=()=>rows.forEach(r=>r.show.checked=!r.group||r.group.ids.includes(active));
 print.onclick=()=>rows.forEach(r=>r.include.checked=r.show.checked);
 cancel.onclick=()=>dlg.close();
 ok.onclick=()=>{
  const hide=layers.filter(g=>rows.some(r=>r.group===g&&!r.show.checked)).map(l=>l.key);
  if(layers.length&&hide.length===layers.length){msg.textContent='Keep one map layer visible.';return}
  const styles={...options};
  for(const r of rows){
   if(!r.width.reportValidity())return;
   styles[r.id]={lock:r.lock.checked,print:r.include.checked,opacity:+r.opacity.value,width:+r.width.value,ink:r.custom.checked?r.ink.value:null}
  }
  try{localStorage.setItem(bm.key+':styles',JSON.stringify(styles))}catch{msg.textContent='Unable to save settings. Check device storage.';return}
  bm.styles=styles;apply(hide);dlg.close()
 };
 dlg.onclose=()=>dlg.remove();document.body.append(dlg);dlg.showModal()
}
export function applyPaint(g,style,method,draw){
 if(!styled(style))return draw();
 const ctx=g.ctx,c=g.current,sa=c.strokeAlpha,fa=c.fillAlpha,w=c.lineWidth,alpha=(style.opacity??100)/100;
 const old=[ctx.globalAlpha,ctx.strokeStyle,ctx.lineWidth];
 try{
  c.strokeAlpha=sa*alpha;c.fillAlpha=fa*alpha;ctx.globalAlpha*=alpha;
  if(method==='stroke'){
   if(style.ink)ctx.strokeStyle=style.ink;
   if(style.width)c.lineWidth=ctx.lineWidth=style.width*72/25.4/(ctx.bmUnit||1)
  }
  return draw()
 }finally{
  c.strokeAlpha=sa;c.fillAlpha=fa;c.lineWidth=w;
  [ctx.globalAlpha,ctx.strokeStyle,ctx.lineWidth]=old
 }
}
