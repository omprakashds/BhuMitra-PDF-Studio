// Enumerate closed faces independently of OCR. Never mix RS and SS linework.
import {sheetLines,outlines} from './mauja.js';
import {colour} from './align.js';
import {readLabels} from './parcel-align.js';
import {inside} from './pdf-offset.js';
import {length,projectPoint} from './pdf-objects.js';
import {bounds} from './print-boundary.js';
import {labelObject} from './map-labels.js';
import {plotId} from './plot-id.js';

const contains=(c,p)=>p.x>=c.box.x&&p.x<=c.box.x+c.box.width&&p.y>=c.box.y&&p.y<=c.box.y+c.box.height&&inside(c.points,p);
const onEdge=(c,p)=>c.points.some((v,i)=>length(p,projectPoint(p,v,c.points[(i+1)%c.points.length]))<1e-6);
export function vectorEntries(objects,names,styles,width,height){
 const layers=new Map(),texts=[],entries=[];
 for(const o of objects){
  if(o.removed||styles[o.group]?.opacity===0)continue;
  if(o.type==='text'){
   const raw=plotId(o.text),text=raw.replace(/^(rs|ss)[–—:_-]?(?=\d)/,'');
   const survey=raw===text?null:raw.startsWith('rs')?'red':'blue';
   texts.push({...o,text,survey});continue
  }
  if(o.type!=='line'||o.filled)continue;
  if(!layers.has(o.group))layers.set(o.group,new Map());
  const sets=layers.get(o.group),kind=colour(o,names,styles)||'other';
  if(!sets.has(kind))sets.set(kind,[]);
  sets.get(kind).push(o)
 }
 let total=0;
 for(const [group,sets] of layers){
  for(const [kind,lines] of sets){
   const cells=outlines(lines,width,height,true).map(c=>({...c,box:bounds(c.points),labels:[]}));
   if(!cells.length)continue;
   total+=cells.length;
   const name=names.get(group)||group;
   const source=name.toLowerCase()===kind?name:name+' · '+(kind==='other'?'Vector':kind);
   const relevant=texts.filter(t=>!t.survey||kind==='other'||t.survey===kind);
   const labels=readLabels(relevant,names,group,kind,new Set());
   const mixed=sets.size>1;
   const uncertain=new Set();
   if(mixed){
    const neutral=new Set(relevant.filter(t=>!t.survey&&!colour({group,ink:t.color||t.ink},new Map(),{})).map(t=>t.key));
    for(const label of labels)if(label.keys.some(k=>neutral.has(k)))uncertain.add(label)
   }
   const counts=new Map();
   for(const l of labels)counts.set(l.value,(counts.get(l.value)||0)+1);
   // An enclosing ring with an island cannot be measured as a solid plot.
   cells.sort((a,b)=>a.box.x-b.box.x);
   for(let i=0;i<cells.length;i++){
    const a=cells[i];
    for(let j=i+1;j<cells.length;j++){
     const b=cells[j];
     if(b.box.x>=a.box.x+a.box.width)break;
     if(b.box.y>=a.box.y+a.box.height||a.box.y>=b.box.y+b.box.height)continue;
     const outer=a.size>b.size?a:b,inner=outer===a?b:a;
     if(contains(outer,inner.points[0])&&!onEdge(outer,inner.points[0]))outer.nested=true
    }
   }
   for(const l of labels){
    const hits=cells.filter(c=>contains(c,l));
    if(hits.length===1&&!onEdge(hits[0],l))hits[0].labels.push(l);
    else entries.push({...l,source,issue:hits.length>1?'Nested outlines':'Open boundary or label on edge'})
   }
   for(const c of cells){
    const issue=c.nested?'Check nested boundary':!c.labels.length?'No readable number':c.labels.length>1?'Multiple labels in one boundary':uncertain.has(c.labels[0])?'Check label layer':counts.get(c.labels[0].value)>1?'Repeated number':'';
    const points=c.labels.length?c.labels:[{value:'',x:c.box.x+c.box.width/2,y:c.box.y+c.box.height/2}];
    for(const l of points)entries.push({...l,source,issue,pixels:issue?null:c.size})
   }
  }
 }
 return total?entries:null
}

export async function areaVectors(page,config,layers,signal){
 const bm=page.bm,changes=bm.changes,names=new Map();
 for(const layer of layers||[])for(const id of layer.ids||[])names.set(id,layer.name);
 const objects=await sheetLines(page,config,{includeText:true,signal});
 if(signal.aborted||bm.changes!==changes)throw Error('Map changed. Export again.');
 for(const l of changes.labels||[])if(l.group==='base'||config?.getGroup?.(l.group)?.visible!==false)objects.push(labelObject(l,bm.scale*(page.userUnit||1)));
 const v=page.getViewport({scale:bm.scale});
 return vectorEntries(objects,names,bm.styles||{},v.width,v.height)
}
