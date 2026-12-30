var e={measures:[],guides:[]},t=180/Math.PI,n=(e,t)=>({x:e.x-t.x,y:e.y-t.y}),r=e=>Math.hypot(e.x,e.y),i=e=>{let t=r(e);return t>0?{x:e.x/t,y:e.y/t}:{x:1,y:0}},a=e=>({x:-e.y,y:e.x}),o=(e,t)=>e.x*t.x+e.y*t.y,s=(e,t)=>e.x*t.y-e.y*t.x;function c(e){return e.live?{angle:0,kind:`true`}:e.gpsRotation!==null&&Number.isFinite(e.gpsRotation)?{angle:e.gpsRotation,kind:`true`}:e.base&&Number.isFinite(e.base.rotation)&&Number.isFinite(e.base.turn)?{angle:e.base.rotation-e.base.turn,kind:`true`}:{angle:0,kind:`sheet`}}var l=`mauza-measure-north`;function u(e,n){return((e.angle-n.angle)*t%360+540)%360-180}function d(e,n){let r=n.angle+e/t;return{x:Math.sin(r),y:-Math.cos(r)}}function f(e,i,a){let c=n(e,i),l=n(a,i);if(!(r(c)>0)||!(r(l)>0))return{inner:0,outer:360};let u=Math.abs(Math.atan2(s(c,l),o(c,l)))*t;return{inner:u,outer:360-u}}function p(e,r,i){let a=d(0,i),c=n(r,e);return(Math.atan2(s(a,c),o(a,c))*t%360+360)%360}function m(e,t=5){let n=Math.round(e*60/t)*t;n<0&&(n=0);let r=Math.floor(n/60),i=n-r*60;return`${r}°${String(i).padStart(2,`0`)}′`}function h(e,t={N:`N`,E:`E`,S:`S`,W:`W`},n=5){let r=(Math.round(e*60/n)*n/60%360+360)%360;return r===0?t.N:r===90?t.E:r===180?t.S:r===270?t.W:r<90?`${t.N} ${m(r,n)} ${t.E}`:r<180?`${t.S} ${m(180-r,n)} ${t.E}`:r<270?`${t.S} ${m(r-180,n)} ${t.W}`:`${t.N} ${m(360-r,n)} ${t.W}`}function g(e,n=.5){return!e.length||e.some(e=>!(e>0))?90:Math.atan(Math.SQRT2*n*Math.sqrt(e.reduce((e,t)=>e+1/(t*t),0)))*t}var _=(e,t=.5)=>g(e,t)>1,v=(e,t,r)=>({p:r,d:i(n(t,e))}),y=(e,t,r)=>({p:r,d:i(a(n(t,e)))});function b(e,t,r,s){let c=i(n(t,e)),l=a(c),u=o(n(s,e),l)>=0?1:-1;return{p:{x:e.x+l.x*r*u,y:e.y+l.y*r*u},d:c}}var x=(e,t,n)=>({p:e,d:d(t,n)});function S(e,t){let r=s(e.d,t.d);if(Math.abs(r)<1e-9)return null;let i=s(n(t.p,e.p),t.d)/r;return{x:e.p.x+e.d.x*i,y:e.p.y+e.d.y*i}}function C(e,t,r){let i={p:t,d:n(r,t)},a=s(e.d,i.d);if(Math.abs(a)<1e-12)return null;let o=s(n(t,e.p),e.d)/a;return o<-1e-9||o>1.000000001?null:{x:t.x+i.d.x*o,y:t.y+i.d.y*o}}function w(e,t){let i=o(n(t,e.p),e.d),a={x:e.p.x+e.d.x*i,y:e.p.y+e.d.y*i};return{point:a,dist:r(n(t,a))}}function T(e,t){let n=-1/0,r=1/0,i=(e,t,i,a)=>{if(Math.abs(t)<1e-12)return e>=i&&e<=a;let o=(i-e)/t,s=(a-e)/t;return o>s&&([o,s]=[s,o]),n=Math.max(n,o),r=Math.min(r,s),n<=r};return!i(e.p.x,e.d.x,t.x0,t.x1)||!i(e.p.y,e.d.y,t.y0,t.y1)?null:[{x:e.p.x+e.d.x*n,y:e.p.y+e.d.y*n},{x:e.p.x+e.d.x*r,y:e.p.y+e.d.y*r}]}function E(e,t,i,a){let s=null,c=a;for(let[i,a]of t){let t=n(a,i),l=o(t,t);if(!(l>0))continue;let u=Math.max(0,Math.min(1,o(n(e,i),t)/l)),d=r(n(e,{x:i.x+t.x*u,y:i.y+t.y*u}));d<=c&&(c=d,s=[i,a])}for(let t of i){let n=w(t,e);n.dist<=c&&(c=n.dist,s=[t.p,{x:t.p.x+t.d.x,y:t.p.y+t.d.y}])}return s}function D(e,t){let r=[],i=t=>o(n(t,e.p),e.d);for(let[n,a]of t.sides){let t=C(e,n,a);t&&r.push(i(t))}for(let n of t.guides){let t=S(e,n);t&&r.push(i(t))}for(let n of t.points)w(e,n).dist<=t.near&&r.push(i(n));r.sort((e,t)=>e-t);let a=[];for(let e of r)(!a.length||e-a[a.length-1]>t.near)&&a.push(e);return a}function O(e,t){let i=t.radius,a=null,o=i;for(let i of t.corners){let t=r(n(e,i));t<=o&&(o=t,a={point:i,kind:`corner`})}if(a)return a;let s=[];t.guides.forEach((e,n)=>{for(let r=n+1;r<t.guides.length;r+=1){let n=S(e,t.guides[r]);n&&s.push(n)}for(let[n,r]of t.sides){let t=C(e,n,r);t&&s.push(t)}});for(let t of s){let i=r(n(e,t));i<=o&&(o=i,a={point:t,kind:`crossing`})}if(a)return a;for(let n of t.guides){let t=w(n,e);t.dist<=o&&(o=t.dist,a={point:t.point,kind:`guide`})}return a}function k(e){let t=e({x:0,y:0}),n=e({x:1e3,y:0});return Math.atan2(n.y-t.y,n.x-t.x)}function A(e,t,r,a){if(!e.measures.length&&!e.guides.length)return e;let o=k(t),s=a??(()=>!0);return{measures:e.measures.map(e=>s(e.onSheet)?{...e,pts:e.pts.map(t),...e.north?{north:{...e.north,angle:e.north.angle+o}}:{},...r?{onSheet:r}:{}}:e),guides:e.guides.map(e=>{if(!s(e.onSheet))return e;let a=t(e.p),c=t({x:e.p.x+e.d.x*1e3,y:e.p.y+e.d.y*1e3});return{...e,p:a,d:i(n(c,a)),...e.north?{north:{...e.north,angle:e.north.angle+o}}:{},...r?{onSheet:r}:{}}})}}function j(e,t){if(!e.measures.some(e=>e.onSheet&&t.has(e.onSheet))&&!e.guides.some(e=>e.onSheet&&t.has(e.onSheet)))return e;let n=e;return t.forEach((e,t)=>{n=A(n,e,void 0,e=>e===t)}),n}var M=e=>!!e&&typeof e==`object`&&Number.isFinite(e.x)&&Number.isFinite(e.y),N=[`distance`,`angle`,`bearing`],P=[`parallel`,`perpendicular`,`offset`,`ns`,`ew`,`bearing`],F=e=>{let t=e;return t&&Number.isFinite(t.angle)&&(t.kind===`true`||t.kind===`sheet`)?{angle:t.angle,kind:t.kind}:void 0};function I(e,t){if(!Array.isArray(e))return[];let n=[];for(let r of e){if(!r||!N.includes(r.kind)||!Array.isArray(r.pts)||!r.pts.every(M)||r.pts.length!==(r.kind===`angle`?3:2))continue;let e=F(r.north);if(n.push({id:typeof r.id==`string`&&r.id?r.id:t(),kind:r.kind,pts:r.pts.map(e=>({x:e.x,y:e.y})),...r.kind==="distance"&&typeof r.previous==="string"?{previous:r.previous}:{},...e?{north:e}:{},...r.reflex?{reflex:!0}:{}}),n.length>=200)break}return n}function L(e,t){if(!Array.isArray(e))return[];let n=[];for(let a of e){if(!a||!P.includes(a.kind)||!M(a.p)||!M(a.d)||!(r(a.d)>0))continue;let e=F(a.north);if(n.push({id:typeof a.id==`string`&&a.id?a.id:t(),kind:a.kind,p:{x:a.p.x,y:a.p.y},d:i(a.d),...e?{north:e}:{}}),n.length>=60)break}return n}var R=e=>({measures:e.measures.map(({id:e,kind:t,pts:n,north:r,reflex:i,previous:prev})=>({id:e,kind:t,pts:n,...prev?{previous:prev}:{},...r?{north:r}:{},...i?{reflex:i}:{}})),guides:e.guides.map(({id:e,kind:t,p:n,d:r,north:i})=>({id:e,kind:t,p:n,d:r,...i?{north:i}:{}}))});function z(e){let t=e.replace(/[\u0966-\u096F]/g,e=>String(e.charCodeAt(0)-2406)).trim();if(!t)return null;let n=t.match(/^(\d+(?:\.\d+)?)\s*°?(?:\s*[\s\-:]?\s*(\d+(?:\.\d+)?)\s*['\u2032]?)?$/);if(!n||n[2]&&Number(n[2])>=60)return null;let r=Number(n[1])+(n[2]?Number(n[2])/60:0);return r>=0&&r<360?r:null}var B={tool:`Measure`,tip:`Measure distances, angles and bearings; draw guide lines`,title:`Measure`,distance:`Distance`,angle:`Angle`,bearing:`Bearing`,guides:`Guides`,parallel:`Parallel`,perpendicular:`Perpendicular`,offset:`Offset`,ns:`N–S`,ew:`E–W`,atBearing:`At a bearing`,letterN:`N`,letterE:`E`,letterS:`S`,letterW:`W`,northIs:`North:`,trueNorth:`true north`,sheetNorth:`sheet north`,sheetNorthTip:`This map has no place on the ground, so north is the top of the sheet as printed. Add 2 GPS points, or open the map from the library or on the satellite, for true north.`,pointHeldTouch:`Measurement selected. Drag the round end of its teardrop to move the point: it moves a third as far as your finger, for accuracy. Remove deletes it.`,pointHeld:`Measurement selected. Drag its point to move it, or press Remove to delete it.`,guideHeldTouch:`Guide selected. Drag the round end of its teardrop to slide it: it keeps its direction and moves a third as far as your finger. Remove deletes it.`,guideHeld:`Guide selected. Drag the ring on it to slide it: it keeps its direction. Remove deletes it.`,remove:`Remove`,removeTip:`Delete the selected measurement or guide (Undo brings it back)`,pickSheet:`Sheet north`,pickTrue:`True north`,pickSheetTip:`Up the sheet: N–S guides run parallel to its frame and printed lines.`,pickTrueTip:`North on the ground, from the map’s place (the satellite, GPS points or the library’s data). For the field, GPS and the satellite.`,noSheetHere:`No sheet is laid on the satellite: its top is true north.`,gapEast:`On this map sheet north is {d} east of true north.`,gapWest:`On this map sheet north is {d} west of true north.`,gapNone:`On this map sheet north and true north agree.`,needScale:`Set the map scale first.`,clearAll:`Clear all`,kept:`Measurements and guides`,print:`Print guides & measurements`,snap:`Snap to corners, guides and lines`,guideSnap:`Plot corners snap to guide lines`,guideSnapTip:`Draw a guide line first.`,none:`Nothing measured yet.`,addPoint:`Add point`,addPointTip:`Put a point at the cross in the middle of the map`,removed:`Measurement removed.`,guideRemoved:`Guide removed.`,cleared:`Measurements and guides cleared.`,guideAdded:`Guide line drawn. Plot corners snap to it and to where it crosses.`,full:`That is as many as are kept: remove some first.`,otherSide:`Other side`,stepPick:`Choose Distance, Angle, Bearing or Guides to start; tap it again to stop. To adjust one already drawn, tap its point or its guide line.`,stepDistance:`Tap two points to measure the distance between them.`,stepAngle:`Tap three points: one end, the corner, the other end.`,stepBearing:`Tap where the line starts, then where it goes.`,stepOtherEnd:`Now tap the other end.`,stepCorner:`Now tap the corner.`,stepGoes:`Now tap where the line goes.`,stepPickSide:`Tap a plot side, a guide or a measured line.`,stepThrough:`Now tap the point the guide passes through.`,stepOffsetSide:`Now tap the side of it the guide goes to.`,stepDirection:`Tap the point the guide passes through.`,noSide:`No plot side, guide or measured line there: tap on one.`,typeOffset:`Type how far from the side the guide goes.`,typeBearing:`Type the bearing first, in degrees and minutes.`,offsetBy:`Offset by`,bearingDeg:`Bearing (degrees)`,bearingHint:`degrees and minutes: 47 30`,snapCorner:`corner`,snapCrossing:`crossing`,snapGuide:`guide`,snapLine:`line`,weight:`Line`,thin:`Thin`,normal:`Normal`,bold:`Bold`,xbold:`Extra bold`,weightTip:`How thick the lines are drawn: from a quarter of their width to extra bold. Measuring and snapping keep the lines as drawn.`};export{j as C,R as E,I as S,O as T,z as _,p as a,h as b,d as c,w as d,D as f,v as g,b as h,f as i,x as l,c as m,B as n,A as o,u as p,l as r,T as s,e as t,m as u,y as v,_ as w,L as x,E as y};
// PDF vectors and the measure canvas use unrotated sheet coordinates.
// Index each source buffer once, without copying the map into the project.
const vectorCells=new WeakMap();
export function nearVectors(buffer,point,radius){
 if(!buffer?.length||!(radius>0)||!Number.isFinite(radius+point.x+point.y))return [];
 const cell=v=>Math.floor(v/96);
 let index=vectorCells.get(buffer);
 if(!index){
  index={grid:new Map(),long:[]};
  for(let j=0;j+4<buffer.length;j+=5){
   const x=buffer[j],y=buffer[j+1],dx=buffer[j+2],dy=buffer[j+3];
   if(!Number.isFinite(x+y+dx+dy)||x===dx&&y===dy)continue;
   const left=cell(Math.min(x,dx)),right=cell(Math.max(x,dx)),top=cell(Math.min(y,dy)),bottom=cell(Math.max(y,dy));
   if((right-left+1)*(bottom-top+1)>40){index.long.push(j);continue}
   for(let col=left;col<=right;col++)for(let row=top;row<=bottom;row++){
    const key=col+','+row;
    if(!index.grid.has(key))index.grid.set(key,[]);
    index.grid.get(key).push(j)
   }
  }
  vectorCells.set(buffer,index)
 }
 const hits=new Set(index.long),out=[];
 if(radius>960){for(let j=0;j+4<buffer.length;j+=5)hits.add(j)}
 else for(let col=cell(point.x-radius);col<=cell(point.x+radius);col++)for(let row=cell(point.y-radius);row<=cell(point.y+radius);row++)
  for(const j of index.grid.get(col+','+row)||[])hits.add(j);
 for(const j of hits){
  const x=buffer[j],y=buffer[j+1],dx=buffer[j+2],dy=buffer[j+3];
  if(Math.min(x,dx)>point.x+radius||Math.max(x,dx)<point.x-radius||Math.min(y,dy)>point.y+radius||Math.max(y,dy)<point.y-radius)continue;
  out.push([{x,y},{x:dx,y:dy}])
 }
 return out
}
export function surveySnap(point,sides,corners,guides,radius){
 const vertices=[...corners];
 for(const [a,b] of sides)vertices.push(a,b);
 const hit=O(point,{corners:vertices,guides,sides,radius});
 if(hit)return hit;
 const edge=E(point,sides,[],radius);
 if(!edge)return null;
 return {point:w(v(edge[0],edge[1],edge[0]),point).point,kind:'line'}
}
export function angleRays(first,second){
 const joint=S(v(...first.edge,first.edge[0]),v(...second.edge,second.edge[0]));
 if(!joint||!Number.isFinite(joint.x+joint.y))return null;
 function ray({edge,at}){
  const far=edge.reduce((a,b)=>r(n(a,joint))>r(n(b,joint))?a:b);
  return r(n(at,joint))<1e-5?far:w(v(...edge,edge[0]),at).point
 }
 const result=[ray(first),joint,ray(second)];
 return result.every(pt=>Number.isFinite(pt.x+pt.y))?result:null
}
export function routeFor(list,last){
 if(last?.kind!=='distance')return [];
 const byId=new Map(list.map(m=>[m.id,m])),seen=new Set(),path=[];
 while(last?.kind==='distance'&&!seen.has(last.id)){
  seen.add(last.id);path.unshift(last);
  const prior=byId.get(last.previous);
  if(!prior||r(n(prior.pts[1],last.pts[0]))>1e-6)break;
  last=prior
 }
 return path
}
export function moveStation(list,id,idx,point){
 const selected=list.find(m=>m.id===id);
 if(!selected)return list;
 const station=idx===0?selected.previous:idx===1?id:null;
 return list.map(m=>{
  const k=m.id===id?idx:station&&m.id===station?1:station&&m.previous===station?0:-1;
  return k<0?m:{...m,pts:m.pts.map((p,j)=>j===k?point:p)}
 })
}
export function cutAcross(pts,outline){
 const dir=i(n(pts[1],pts[0])),range=outline.map(p=>o(n(p,pts[0]),dir));
 if(!range.length||r(n(...pts))<1e-8)return [];
 return [Math.min(...range)-1,Math.max(...range)+1].map(d=>({x:pts[0].x+d*dir.x,y:pts[0].y+d*dir.y}))
}
