import {digits,increment,geometry,drawLabel,terms,fontsReady} from './map-labels.js';
import {inside} from './pdf-offset.js';
import {length,projectPoint} from './pdf-objects.js';

export const labelBar=`<section data-id="labels" hidden>
<label>Text <input data-id="caption" size="13" placeholder="125/1" maxlength="120" autocomplete="off"></label>
<button data-id="submitLabel" class="apply">Place</button>
<button data-id="stopLabel">Done</button>
<label data-id="numLabel"><input type="checkbox" data-id="autoNum">Auto +1</label>
<button data-id="en">123</button><button data-id="hi">१२३</button>
<select data-id="term" aria-label="Hindi map terms"><option value="">हिन्दी शब्द</option></select>
<label>Size <input type="number" data-id="fontSize" min="1" max="300" step="0.5" value="10"> pt</label>
<label>Angle <input type="number" data-id="angle" min="-360" max="360" value="0">°</label>
<label>Ink <input type="color" data-id="ink" value="#161616"></label>
<select data-id="labelAlign" aria-label="Align label"><option value="center">Centre</option><option value="left">Left</option><option value="right">Right</option></select>
<label><input type="checkbox" data-id="bold">Bold</label>
<button data-id="centre">Centre in plot</button><button data-id="removeLabel">Delete text</button>
</section>`;

// A coarse interior search followed by local refinement also works for concave plots.
export function centreOf(ring){
 let left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity;
 for(const p of ring){left=Math.min(left,p.x);right=Math.max(right,p.x);top=Math.min(top,p.y);bottom=Math.max(bottom,p.y)}
 let best=null,score=-1;
 for(let step=0;step<4;step++){
  const dx=(right-left)/16,dy=(bottom-top)/16;
  for(let i=0;i<=16;i++)for(let j=0;j<=16;j++){
   const p={x:left+dx*i,y:top+dy*j};
   if(!inside(ring,p))continue;
   let d=Infinity;
   for(let k=0;k<ring.length;k++)d=Math.min(d,length(p,projectPoint(p,ring[k],ring[(k+1)%ring.length])));
   if(d>score){best=p;score=d}
  }
  if(!best)break;
  left=best.x-dx;right=best.x+dx;top=best.y-dy;bottom=best.y+dy
 }
 return best
}
export function makeLabels({$,vp,scale,hint,draw,add,remove}){
 let active=false,existing=null,anchor=null,plot=null,hover=null,loaded=false;
 const text=$('caption'),bar=$('labels');
 for(const term of terms)$('term').add(new Option(term,term));
 function stop(){
  active=false;existing=anchor=plot=hover=null;
  bar.hidden=true;$('newLabel').setAttribute('aria-pressed','false')
 }
 function start(o,ring){
  stop();active=true;bar.hidden=false;plot=ring;
  existing=o?.added?o:null;
  $('newLabel').setAttribute('aria-pressed','true');
  $('removeLabel').hidden=!existing;$('numLabel').hidden=!!existing;$('centre').hidden=!plot;
  if(existing){
   anchor=existing;text.value=o.text;
   $('angle').value=o.angle;$('fontSize').value=o.size;$('ink').value=o.color;$('bold').checked=o.bold;$('labelAlign').value=o.align
  }else{
   const name=$('layer').selectedOptions[0]?.textContent||'';
   $('ink').value=/red/i.test(name)?'#d11b24':/blue/i.test(name)?'#1537bc':'#161616'
  }
  $('submitLabel').textContent=existing?'Update':'Place';
  hint(existing?'Edit the text and choose Update. Drag the label to move it.':'Enter text and tap a point. Use Auto +1 for 125/1, 125/2 and so on.');
  fontsReady().then(()=>{loaded=true;if(active)draw()}).catch(()=>hint('Map font unavailable. Reload the page.'))
 }
 function read(p){
  const size=Number($('fontSize').value),angle=Number($('angle').value);
  if(!(size>=1&&size<=300&&Number.isFinite(angle)&&Math.abs(angle)<=360))throw Error('Use 1–300 pt and an angle from −360° to 360°.');
  const l={x:p.x,y:p.y,size,angle,color:$('ink').value,bold:$('bold').checked,align:$('labelAlign').value,
   text:text.value.trim(),group:existing?.group||$('layer').value||'base'};
  const {points}=geometry(l,scale);
  if(points.some(q=>q.x<0||q.y<0||q.x>vp.width||q.y>vp.height))throw Error('The text extends beyond the page. Move it inward or reduce its size.');
  return l
 }
 function place(){
  if(!active||$('submitLabel').disabled)return;
  try{
   if(!anchor)throw Error('Tap a position on the map first.');
   if(!loaded)throw Error('Loading map font. Try Place again.');
   const label=read(anchor),repeat=!existing&&$('autoNum').checked;
   if(repeat&&!/[0-9०-९]$/.test(label.text))throw Error('End the label with a number to use Auto +1.');
   if(repeat&&increment(label.text).length>120)throw Error('Turn off Auto +1 for the final number.');
   label.key=existing?.key||'label/'+crypto.randomUUID();
   if(!add(label,repeat))return;
   if(repeat){text.value=increment(label.text);anchor=hover=plot=null;$('centre').hidden=true}
   else stop()
  }catch(e){hint(e.message)}
 }
 function position(p){
  anchor={x:p.x,y:p.y};hover=null;draw();
  try{read(p);hint('Check the preview and choose '+$('submitLabel').textContent+'.')}catch(e){hint(e.message)}
 }
 $('centre').onclick=()=>{
  if(!plot)return;
  const p=centreOf(plot);
  if(p){$('labelAlign').value='center';position(p)}else hint('Choose a point inside this plot.')
 };
 $('submitLabel').onclick=place;
 $('removeLabel').onclick=()=>{if(existing){const id=existing.key;stop();remove(id)}};
 $('term').onchange=()=>{if($('term').value)text.value=($('term').value+' '+text.value).slice(0,120);$('term').value='';draw()};
 $('en').onclick=$('hi').onclick=e=>{text.value=digits(text.value,e.currentTarget===$('hi'));draw()};
 bar.oninput=()=>{draw();if(anchor)try{read(anchor);hint('Check the preview before applying.')}catch(e){hint(e.message)}};
 bar.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();place()}if(e.key==='Escape')$('stopLabel').click()};
 return {start,stop,position,active:()=>active,editing:()=>existing,place,
  hover(p){if(!active||anchor||existing)return;hover=p;draw()},
  preview(ctx,z){
   if(!active)return;
   const p=anchor||hover;
   $('area').textContent=existing?'Editing label':anchor?'Check position · Place':'Tap to position text';
   if(!p||!loaded)return;
   ctx.save();
   try{
    const l=read(p),{points}=geometry(l,scale);
    ctx.beginPath();points.forEach(({x,y},i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();
    ctx.fillStyle='#ffffffdc';ctx.fill();ctx.strokeStyle='#5342cb';ctx.lineWidth=1.5/z;ctx.stroke();drawLabel(ctx,l,scale)
   }catch{ctx.strokeStyle='#5342cb';ctx.lineWidth=1.5/z;ctx.beginPath();ctx.arc(p.x,p.y,6/z,0,Math.PI*2);ctx.stroke()}
   finally{ctx.restore()}
  }}
}
