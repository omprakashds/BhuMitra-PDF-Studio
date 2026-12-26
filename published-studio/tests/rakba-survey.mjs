import assert from 'node:assert/strict';
import {assign,draft} from '../dist/rakba-survey.js';
import {y as divide,b as shapes,x as lines} from '../dist/_next/static/chunks/SurveyTools-B-7dt9Qu.js';
const p=(x,y)=>({x,y}),ring=[p(0,0),p(100,0),p(100,100),p(0,100)],rows=[{ss:5,target:60,label:p(70,20)},{ss:2,target:40,label:p(10,20)}],g={ring,rows};
for(const x of [divide(ring,[p(40,10),p(40,90)]),lines(ring,[[p(40,-5),p(40,105)]]),shapes(ring, [ [p(-5,-5),p(40,-5),p(40,105),p(-5,105)] ])]){
 const ids=assign(g,x.pieces),result=draft(g,x.pieces,ids,.01);
 assert.equal(result.ok,true);assert.equal(result.stats[0].actual,60);
 assert.throws(()=>draft(g,x.pieces,[0,0],.01));
 assert.throws(()=>draft(g,x.pieces,ids,.02));
 assert.throws(()=>draft(g,x.pieces.slice(1),ids,.01))
}
console.log('Batwara assignment, geometry and approval guards passed')
import {rank} from '../dist/rakba-survey.js';
const bad=divide(ring,[p(0,50),p(100,50)]),good=divide(ring,[p(40,0),p(40,100)]);
assert.equal(rank(g,.01,[{result:bad},{result:good}])[0].result,good);
