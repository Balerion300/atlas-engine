'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const network=require('../src/roads.js'),combine=require('../src/packs.js');
const world=require('../examples/glass-coast/world.js'),ink=require('../examples/glass-coast/style.js');
test('a change of illustration leaves the route and coordinates intact',()=>{
 for(const pack of [ink,{...ink,defaults:{},byPlace:{saltbell:{'*':'seaport'}}}]){
  const atlas=combine(world,pack);
  const places=atlas.ids.map(id=>atlas.resolve(id));
  const graph=network(world.roads,{sites:{'Ridge road':places.map(p=>p.name)},junctions:[],namesBeforeJunction:[],sharedEnds:[]},places);
  const town=atlas.resolve('saltbell');
  assert.equal(town.symbol,pack===ink?'village':'seaport');
  assert.equal(town.x,793);
  const trip=graph.route(graph.sites.get('Reedhaven'),graph.sites.get('Saltbell'));
  assert.equal(atlas.miles(trip.units).toFixed(1),'172.7');
  assert.equal(atlas.resolve('spire-hill').symbol,pack===ink?'tower':'dot')
 }
});
test('date selection respects foundations and alternate artwork',()=>{
 const w=structuredClone(world);w.eras.push('late');w.places[0].available=['late'];
 const a=combine(w,{...ink,byPlace:{saltbell:{late:'city'}}});
 assert.equal(a.resolve(w.places[0].id),null);
 assert.equal(a.resolve('saltbell').symbol,'village');
 assert.equal(a.resolve('saltbell','late').symbol,'city');
 assert.throws(()=>a.resolve('saltbell','missing'));
});
test('reject incompatible art, duplicate IDs and invalid units',()=>{
 assert.throws(()=>combine(world,{...ink,worldVersion:'1.0.1'}));
 assert.throws(()=>combine(world,{...ink,byPlace:{unknown:{'*':'town'}}}));
 assert.throws(()=>combine({...world,places:[...world.places,world.places[0]]},ink));
 assert.throws(()=>combine({...world,milesPerUnit:0},ink));
 assert.throws(()=>combine(world,ink).miles(Infinity));
});
test('crossing roads only connect at recorded junctions',()=>{
 const roads={a:[[0,0],[0,20]],b:[[-10,10],[10,10]]};
 const places=[{name:'A',x:0,y:0},{name:'B',x:10,y:10}];
 for(const junctions of [[],[['a','b']]]){
  const net=network(roads,{sites:{a:['A'],b:['B']},junctions,sharedEnds:[],namesBeforeJunction:[]},places);
  const r=net.route(net.sites.get('A'),net.sites.get('B'));
  if(junctions.length)assert.equal(r.units,20);else assert.equal(r,null)
 }
});
