'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const Travel=require('../src/travel.js');
const sample=()=>({
 id:'sample',version:'1.0.0',eras:['first','last'],defaultEra:'last',milesPerUnit:2,
 places:[
  {id:'a',name:'Dock',x:0,y:0},{id:'b',name:'Dock',x:6,y:8},
  {id:'c',name:'Quay',x:20,y:8},{id:'d',name:'Hill',x:6,y:16,available:['last']},
  {id:'e',name:'Dale',x:2,y:12},{id:'f',name:'Outlet',x:6,y:0}
 ],
 roads:{ridge:[[0,0],[6,0],[6,8]],remote:[[2,12],[2,18]]},
 roadRules:{sites:{ridge:['a','b'],remote:['e']}},
 sea:{ports:[{id:'a'},{id:'b'},{id:'c'}],nodes:[[6,8],[6,11],[20,11],[20,8]],paths:{'b|c':[0,1,2,3]}},
 rivers:{reaches:{
  main:{points:[[6,8],[6,0]]},hill:{points:[[6,16],[6,8]],parent:'main'},
  side:{points:[[2,12],[2,8],[6,8]],parent:'main'}
 },stops:[
  {id:'b',reach:'main',point:[6,8]},{id:'d',reach:'hill',point:[6,16]},
  {id:'e',reach:'side',point:[2,12]},{id:'f',reach:'main',point:[6,0]},
  {id:'mark',name:'Bend',reach:'side',point:[2,8],mark:true}
 ]}
});
test('stable IDs, crossing rules, per-leg speeds, preserved bends and omitted approaches',()=>{
 const p=Travel.create(sample(),{mode:'road'});p.setPace('horse',28);p.add('a');p.add('b');
 assert.equal(p.trip.distance,28);assert.equal(p.trip.days,1);
 assert.deepEqual(p.trip.legs[0].lines,[[[0,0],[6,0],[6,8]]]);
 assert.throws(()=>p.add('e'),/No mapped road/);
 p.setMode('sea');p.setPace('ship',20);p.add('c');
 assert.equal(p.trip.distance,68);assert.equal(p.trip.days,3);
 assert.throws(()=>p.add('a'),/No mapped sailing/);
 assert.equal(p.trip.stops.length,3);p.add('b');
 assert.deepEqual(p.trip.legs[2].lines[0],p.trip.legs[1].lines[0].slice().reverse());
 p.setMode('road');p.add([3,1],1.5);
 assert.equal(p.trip.distance,130);assert.deepEqual(p.trip.stops.at(-1).point,[3,0]);
 assert.throws(()=>p.add([99,99],1));assert.equal(p.trip.distance,130)
});
test('river routes reverse only after the actual confluence and handle in-reach points',()=>{
 const p=Travel.create(sample(),{mode:'river'});p.setPace('boat',16,4);
 p.add('d');p.add('e');
 assert.equal(p.trip.distance,32);assert.equal(p.trip.days,5);
 assert.deepEqual(p.trip.legs[0].sections.map(s=>s.upstream),[false,true]);
 p.add('mark');assert.equal(p.trip.distance,40);
 p.add([2.5,9],0.7);assert.equal(p.trip.distance,42);assert.equal(p.trip.days,6);
 const bad=sample();bad.rivers.reaches.main.parent='hill';
 assert.throws(()=>Travel.create(bad),/confluence/)
});
test('drawn and straight measurements preserve unscaled geometry and report no days',()=>{
 const w=sample();w.milesPerUnit=null;delete w.sea;delete w.rivers;delete w.roadRules;delete w.roads;
 const p=Travel.create(w);
 assert.deepEqual(p.modes,['direct','draw']);assert.throws(()=>p.setMode('road'));
 p.add('a');p.add('b');assert.equal(p.trip.distance,10);
 p.draw([[6,8],[6,10],[9,10]]);assert.equal(p.trip.distance,15);
 assert.equal(p.trip.days,null);assert.equal(p.trip.unit,'map units');assert.doesNotMatch(Travel.text(p.trip),/day/);
 assert.throws(()=>p.draw([[0,1],[Infinity,0]]));assert.equal(p.trip.distance,15);
 p.undo();assert.equal(p.trip.distance,10);p.clear();assert.deepEqual(p.trip.stops,[])
});
test('dates invalidate unavailable points without inventing substitutes, storage recalculates geometry',()=>{
 const db=new Map(),storage={getItem:k=>db.get(k),setItem:(k,v)=>db.set(k,v)};
 const world=sample(),p=Travel.create(world,{storage});
 p.add('a');p.add('d');p.setEra('first');assert.equal(p.trip.valid,false);assert.equal(p.trip.legs.length,0);
 p.undo();assert.equal(p.trip.valid,true);assert.throws(()=>p.add('d'));
 p.add('b');p.save('Trip');assert.deepEqual(p.saved(),['Trip']);assert.throws(()=>p.save('Trip'));
 const changed=[],other=Travel.create({...world,milesPerUnit:3},{storage,onEra:d=>changed.push(d)});
 other.open('Trip');assert.equal(other.trip.distance,30);assert.deepEqual(changed,['first']);
 const r=other.record();assert.equal(r.stops[0].id,'a');assert(!('point' in r.stops[0]));
 r.stops[1].rate=0;assert.throws(()=>other.load(r));assert.equal(other.trip.distance,30);
 assert.throws(()=>other.load({...r,world:'another'}));
 assert.throws(()=>other.setPace('horse',NaN));
 other.clear();other.load(JSON.stringify(p.record()));assert.equal(other.trip.distance,30)
});
test('text distances apply to named points alone and printable sketches escape labels',()=>{
 const w=sample();w.places[0].name='A & <B>';
 w.directDistances=[{stops:['a','b'],miles:7,note:'Recorded distance.'}];
 const p=Travel.create(w);p.add('a');p.add('b');
 assert.equal(p.trip.distance,7);assert.match(Travel.text(p.trip),/Recorded distance/);
 const svg=Travel.svg(p.trip);assert.match(svg,/A &amp; &lt;B&gt;/);
 assert.doesNotMatch(svg,/<script|<image|NaN|undefined/);
 p.clear();p.draw([[0,0],[6,8]]);assert.equal(p.trip.distance,20)
});
