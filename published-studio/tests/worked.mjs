import assert from 'node:assert/strict';
import {mauja,register,progress} from '../dist/worked.js';
const square=(id,x,w,h=10)=>({id,points:[{x,y:0},{x:x+w,y:0},{x:x+w,y:h},{x,y:h}]});
const parent=square('A',0,10),a=square('B',0,6),b=square('C',6,4);
for(const [plots,total,count] of [[[parent],100,1],[[parent,a,b],100,2],[[a,b],100,2],[[a],60,1],[[b],40,1],[[parent,parent],100,1],[[a,square(3,4,6)],100,2],[[],0,0]]){
 const result=register(plots,null,2);
 assert.equal(result.worked,total*4);
 assert.equal(result.count,count)
}
assert.equal(register([a,b],a.id,1).worked,40);
assert.equal(register([a],null,0).worked,null);
assert.equal(register([a],null,1).rows[0].perimeter,32);
const bad={points:[parent.points[0],parent.points[2],parent.points[1],parent.points[3]],id:'x'};
assert.equal(register([bad],null,1).count,0);
const total=mauja('1','km²');
assert.equal(total.sqm,1000000);
assert.equal(mauja(1,'decimal').sqm,40.468564224);
assert.deepEqual(progress(total,1250000),{remaining:-250000,done:125,left:-25});
assert.equal(progress(null,42),null);
for(const s of ['-2','',0,'NaN','Infinity'])assert.throws(()=>mauja(s,'decimal'));
const original=mauja('22.0000001234567','decimal');
assert.deepEqual(JSON.parse(JSON.stringify(original)),original);
console.log('Worked plots, geometry union, limits, units, persistence and progress passed')
