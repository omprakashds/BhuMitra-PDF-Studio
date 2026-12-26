import {union} from '../dist/plot-union.js';
import {area} from '../dist/pdf-objects.js';
import {guarded} from '../dist/plot-tools.js';
import assert from 'node:assert/strict';
const box=(x,y,w,h)=>[{x,y},{x:x+w,y},{x:x+w,y:y+h},{x,y:y+h}];
const a=box(250,250,850,2200),b=box(1100,250,850,2200);
assert.equal(area(union([a,b])),3740000);
assert.equal(area(union([a,b.slice().reverse()])),3740000);
assert.equal(area(union([a,box(1100,300,100,100)])),1880000);
assert.equal(area(union([a,box(1080,300,100,100)])),1878000);
assert.equal(area(union([a,a])),1870000);
assert.equal(area(union([a,b,box(1950,250,850,2200)])),5610000);
assert.equal(union([a,box(0,0,1,1)]).length,0);
assert.equal(union([a,box(1100,2450,10,10)]).length,0);
const prior={doc:{plots:[{id:1,points:a,locked:true},{id:2,points:b}]}};
assert.equal(guarded(prior,{doc:{plots:[{id:3,points:union([a,b])}]}}),prior);
console.log('Shared boundaries, partial sides, overlap, duplicate, disconnected, corner-only and lock tests passed')
