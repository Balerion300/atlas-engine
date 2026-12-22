'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const pack=require('../examples/glass-coast/build.cjs');
const combine=require('../src/packs.js');
const Travel=require('../src/travel.js');

test('a dated closure removes the named landing and invalidates a saved voyage until it reopens',()=>{
 const {world}=pack();
 world.eras.push('storm');
 const port=world.places.find(p=>p.id==='reedhaven');
 port.dates={storm:{route:false}};
 const p=Travel.create(world,{mode:'sea'});
 p.add('reedhaven');p.add('saltbell');
 const miles=p.trip.distance;
 p.setEra('storm');
 assert.equal(p.trip.valid,false);
 assert(!p.choices().some(q=>q.id==='reedhaven'));
 assert.throws(()=>p.add('reedhaven'),/unavailable/);
 p.setEra('survey');
 assert(p.trip.valid);assert.equal(p.trip.distance,miles);
 port.route=false;port.dates.storm.route=true;
 const reopened=Travel.create(world,{mode:'sea',era:'storm'});
 assert(reopened.choices().some(q=>q.id==='reedhaven'));
});

test('portable map preserves the original study and uses its route geometry',()=>{
 const {world,art}=pack(),atlas=combine(world,art);
 assert.deepEqual(pack(),{world,art});
 assert.equal(atlas.ids.length,4);
 for(const id of atlas.ids)assert.equal(art.symbols[atlas.resolve(id).symbol].length,2);
 const p=Travel.create(world,{mode:'road'}),layer=id=>world.layers.find(l=>l.id===id).features[0];
 assert.deepEqual(p.choices().map(o=>o.id).sort(),[...atlas.ids].sort());
 p.add('reedhaven');p.add('saltbell');
 assert.match(Travel.text(p.trip),/172\.7 mi/);
 assert.deepEqual(p.trip.legs[0].lines[0],layer('roads').points);
 p.setMode('sea');p.add('reedhaven');
 assert.deepEqual(p.trip.legs[1].lines[0],[...layer('passages').points].reverse());
 assert.match(p.trip.legs[1].note,/excluded/);
 p.clear();p.setMode('river');p.add('spring');p.add('mouth');
 assert.deepEqual(p.trip.legs[0].lines[0],layer('streams').points);
 p.add('spring');
 assert.ok(p.trip.legs[1].days>p.trip.legs[0].days)
});

test('mounted controls add stops and drawn legs without reentering themselves',t=>{
 const elements={};
 function element(){
  return {setAttribute(){},append(){},remove(){},replaceChildren(){},
   querySelectorAll(selector){
    if(selector!=='[data-key]')return [];
    return [...this.innerHTML.matchAll(/data-key="(\w+)"/g)].map(([,key])=>
     elements[key]={dataset:{key},...element(),get valueAsNumber(){return Number(this.value)}})
   }}
 }
 t.after(()=>{delete global.document;delete global.Option});
 global.document={createElement:element};
 global.Option=class {};
 const api=Travel.mount(element(),pack().world,{storage:{getItem:()=>null}});
 api.setMode('road');
 elements.stop.value='reedhaven';elements.add.onclick();
 assert.equal(api.add('saltbell'),true);
 assert.match(elements.total.textContent,/172\.7 mi/);
 api.setMode('draw');assert.equal(api.draw([[793,405],[793,400]]),true);
 assert.equal(api.trip.legs[1].distance,1);
 api.destroy()
});
