'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const demo=require('../examples/glass-coast/build.cjs');
const {compile}=require('../src/build.cjs');
const {validatePlacement}=require('../src/placement.cjs');

test('Glass Coast surveys run at compile time and stay out of the reader',()=>{
 const sample=demo(),before=structuredClone(sample.world);
 const {data}=compile({maps:[sample]});
 assert.doesNotMatch(data.get('data/glass-coast.world.js'),/placementChecks/);
 assert.deepEqual(sample.world,before);
 for(const [target,reason] of [
  ['reedhaven',/reedhaven to spire-hill measured .* miles/],
  ['brook',/spire-hill to brook measured .* units/],
  ['highmere',/highmere to ridge-road measured .* units/]
 ]){
  const volume=demo(),{world}=volume;
  const place=world.places.find(p=>p.id===target);
  if(place)place.x+=12;
  else world.layers.find(l=>l.id==='streams').features.find(f=>f.id===target).points=[[0,0],[1,1]];
  assert.throws(()=>compile({maps:[volume]}),reason);
 }
});

const check={from:'pin',feature:'channel',distance:3,unit:'units'};
function survey(points=[[-4,-3],[4,-3]]){
 return {places:[{id:'pin',x:0,y:0,measurePoint:[0,20],offset:[-12,9]},{id:'fort',x:-3,y:4}],
  layers:[{id:'water',features:[{id:'channel',points}]}],milesPerUnit:null,placementChecks:[{...check}]};
}

test('checks measure the pin against whole segments, bends, endpoints and closing edges',()=>{
 validatePlacement(survey());
 validatePlacement(survey([[0,-8],[0,-3],[0,-3],{x:8,y:-3}]));
 validatePlacement(survey([[3,-4],[3,4],[12,7]]));
 const w=survey([[-4,3],[-4,7],[4,7],[4,3]]);
 assert.throws(()=>validatePlacement(w),/measured 5, expected 3 ± 0 units/);
 w.layers[0].features[0].closed=true;
 validatePlacement(w);
 w.layers[0].features[0].points=[[-4,-3],[-4,7],[4,7],[4,-3]];
 w.layers[0].features[0].holes=[[[-2,-1],[2,-1],[0,2]]];
 w.placementChecks[0].distance=1;
 validatePlacement(w);
 const onLine=survey([[-15,-15],[7,7]]);
 onLine.placementChecks[0].distance=0;
 validatePlacement(onLine);
});

test('units and tolerances are explicit, inclusive and independent of journey geometry',()=>{
 const w=survey();
 const pair={from:'pin',to:'fort',distance:1.1,tolerance:0.1,unit:'miles'};
 w.placementChecks.push(pair);
 assert.throws(()=>validatePlacement(w),/placementChecks\[1\].*milesPerUnit/);
 w.milesPerUnit=.2;
 validatePlacement(w);
 pair.tolerance=.099;
 assert.throws(()=>validatePlacement(w),/pin to fort measured 1, expected 1.1 ± 0.099 miles/);
 delete w.placementChecks;
 validatePlacement(w);
});

test('invalid checks stop with the offending input index',()=>{
 const w=survey();
 assert.throws(()=>validatePlacement({...w,placementChecks:check}),/must be an array/);
 for(const bad of [null,[],{},{...check,from:'missing'},{...check,feature:'missing'},
  {...check,feature:null},{...check,to:'fort'},{...check,tolerence:1},{...check,unit:'pixels'},
  {...check,distance:Infinity},{...check,distance:-1},{...check,tolerance:'0'},{...check,tolerance:-1}]){
  assert.throws(()=>validatePlacement({...w,placementChecks:[check,bad]}),/placementChecks\[1\]/);
 }
 for(const points of [[],[[1,2]],[[2,2],[2,2]],[[1,2],[NaN,3]],[[1,2],null]]){
  assert.throws(()=>validatePlacement(survey(points)),/points? in channel/);
 }
 const path=survey();
 path.layers[0].features[0].d='M0 0 L1 1';
 assert.throws(()=>validatePlacement(path),/points feature/);
 w.layers[0].features.push({id:'channel',points:[[0,-3],[1,-3]]});
 assert.throws(()=>validatePlacement(w),/ambiguous feature channel/);
});
