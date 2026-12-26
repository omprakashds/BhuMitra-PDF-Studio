import {freeBoundary} from './free-boundary.js';
import {indexLayer,numbers,projectBatch} from './parcel-align.js';
import {classify,review,report} from './reconcile.js';
import {bounds} from './print-boundary.js';
import {area,nodeId,length} from './pdf-objects.js';
import {r as workbook} from './_next/static/chunks/colourNames-BoETVYye.js';

export function guidedReview(opts,advanced){
 const {refs,objects,bm,names,vp,changes,allowed,scale}=opts;
 const d=document.createElement('dialog');
 d.className='studio-dialog rs-guide';
 let hi=document.documentElement.lang==='hi';
 try{hi=localStorage.getItem('bm-guide-lang')==='hi'||hi}catch{}
 const T=(en,h)=>hi?h:en;
 const ids=type=>[...new Set(refs[type].map(e=>e.o.group))];
 let red,blue,rows=[],at=0,plan,working=false,query='',message='';
 const pair=[ids('red'),ids('blue')];
 let groups=pair.map(list=>list[0]);
 const $=id=>d.querySelector('[data-g="'+id+'"]');
 const pause=()=>new Promise(resolve=>setTimeout(resolve,35));
 const chosen=()=>rows.some(r=>r.chosen||r.keep);
 function tell(text){message=text;if($('msg'))$('msg').textContent=text}
 function save(data,name){
  const a=document.createElement('a');a.href=URL.createObjectURL(data);a.download='BhuMitra-'+name;
  a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000)
 }
 function draw(svg,r,after){
  const ps=r.parts||(r.blue?[r.blue]:[]);
  if(!r.red)return;
  const b=bounds([...r.red,...ps.flat()]),z=Math.min(258/b.width,160/b.height);
  const x=p=>145+z*(p.x-b.x-b.width/2),y=p=>94+z*(p.y-b.y-b.height/2);
  function path(points,stroke,dash,close=true){
   const el=document.createElementNS(svg.namespaceURI,'path');
   el.setAttribute('d',points.map((p,i)=>(i?'L':'M')+x(p)+' '+y(p)).join(' ')+(close?'Z':''));
   el.setAttribute('fill','none');el.setAttribute('stroke',stroke);el.setAttribute('stroke-width',close?'2.3':'1.1');
   if(dash)el.setAttribute('stroke-dasharray','5 3');
   svg.append(el)
  }
  const pathFor=(p,closed)=>after?after(p,closed):p;
  for(const p of r.context||[]){
   const q=pathFor(p,false);
   const changed=q.length!==p.length||q.some((v,i)=>length(v,p[i])>1e-7);
   path(q,changed?'#b86406':'#93add4',false,false)
  }
  if(!after||!ps.length)path(r.red,'#c12842',false);
  for(const p of ps)path(pathFor(p,true),after?'#00765d':'#1958c8',!after);
  for(const p of r.blueLabels||[]){
   const el=document.createElementNS(svg.namespaceURI,'text');
   el.setAttribute('x',x(p));el.setAttribute('y',y(p));el.setAttribute('text-anchor','middle');
   el.setAttribute('paint-order','stroke');el.setAttribute('stroke','white');el.setAttribute('stroke-width','3');
   el.setAttribute('fill','#20255b');el.textContent=p.value;svg.append(el)
  }
 }
 function render(){
  const r=rows[at],count=plan?.ready.length||0;
  d.innerHTML=`<header><h2>${T('Match RS to SS','RS से SS मिलाएँ')}</h2><button data-g="lang">${hi?'English':'हिन्दी'}</button><button data-g="close" aria-label="Close">✕</button></header>
  <p>${T('Red is the old RS map. Blue is the current SS map. Your original PDF stays unchanged.','लाल पुराना RS नक्शा है। नीला वर्तमान SS नक्शा है। मूल PDF नहीं बदलेगी।')}</p>
  <form><label for="rs-number">1 · ${T('Enter a red RS plot number','लाल RS खेसरा नंबर लिखें')}</label>
  <div class="g-line"><input id="rs-number" data-g="q" placeholder="${T('Example: 46, 52, 115','उदाहरण: 46, 52, 115')}" autocomplete="off"><button class="primary" data-g="find">${T('Find plots','खोजें')}</button></div></form>
  <div class="g-line g-small"><button data-g="example">${T('Try a matching plot','एक मिलान देखें')}</button><button data-g="full">${T('Advanced · whole sheet','विस्तृत · पूरा नक्शा')}</button></div>
  <details data-g="layers"><summary>${T('Map layers','नक्शे की परतें')}</summary><div class="g-line"><label>RS<select data-g="red"></select></label><label>SS<select data-g="blue"></select></label></div></details>
  <output data-g="msg" role="status"></output>
  ${r?`<div class="g-line g-nav"><button data-g="prev" aria-label="Previous">‹</button><select data-g="nav" aria-label="RS plot"></select><button data-g="next" aria-label="Next">›</button></div>
  <b data-g="title"></b>
  <div class="g-pair"><section><b>${T('Now · red and blue','अभी · लाल और नीला')}</b><svg viewBox="0 0 290 188"></svg></section><section><b data-g="after"></b><svg viewBox="0 0 290 188"></svg></section></div>
  <p data-g="area"></p><div data-g="reason"></div>
  <details data-g="adjacent" hidden><summary></summary><div style="max-height:140px;overflow:auto"></div></details>
  <div class="g-line g-actions"><button class="primary" data-g="use">${T('Use red boundary','लाल सीमा रखें')}</button><button data-g="free">${T('Free edit','सीमा बदलें')}</button><button data-g="keep">${T('Keep blue','नीली रखें')}</button><button data-g="skip">${T('Skip','छोड़ें')}</button></div>
  <div class="g-line g-end"><b data-g="total"></b><button data-g="excel">Excel</button><button data-g="pdf" class="primary">${T('Download PDF','PDF डाउनलोड')}</button></div>
  <small>${T('The PDF includes both original layers and the corrected SS layer. Reopen it to edit.','PDF में दोनों मूल परतें और सुधारी हुई SS परत रहेंगी। बदलाव के लिए इसे दोबारा खोलें।')}</small>`:''}`;
  $('q').value=query;$('q').oninput=e=>query=e.target.value;
  $('lang').onclick=()=>{hi=!hi;try{localStorage.setItem('bm-guide-lang',hi?'hi':'en')}catch{}message='';render()};
  $('close').onclick=()=>d.requestClose?d.requestClose():close();
  $('full').onclick=()=>{if(discard()){d.close();advanced(opts)}};
  $('example').onclick=()=>search(true);
  d.querySelector('form').onsubmit=e=>{e.preventDefault();search(false)};
  pair.forEach((list,i)=>{
   const s=$(i?'blue':'red');
   for(const g of list)s.add(new Option(names.get(g)||g,g));
   s.value=groups[i]||'';
   s.onchange=()=>{
    if(!discard()){s.value=groups[i];return}
    groups[i]=s.value;red=blue=plan=null;rows=[];at=0;message='';render();$('layers').open=true
   }
  });
  if(!groups[0]||!groups[1]||groups[0]===groups[1]||groups[1]==='base'){
   $('find').disabled=$('example').disabled=true;
   message=T('Open Layers in Edit PDF. Show separate red and blue survey layers, then try again.','Edit PDF में Layers खोलें। लाल और नीली दोनों परतें दिखाकर फिर कोशिश करें।')
  }
  $('layers').open=!r&&pair.some(p=>p.length>1);
  tell(message);
  if(!r)return;
  const status=p=>plan.accepted.has(p)?(p.manual?'✓ ✎':'✓ RS'):p.keep?'✓ SS':p.chosen?T('Check','जाँचें'):p.skipped?T('Skipped','छोड़ा'):'';
  rows.forEach((p,i)=>$('nav').add(new Option((i+1)+' / '+rows.length+'   ·   RS '+p.id+'  '+status(p),i)));
  $('nav').value=at;$('nav').onchange=e=>go(+e.target.value);
  $('prev').disabled=at===0;$('next').disabled=at===rows.length-1;
  $('prev').onclick=()=>go(at-1);$('next').onclick=()=>go(at+1);
  $('title').textContent='2 · RS '+r.id+'  →  SS '+(r.blueLabels?.map(l=>l.value).join(', ')||'—');
  const approved=plan.accepted.has(r);
  const [left,right]=d.querySelectorAll('svg');draw(left,r);
  const proposed=!approved&&!plan.issues.has(r)&&r.moves&&!r.keep&&!r.skipped;
  const project=proposed?projectBatch([r]):plan.project;
  $('after').textContent=proposed?T('If you use red','लाल चुनने पर'):T('Your draft','आपका नक्शा');
  draw(right,r,project);
  if(r.blue){
   const measure=ps=>(area(ps)*(scale||1)**2).toFixed(2);
   $('area').textContent=T('SS area · ','SS क्षेत्रफल · ')+measure(r.blue)+' → '+measure(project(r.blue))+(scale?' m²':' px²')
  }
  const why=plan.issues.get(r);
  $('reason').textContent=why?T('This change is blocked. Check the adjoining plot or choose Keep blue. ','यह बदलाव रुका है। पड़ोसी खेसरा जाँचें या नीली रखें। ')+why:
   approved&&r.manual?T('Your edited boundary is included. Shared points move together.','आपकी सीमा रखी गई। साझा बिंदु साथ खिसकेंगे।'):
   approved?T('Red boundary kept. Orange lines show neighbouring adjustments.','लाल सीमा रखी गई। नारंगी रेखाएँ पड़ोसी खेसरों में बदलाव दिखाती हैं।'):
   r.keep?T('Blue boundary protected.','नीली सीमा सुरक्षित रहेगी।'):
   r.skipped?T('Skipped. You can return to this plot.','छोड़ा गया। बाद में फिर चुन सकते हैं।'):
   r.parts?T('Use red only if the outer boundary is unchanged. The blue divisions stay.','बाहरी सीमा नहीं बदली है तभी लाल चुनें। नीले बँटवारे रहेंगे।'):
   r.moves?T('Same plot on the ground? Use red. For a new road or changed boundary, keep blue. Shared corners move together.','जमीन पर सीमा नहीं बदली है तो लाल चुनें। नई सड़क या बदली सीमा के लिए नीली रखें। साझा कोने साथ खिसकेंगे।'):
   r.kind==='Unchanged'?T('These boundaries already match.','दोनों सीमाएँ पहले से मिलती हैं।'):
   T('Automatic correction unavailable. ','अपने आप सुधार नहीं हो सकता। ')+r.status;
  if(r.moves&&(approved||proposed)){
   const move=(plan.ready.find(p=>(p.original||p)===r)||r).moves;
   const count=blue.lines.filter(o=>o.points.some(p=>{
    const q=move.get(nodeId(p));return q&&length(p,q)>1e-7
   })).length;
   if(count>1)$('reason').textContent+=T(' Affects '+count+' connected SS paths.',' इससे '+count+' जुड़ी SS रेखाओं पर असर पड़ेगा।')
  }
  const linked=plan.ready.find(p=>(p.original||p)===r)?.connections||[];
  if(linked.length)$('reason').textContent+=T(' Reconnected '+linked.length+' neighbouring lines.',' पड़ोस की '+linked.length+' रेखाएँ जोड़ी गईं।');
  if(plan.neighbours.length)$('reason').textContent+=T(' Shared points also move on RS ',' साझा बिंदु इन खेसरों पर भी बदलेंगे ')+plan.neighbours.join(', ');
  if(plan.adjacent?.length){
   const details=$('adjacent');details.hidden=false;
   details.querySelector('summary').textContent=T('Nearby SS plots adjusted · ','आसपास के बदले SS खेसरे · ')+plan.adjacent.length;
   const list=details.querySelector('div');
   const measure=a=>(a*(scale||1)**2).toFixed(2);
   for(const c of plan.adjacent){
    const item=document.createElement('div');
    item.textContent='SS '+(c.id||'—')+' · '+measure(c.before)+' → '+measure(c.after)+(scale?' m²':' px²')+(c.check?T(' · Check label',' · नंबर जाँचें'):'');
    list.append(item)
   }
   if(plan.adjacent.some(c=>c.check))details.open=true
  }
  const base=r.baseMatch||r;
  const free=!!r.blue&&!r.parts&&!r.merges&&r.blueLabels?.length===1;
  $('free').hidden=!free;
  if(free&&!base.moves)$('reason').textContent=T('Choose Free edit to move the blue points yourself.','नीले बिंदु खुद खिसकाने के लिए सीमा बदलें चुनें।');
  if(free&&!base.moves&&approved)$('reason').textContent=T('Your edited boundary is included.','आपकी सीमा रखी गई।');
  $('free').setAttribute('aria-pressed',String(!!r.manual));
  $('free').onclick=()=>freeBoundary(r,blue,scale,T,candidate=>{
   const trial=rows.slice();trial[at]=candidate;
   const next=review(trial,blue,changes,vp,allowed,'guided');
   if(!next.accepted.has(candidate))throw Error(next.issues.get(candidate)||'Check this outline.');
   if([...plan.accepted].some(p=>p!==r&&!next.accepted.has(p)))throw Error('This would undo another correction. Check the shared points.');
   rows=trial;plan=next;message='';render()
  });
  $('use').disabled=!base.moves;$('keep').disabled=!r.red;
  for(const k of ['use','keep','skip']){
   $(k).setAttribute('aria-pressed',String(!!({use:approved&&!r.manual,keep:r.keep,skip:r.skipped}[k])));
   $(k).onclick=()=>decision(k)
  }
  $('total').textContent='3 · '+count+T(' changed · ',' बदले · ')+rows.filter(p=>p.keep).length+T(' blue',' नीली')+(plan.issues.size?' · '+plan.issues.size+T(' held',' रुके'):'');
  $('pdf').disabled=(!count&&!rows.some(p=>p.keep));
  if(plan.issues.size){
   const held=document.createElement('button');
   held.textContent=T('Review blocked plot','रुका खेसरा देखें');
   held.onclick=()=>go(rows.findIndex(p=>plan.issues.has(p)));
   $('total').append(' ',held)
  }
  $('pdf').onclick=download;
  $('excel').onclick=()=>save(workbook(report(rows,plan,scale,red,blue,'Guided')),'RS-SS.xlsx');
 }
 function go(i){at=i;message='';render()}
 function discard(){return !chosen()||window.confirm(T('Leave without saving these choices? Download first to keep them.','बिना सेव किए निकलें? बदलाव रखने के लिए पहले डाउनलोड करें।'))}
 function close(){if(!working&&discard())d.close()}
 async function run(task){
  if(working)return;
  working=true;d.inert=true;
  try{await task()}catch(e){tell(e.message)}
  finally{working=false;d.inert=false}
 }
 function calculate(){
  // A skipped plot is not an instruction to align its neighbours.
  plan=review(rows,blue,changes,vp,allowed,'guided')
 }
 async function search(example){
  if(!example&&!numbers(query).length){tell(T('Enter the number printed in red.','लाल रंग में लिखा नंबर डालें।'));return}
  await run(async()=>{
   tell(T('Reading layers…','परतें पढ़ रहे हैं…'));await pause();
   red??=indexLayer(objects,refs,names,bm,vp,groups[0],'red');
   blue??=indexLayer(objects,refs,names,bm,vp,groups[1],'blue');
   if(blue.locked)throw Error(T('Unlock the blue layer in Layers first.','Layers में नीली परत का लॉक खोलें।'));
   if(!red.labels.length||!blue.labels.length)throw Error(T('No readable numbers on one or both layers. Show the plot number layers or use a numbered vector PDF.','एक या दोनों परतों में नंबर नहीं दिखे। नंबर की परत दिखाएँ या नंबर वाली वेक्टर PDF खोलें।'));
   const ids=example?[...new Set(red.labels.map(l=>l.value))]:numbers(query),found=[];
   let target;
   for(const [i,id] of ids.entries()){
    if(i%12===0){tell(T('Checking plot ','खेसरा जाँच रहे हैं ')+id);await new Promise(resolve=>setTimeout(resolve,0))}
    const r=rows.find(p=>p.id===id)||classify(id,red,blue);
    if(example&&(!r.moves||r.chosen||r.keep||r.skipped))continue;
    if(!r.label)continue;
    if(!rows.includes(r))found.push(r);
    target??=r;if(example)break
   }
   if(!target)throw Error(example?T('No other automatic match. Try a specific RS number.','दूसरा मिलान नहीं मिला। RS नंबर डालें।'):T('No matching red number. Check the RS layer.','लाल नंबर नहीं मिला। RS परत जाँचें।'));
   rows.push(...found);at=rows.indexOf(target);query=example?target.id:query;
   calculate();message=example?'':ids.filter(id=>!rows.some(p=>p.id===id)).join(', ');
   if(message)message=T('Not found · ','नहीं मिला · ')+message;
   render()
  })
 }
 async function decision(k){
  const r=rows[at].baseMatch||rows[at];
  await run(async()=>{
   rows[at]=r;
   tell(T('Checking connected lines…','जुड़ी रेखाएँ जाँच रहे हैं…'));await pause();
   r.chosen=k==='use';r.keep=k==='keep'?'Keep SS':'';r.skipped=k==='skip';
   calculate();message='';
   if(!plan.issues.size&&at+1<rows.length)at++;
   render()
  })
 }
 async function download(){
  if(plan.issues.size&&!window.confirm(T('Only the approved corrections will be exported. These RS plots stay on hold','केवल स्वीकृत बदलाव डाउनलोड होंगे। ये खेसरे रुके रहेंगे')+T('. Shared sides may still move.','. साझा सीमाएँ फिर भी बदल सकती हैं।')+' — '+[...plan.issues.keys()].map(r=>r.id).join(', ')))return;
  await run(async()=>{
   tell(T('Preparing layers…','PDF तैयार हो रही है…'));await pause();
   const {exportDraft}=await import('./reconcile-pdf.js');
   const bytes=await exportDraft(opts,red,blue,rows,plan,true);
   save(new Blob([bytes],{type:'application/pdf'}),'RS-SS-layers.pdf');
   tell(T('PDF prepared. Your original file is unchanged.','PDF तैयार है। मूल फाइल में बदलाव नहीं हुआ।'))
  })
 }
 d.oncancel=e=>{e.preventDefault();close()};d.onkeydown=e=>e.stopPropagation();d.onclose=()=>d.remove();
 render();document.body.append(d);d.showModal()
}
