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

test('a speed edit retimes every matching leg in a mixed journey and leaves the saved version alone',()=>{
 const {world}=pack(),db=new Map(),storage={getItem:k=>db.get(k),setItem:(k,v)=>db.set(k,v)};
 const changes=[],p=Travel.create(world,{mode:'road',storage,onChange:t=>changes.push(t)});
 p.add('reedhaven');p.add('saltbell');
 p.setMode('sea');p.add('reedhaven');
 p.setMode('direct');p.add('spire-hill');
 const [x,y]=p.trip.stops.at(-1).point;
 p.draw([[x,y],[x,y+20]]);
 p.setPace('horse',35);p.add('highmere');
 p.save('Survey');
 const old=p.trip,n=changes.length;
 p.setPace('foot',36);
 assert.equal(changes.length,n+1);
 assert.deepEqual(changes.at(-1),p.trip);
 assert.equal(p.trip.distance,old.distance);
 assert.equal(p.trip.excluded,old.excluded);
 assert.deepEqual(p.trip.stops,old.stops);
 p.trip.legs.forEach((l,i)=>assert.equal(l.lines,old.legs[i].lines));
 assert.deepEqual(p.trip.legs.map(l=>l.days),old.legs.map(l=>l.method==='foot'?l.days/2:l.days));
 assert.equal(p.trip.days,p.trip.legs.reduce((s,l)=>s+l.days,0));
 assert.match(Travel.text(p.trip),/172\.7 mi · 4\.8 days/);
 p.setMode('sea');p.setPace('ship',50);
 assert.equal(p.trip.legs[1].days,old.legs[1].days*2);
 assert.equal(p.trip.title,'Survey');
 assert.match(Travel.svg(p.trip),/405 mi · 10\.2 days/);
 const edited=p.record();
 p.open('Survey');
 assert.deepEqual(p.trip,old);
 p.load(JSON.stringify(edited));
 assert.deepEqual(p.pace,{mode:'direct',method:'horse',rate:35});
 assert.equal(p.defaults.ship,50);assert.equal(p.defaults.foot,36);
 p.undo();assert.deepEqual(p.record().stops,edited.stops.slice(0,-1));
 p.setPace('foot',36);p.add('highmere');
 assert.equal(p.trip.legs.at(-1).rate,36)
});

test('changing one direction preserves the other river rates on loaded journeys',()=>{
 const p=Travel.create(pack().world,{mode:'river'});
 for(const id of ['spring','mouth','spring','mouth'])p.add(id);
 const record=p.record();
 record.stops[1].rate=20;
 p.setMode('road');p.load(record);
 assert.deepEqual(p.pace,{mode:'river',method:'boat',rate:40,up:9});
 const before=p.trip;
 p.setPace('boat',40,18);
 assert.deepEqual(p.trip.legs.map(l=>l.rate),[20,40,40]);
 assert.deepEqual(p.trip.legs.map(l=>l.days),before.legs.map(l=>l.days/(l.sections[0].upstream?2:1)));
 p.setPace('boat',80,18);
 assert.deepEqual(p.record().stops.slice(1).map(s=>[s.rate,s.up]),[[80,18],[80,18],[80,18]]);
 for(const l of p.trip.legs)assert.equal(l.days,l.distance/(l.sections[0].upstream?18:80));
 assert.equal(p.trip.days,p.trip.legs.reduce((s,l)=>s+l.days,0));
 const valid=p.record(),pace=p.pace;
 for(const [daily,up] of [[0,18],[40,NaN],[40,-1],[Number.MIN_VALUE,18]]){
  assert.throws(()=>p.setPace('boat',daily,up));
  assert.deepEqual(p.record(),valid);
  assert.deepEqual(p.pace,pace)
 }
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
 const draft=api.draft();
 draft.record.stops[1].rate=12;
 draft.pace.rate=24;
 api.restoreDraft(draft,'survey');
 assert.deepEqual(api.draft(),draft);
 assert.deepEqual(api.trip.legs.map(l=>l.rate),[12,18]);
 elements.method.value='horse';elements.method.onchange();
 elements.method.value='foot';elements.method.onchange();
 api.add('highmere');
 assert.deepEqual(api.trip.legs.map(l=>l.rate),[12,18,24]);
 elements.rate.value=30;elements.rate.oninput();
 assert.deepEqual(api.trip.legs.map(l=>l.rate),[30,30,30]);
 api.setPace('foot',24,undefined,{nextOnly:true});
 api.add('reedhaven');
 assert.deepEqual(api.trip.legs.map(l=>l.rate),[30,30,30,24]);
 api.destroy()
});
