import {targets,nearest,constrain} from '../dist/cad.js'
import assert from 'node:assert/strict'
const a={x:1,y:1},b={x:101,y:1},pts=targets([{type:'line',points:[a,b]}]);
assert.equal(nearest([pts],{x:50,y:0},3,'Both').kind,'Midpoint')
assert.equal(nearest([pts],{x:50,y:0},3,'Endpoint'),null)
const settings={anchor:a,ortho:true,value:'10',unit:.3048,scale:.1,snap:'Both',lists:[pts],radius:4}
const go=(p,options={})=>constrain(p,p,{...settings,...options})
assert(Math.abs(go({x:50,y:2}).x-31.48)<1e-9)
assert.equal(go({x:50,y:2}).y,1)
assert.equal(go({x:100,y:1},{value:''}).x,101)
assert.equal(go({x:53,y:1},{value:''}).x,51)
assert.equal(go({x:2,y:102}).x,1)
assert.throws(()=>go(b,{scale:0}))
assert.throws(()=>go(a))
assert.equal(go({x:50,y:1},{anchor:null}).kind,'Midpoint')
console.log('Ortho, units, exact distances, endpoint, midpoint and scale checks passed')
