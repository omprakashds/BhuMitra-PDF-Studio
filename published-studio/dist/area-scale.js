export function areaValue(value){
 const s=String(value).trim().replace(/[०-९]/g,c=>String(c.charCodeAt(0)-2406));
 if(!/^(?:\d+|\d{1,3}(?:,\d{2,3})*,\d{3}|\d*)(?:\.\d+)?$/.test(s))return 0;
 const n=Number(s.replaceAll(',',''));return n>0&&Number.isFinite(n)?n:0
}
export function knownArea({refs,units,convert,apply,resolution,old}){
 const d=document.createElement('dialog');d.className='studio-dialog';
 d.innerHTML='<h2>Calibrate by known area</h2><label>Reference boundary<select></select></label><label>Recorded area<input inputmode="decimal" placeholder="Enter a positive area"></label><label>Area unit<select></select></label><strong></strong><p>Check the outline before applying. This sets the scale for the whole sheet and keeps the original PDF dimensions.</p><footer><button>Cancel</button><button class="primary">Apply scale</button></footer>';
 const [ref,u]=d.querySelectorAll('select'),v=d.querySelector('input'),[cancel,ok]=d.querySelectorAll('button'),message=d.querySelector('strong');
 refs.forEach((r,i)=>ref.add(new Option(r.plotName,i)));
 for(const [key,label] of Object.entries(units))u.add(new Option(label,key));
 u.value=old?.unit||'decimal';
 if(old&&refs[0]?.pixels===old.pixels&&refs[0]?.plotName===old.plotName)v.value=old.value;
 if(!refs.length){d.querySelectorAll('label').forEach(l=>l.remove());ok.hidden=true;cancel.textContent='Close';d.querySelector('p').textContent='Select a closed boundary with Edit PDF, or finish a plot with Draw or Auto-detect. Then choose Known area.'}
 function update(){
  const r=refs[ref.value],area=convert(areaValue(v.value),u.value),mpp=r&&Math.sqrt(area/r.pixels);
  ok.disabled=!(mpp>0&&Number.isFinite(mpp));
  message.textContent=!r?'A closed reference boundary is required.':ok.disabled?'Enter the recorded area of this boundary.':mpp.toPrecision(7)+' m/px · 1:'+(mpp*72*resolution/.0254).toFixed(3);
 }
 ref.onchange=()=>{v.value='';update()};v.oninput=u.onchange=update;update();
 ok.onclick=()=>{update();if(ok.disabled)return;apply({...refs[ref.value],value:String(areaValue(v.value)),unit:u.value});d.close()};
 v.onkeydown=e=>{if(e.key==='Enter')ok.click()};d.onkeydown=e=>e.stopPropagation();cancel.onclick=()=>d.close();d.onclose=()=>d.remove();
 document.body.append(d);d.showModal();if(refs.length)v.focus()
}
