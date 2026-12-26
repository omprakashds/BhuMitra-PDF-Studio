import assert from 'node:assert/strict';
import {sheetDistance,parallel,polygonOffset,sideOf,inside,createOffset,closestEdge} from '../dist/pdf-offset.js';
import {renderer,area,length,updateVectors,commitVertex} from '../dist/pdf-objects.js';
const near=(a,b)=>assert(Math.abs(a-b)<1e-7,a+' vs '+b);
const xy=(x,y)=>({x,y});
const box=[xy(0,0),xy(100,0),xy(100,60),xy(0,60)];
near(sheetDistance('१०',.3048,.1),30.48);
near(sheetDistance('1,5',1,.5),3);
for(const v of ['','-1','0','NaN','Infinity','2ft'])assert.throws(()=>sheetDistance(v,1,1));
assert.throws(()=>sheetDistance('2',1,0));
for(const pts of [box,box.slice().reverse()]){
 const a=polygonOffset(pts,5,false),b=polygonOffset(pts,5,true);
 near(area(a),4500);near(area(b),7700);near(area(pts),6000);
 assert(inside(pts,a[0]));assert(!inside(pts,b[0]));
 for(const v of [30,35,60,1000])assert.throws(()=>polygonOffset(pts,v,false))
}
const concave=[xy(0,0),xy(10,0),xy(10,5),xy(5,5),xy(5,10),xy(0,10)];
near(area(polygonOffset(concave,1,false)),39);
near(area(polygonOffset(concave,1,true)),119);
const edge=[xy(1,2),xy(4,6)];
for(const side of [-1,1]){
 const pts=parallel(edge,10,side);
 near(length(...pts),5);near(length(pts[0],edge[0]),10);
 near((pts[0].x-1)*3+(pts[0].y-2)*4,0);assert.equal(sideOf(edge,pts[0]),side)
}
assert.equal(closestEdge({closed:true,points:box},xy(99,40)),1);
globalThis.Path2D=class {moveTo(){}lineTo(){}closePath(){}};
const m={a:0,b:2,c:-2,d:0,e:100,f:10,inverse:()=>({a:0,b:-.5,c:.5,d:0,e:-5,f:50})};
const ctx={getTransform:()=>m,save(){},restore(){},setLineDash(){},stroke(){}};
const g={ctx,current:{lineWidth:1},markedContentStack:[{bmLayer:{id:'parcels'}}]};
const src=[0,0,0,1,10,0,1,10,10,1,0,10,4];
function render(changes){
 const list=[];renderer(JSON.parse(JSON.stringify(changes)),list).path(12,g,src,false);return list
}
const [original]=render({}),copy=polygonOffset(original.points,2,false);
const changes=createOffset({},original,copy,true,'copy/a');
const [placed,unchanged]=render(changes);
near(area(placed.points),256);near(area(unchanged.points),400);
const twice=createOffset(changes,placed,parallel(placed.points,1,1),false,'copy/b');
assert.equal(render(twice).length,3);
const out=updateVectors(new Float32Array([1,2,3,4,1]),[placed]);assert.equal(out.length,25);
commitVertex(twice,placed,0,xy(99,9));
assert.equal(render(twice)[0].points[0].x,99);
g.markedContentStack[0].bmLayer.id='other';assert.equal(render(twice).length,1);
console.log('PDF offset distance, both directions, concave plots, collapse, transform, copies, reload and layer isolation passed');
