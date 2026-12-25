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
 p.setPace('boat',32,8);
 assert.deepEqual(p.trip.legs[0].sections.map(s=>s.days),[.5,2]);
 assert.equal(p.trip.days,3);assert.equal(p.trip.distance,42);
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
test('a short transfer cannot replace through mileage or add displaced artwork to an approach',()=>{
 const w=sample();
 w.roadRules.local={stops:['b','e'],roads:['ridge','remote'],name:'Harbour',warning:'Local crossing excluded.'};
 w.places.push({id:'g',name:'Far end',x:2,y:18});
 w.roadRules.sites.remote.push('g');
 const p=Travel.create(w,{mode:'road'});
 for(const [a,b,miles] of [['a','e',28],['e','a',28],['a','g',40],['g','a',40]]){
  p.clear();p.add(a);p.add(b);
  assert.equal(p.trip.distance,miles);assert.equal(p.trip.excluded,0);
  for(const s of [Travel.svg(p.trip),Travel.text(p.trip)]){
   assert.doesNotMatch(s,/Local transfer/);assert.match(s,new RegExp(miles+' mi'))
  }
 }
 p.clear();p.add('b');p.add('e');assert.match(Travel.text(p.trip),/Local transfer/);
 p.clear();p.setMode('sea');w.sea.ports[0].approach='b';w.sea.paths['a|c']=[0,1,2,3];
 p.add('a');p.add('c');assert.equal(p.trip.excluded,0)
});
test('large omitted approaches label all summaries and suppress a false full-trip time',()=>{
 const w=sample();w.places[1].x=16;w.places[1].y=0;
 const p=Travel.create(w,{mode:'road'});p.add('a');p.add('b');
 assert.equal(p.trip.distance,12);assert.equal(p.trip.excluded,20);
 for(const s of [Travel.svg(p.trip),Travel.text(p.trip)]){
  assert.match(s,/Mapped portion only.*20 mi excluded/);assert.doesNotMatch(s,/\d days/)
 }
});
test('bounds apply to hand-drawn interiors, imported points and raw taps before snapping',()=>{
 const w=sample();w.bounds=[-1,-1,22,18];w.places[1].measurePoint=[3,4];
 const p=Travel.create(w);p.add('a');p.add('b');assert.equal(p.trip.distance,10);
 assert.deepEqual(p.trip.legs[0].lines[0],[[0,0],[6,8]]);
 assert.throws(()=>p.add([-2,1]),/inside the map/);
 assert.throws(()=>p.draw([[6,8],[-1,-2],[6,10]]),/inside the map/);
 const r=p.record();r.stops[1]={point:[2,19],mode:'direct',method:'foot',rate:18};
 assert.throws(()=>p.load(r),/inside the map/);
 p.setMode('road');assert.throws(()=>p.add([3,-2],8),/inside the map/);
 assert.equal(p.trip.distance,10);
 p.clear();p.add('a');p.setMode('direct');p.add('d');p.setEra('first');
 assert.throws(()=>Travel.text(p.trip),/unavailable/)
});

test('Glass Coast restricts a reconstructed road by date across snaps, connections and saved trips',()=>{
 const base=require('../examples/glass-coast/world.js')
 const w={...base,eras:['early','survey'],roadRules:{sites:{'Ridge road':base.places.map(p=>p.id)},
  available:{'Ridge road':['survey']},notes:{'Ridge road':'Reconstructed course.'}}}
 const p=Travel.create(w,{mode:'road'})
 p.add('reedhaven');p.add('spire-hill')
 assert.match(p.trip.legs[0].note,/Reconstructed course/)
 const saved=p.record('Ridge')
 p.setEra('early')
 assert.equal(p.trip.valid,false)
 p.clear()
 assert.deepEqual(p.choices(),[])
 assert.throws(()=>p.add([159,355],1),/mapped route/)
 assert.throws(()=>p.add('reedhaven'),/mapped road/)
 p.load(saved)
 assert.equal(p.trip.era,'survey')
 assert.ok(p.trip.valid)
 assert.throws(()=>Travel.create({...w,roadRules:{available:{unknown:['survey']}}}),/Unknown road/)
})
