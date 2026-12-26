import assert from 'node:assert/strict';
import {areaValue} from '../dist/area-scale.js'
import {transform} from '../dist/modify.js'
import {area} from '../dist/pdf-objects.js'
const box={type:'line',closed:true,points:[{x:0,y:0},{x:10,y:0},{x:10,y:10},{x:0,y:10}]};
const test=(op,extra={})=>transform(box,[],op,{edge:0,vertex:0,dx:5,dy:3,pivot:'Centre',angle:90,count:3,...extra}).paths;
assert.equal(areaValue('१,२५०.५'),1250.5)
assert.equal(areaValue('0'),0)
assert.equal(areaValue('5.6.7'),0)
for(const op of ['Move','Rotate','Mirror','Copy','Polar array','Linear array'])assert(Math.abs(area(test(op)[0])-100)<1e-6)
assert.equal(test('Polar array').length,3)
assert.equal(area(test('Scale',{factor:2})[0]),400)
assert.equal(test('Lengthen',{delta:3})[0][1].x,13)
assert.equal(test('Set edge length',{distance:8})[0][1].x,8)
assert.equal(test('Shift edge')[0][1].y,-3)
assert.equal(test('Stretch vertex')[0][0].x,5)
const seg={type:'line',points:[{x:0,y:0},{x:10,y:0}]};
for(const x of [5,14]){
 const guide={type:'line',points:[{x,y:-1},{x,y:1}]};
 assert.equal(transform(seg,[guide],x<10?'Trim':'Extend',{edge:0,vertex:1}).paths[0][1].x,x)
}
console.log('CAD geometry and recorded area checks passed')
