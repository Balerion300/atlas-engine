'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const Draft=require('../editor/model.js'),travel=require('../src/travel.js');
const {compile}=require('../src/build.cjs'),{materialize}=require('../src/symbol-import.cjs');
const svg=require('../src/svg.cjs'),bundle=require('../scripts/editor.cjs'),reader=require('../editor/export.js');
const sample=require('../examples/glass-coast/build.cjs');
const {ink}=Draft;
const trip=(m,mode,from,to,era)=>{
 const p=travel.create(m.world,{mode,era});p.add(from);p.add(to);return p.trip
};
const snap=(m,k,p)=>{const s=m.snap(k,p,1);assert.ok(s);return {point:s.point,snap:s}};
const pt=(x,y)=>({point:[x,y]});
const blank=()=>Draft.blank({name:'Glasswater',width:500,height:300,scale:1});
function buildKit(){
 const source=fs.readFileSync(path.join(__dirname,'../editor/engine.js'),'utf8').replace(/\r\n/g,'\n');
 assert.equal(source===bundle(),true,'Run node scripts/editor.cjs to refresh the offline editor.');
 return vm.runInNewContext(source+'\nAtlasKit',{TextEncoder,structuredClone})
}
test('offline kit is reproducible and uses the same checked compiler and SVG exporter',()=>{
 const kit=buildKit(),m=Draft.sample(),p=m.pack();
 assert.equal(JSON.stringify(kit.sample()),JSON.stringify(sample()));
 assert.equal(kit.svg(p.world,p.art),svg(p.world,p.art));
 const {data}=kit.compile({maps:[p]}),site=compile({maps:[p]});
 for(const [key,{name,object}] of data)assert.equal(site.data.get(key),'window.'+name+'='+JSON.stringify(object)+';\n');
 assert.ok(reader(kit,p).includes(kit.files.license));
 assert.ok(!reader(kit,p).includes('<script src='))
});
test('a coastline can be the first drawing, without a placeholder place',()=>{
 const m=blank();
 const id=m.add('land',[[0,0],[90,0],[125,60],[55,90]],{smooth:.8});
 assert.equal(m.world.places.length,0);m.check();
 assert.equal(m.byId(id).value.closed,true);
 m.vertex(id,1,'add',[35,12]);m.move(id,[32,16],1);
 assert.ok(m.byId(id).value.points.some(([x,y])=>x===32&&y===16));
 m.vertex(id,1,'remove');assert.equal(m.shapes[id].nodes.length,4);
 const xml=svg(m.world,m.art);
 assert.match(xml,/inkscape:groupmode="layer"/);assert.match(xml,/clipPath id="trim-sheet/);
 assert.equal(Draft.open(m.json()).json(),m.json());
 const untouched=sample();
 assert.ok(untouched.world.placementChecks.length);
 assert.equal(untouched.art.theme.clipSheet,undefined)
});
test('terrain strokes are deterministic, stay editable as groups, and preserve layer order',()=>{
 const m=blank();
 for(const kind of ink.brushes){
  const nodes=[[80,70],[201,80],[250,60]],options={seed:471,size:1.04,radius:28,density:1};
  const a=ink.paint(kind,nodes,options);
  assert.deepEqual(a,ink.paint(kind,nodes,options));
  assert.notDeepEqual(a,ink.paint(kind,nodes,{...options,seed:472}));
  assert.ok(a.every(f=>/^M/.test(f.d)&&!f.d.includes('NaN')));
  const id=m.add(kind,nodes,options);
  assert.equal(m.shapes[id].count,a.length)
 }
 const hidden=m.createLayer('Pine wood','wood');
 m.setLayer('woodland',hidden);
 const d=Draft.open(m.json());
 assert.equal(d.byId('woodland').layer.id,hidden);
 const before=d.byId('mountains').value.d;
 d.move('woodland',[200,102],2);
 const second=d.duplicate('woodland');
 assert.equal(d.byId(second).layer.id,hidden);
 d.remove(second);d.remove('woodland');
 assert.equal(d.layers.find(l=>l.id===hidden).features.length,0);
 assert.equal(d.byId('mountains').value.d,before);
 d.reorder(hidden,-1);assert.equal(d.layers[1].id,hidden);
 d.createLayer('Beacon sites','place');
 assert.equal(d.byId(d.addPlace('tower',[45,87])).value.layer,'layer-beacon-sites');
 d.check()
});
test('a clearing survives save and reopen, locked relief and distant marks stay intact',()=>{
 const m=blank(),wood=m.add('wood',[[35,70],[350,68]],{seed:25,radius:32,size:1,density:1});
 const layer=m.createLayer('High ridges','mountain');
 const peak=m.add('mountain',[[227,69]],{single:true,seed:1,size:.8});
 const sum=id=>{const {shape:s,index:i,layer:l}=m.byId(id);return l.features.slice(i,i+s.count).map(f=>f.d).join('')};
 const ridge=sum(peak),forest=sum(wood);
 m.editor.locked.push(layer);
 assert.equal(m.erase([[225,35],[225,98]],22),1);
 assert.equal(sum(peak),ridge);assert.ok(sum(wood).length<forest.length);
 const again=Draft.open(m.json());assert.deepEqual(again.shapes[wood].cuts,m.shapes[wood].cuts);
 const xml=svg(again.world,again.art);assert.ok(xml.includes('id="art-woodland"'));
 m.shapes[wood].cuts=[];m.refresh(wood);assert.equal(sum(wood),forest);
 m.erase([[20,65],[380,65]],100);assert.ok(!m.shapes[wood]);assert.equal(sum(peak),ridge)
});
test('survey overlays exchange holes and geographic frames without creating journeys',()=>{
 const m=blank(),source=JSON.parse(fs.readFileSync(path.join(__dirname,'../examples/glass-coast/survey.geojson'),'utf8'));
 const id=m.importSurvey('Outer bank',source,{coordinates:'local'});
 const geo=m.exportSurvey(id);assert.equal(geo.atlasCoordinates,'local');
 assert.equal(geo.features[0].geometry.coordinates.length,2);
 const other={type:'FeatureCollection',features:[{type:'Feature',id:'path',properties:{name:'Observation'},
  geometry:{type:'LineString',coordinates:[[0,0],[10,10]]}}]};
 const b=m.importSurvey('Survey track',other,{bbox:[0,0,10,10]});
 const d=Draft.open(m.json());
 assert.deepEqual(d.exportSurvey(b).features[0].geometry,other.features[0].geometry);
 assert.deepEqual(travel.create(d.world).modes,['direct','draw']);
 d.removeLayer(b);d.removeLayer(id);assert.equal(d.layers.length,2)
});
test('the Glass Coast shortcut follows snapped pins even when renamed, moved and deleted',()=>{
 const m=Draft.sample(),between=()=>trip(m,'road','reedhaven','spire-hill').distance;
 const original=between();assert.equal(original.toFixed(2),'47.40');
 assert.equal(Object.values(m.shapes).filter(s=>s.tool==='road').length,1);
 const id=m.draw('road',[snap(m,'road',[159,355]),pt(240,284),snap(m,'road',[340,252])]);
 assert.equal(between().toFixed(2),'42.54');
 m.rename(id,'Light road');
 assert.equal(trip(m,'road','reedhaven','spire-hill').legs[0].sections[0].name,'Light road');
 m.move('spire-hill',[375,315]);
 assert.deepEqual(m.world.roads['Light road'].at(-1),[375,315]);
 assert.deepEqual(m.world.roads['Ridge road'][4],[375,315]);
 assert.equal(m.world.roadRules.connections.length,2);
 m.move(id,[340,252],2);
 assert.equal(between().toFixed(2),'42.54');
 m.remove(id);
 assert.deepEqual(m.world.roadRules.connections,[]);assert.equal(between(),original);
 assert.equal(m.layers.find(l=>l.id==='cargo').features[0].id,undefined);
 m.check()
});
test('only an explicit join permits a road transfer including collinear ends',()=>{
 const m=blank();
 const fort=m.addPlace('castle',[50,100]),quay=m.addPlace('town',[270,100]);
 const a=m.add('road',[[50,100,fort],[125,100]]);
 const b=m.draw('road',[snap(m,'road',[125,100]),snap(m,'road',[270,100])]);
 assert.equal(trip(m,'road',fort,quay).distance,220);
 m.move(a,[118,107],1);assert.deepEqual(m.shapes[b].nodes[0].slice(0,2),[118,107]);
 assert.ok(trip(m,'road',fort,quay).distance>220);
 m.vertex(b,0,'detach');
 assert.throws(()=>trip(m,'road',fort,quay),/No mapped road/);
 const cross=m.addPlace('tower',[120,160]);
 m.add('road',[[120,160,cross],[120,50]]);
 assert.throws(()=>trip(m,'road',fort,cross),/No mapped road/);
 const route=m.draw('road',[snap(m,'road',[120,160]),snap(m,'road',[85,103.6])]);
 assert.ok(trip(m,'road',fort,cross).distance>90);
 m.byId(route).value.available=['survey'];
 m.world.eras.push('winter');m.sync();m.check();
 assert.throws(()=>trip(m,'road',fort,cross,'winter'),/No mapped road/);
 const check=structuredClone(m.world);
 check.roadRules.connections[0].point=[1,1];
 assert.throws(()=>travel.create(check,{mode:'road'}).choices(),/Detached road/)
});
test('tributaries can join inside one reach, in both directions, without shortening the parent',()=>{
 const m=blank(),a=m.addPlace('village',[100,40]),b=m.addPlace('port',[100,280]),c=m.addPlace('town',[60,110]);
 const parent=m.add('river',[[100,40,a],[100,280,b]],{smooth:0});
 const child=m.draw('river',[snap(m,'river',[60,110]),snap(m,'river',[100,110])]);
 const river=()=>m.world.rivers.reaches[child];
 assert.deepEqual(river().joinAt,[100,110]);assert.equal(river().parent,parent);
 assert.equal(trip(m,'river',a,b).distance,240);
 assert.equal(trip(m,'river',c,b).distance,210);
 const reverse=trip(m,'river',a,c);
 assert.equal(reverse.distance,110);
 assert.deepEqual(reverse.legs[0].sections.map(s=>s.upstream),[false,true]);
 m.move(child,[100,130],1);
 assert.deepEqual(river().joinAt,[100,130]);assert.deepEqual(m.world.rivers.reaches[parent].points[1],[100,130]);
 const d=Draft.open(m.json());
 assert.equal(trip(d,'river',c,b).distance,Math.hypot(40,20)+150);
 d.shapes[child].route=false;d.sync();
 assert.ok(!d.world.rivers.reaches[child]);assert.ok(d.byId(child).value.points.length);
 assert.throws(()=>trip(d,'river',c,b),/river/);
 river().joinAt=[101,130];assert.throws(()=>m.check(),/Detached river/)
});
test('the road and river meet a new market, and a sea lane never accumulates stale nodes',()=>{
 const m=blank(),a=m.addPlace('port',[100,200]);
 const r=m.add('road',[[100,200,a],[320,200]]);
 const b=m.addPlace('town',[240,200],{snap:m.snap('place',[240,200],1)});
 assert.equal(trip(m,'road',a,b).distance,140);
 const q=m.add('river',[[240,100],[240,200,b]]);
 assert.deepEqual(m.world.rivers.stops[0].point,[240,200]);
 const sea=m.draw('sea',[snap(m,'sea',[100,200]),pt(170,230),snap(m,'sea',[240,200])],{smooth:0});
 for(let i=0;i<10;i++)m.move(b,[240+i,200+i]);
 assert.deepEqual(m.world.rivers.reaches[q].points.at(-1),[249,209]);
 assert.equal(m.world.sea.nodes.length,3);
 assert.deepEqual(trip(m,'sea',a,b).legs[0].lines[0],m.byId(sea).value.points);
 assert.throws(()=>m.remove(b),/sea lane/);
 m.remove(sea);m.remove(b);m.check();
 assert.equal(m.world.sea.nodes.length,0);
 assert.deepEqual(m.world.roadRules.sites[m.shapes[r].key],[a])
});
test('the symbol bridge registers the same point in canvas and SVG, without keeping unused imports',()=>{
 const m=blank();
 const spec={...Draft.stamps.abbey,name:'Lantern temple',viewBox:[-25,-64,100,80],
  drawing:{...Draft.stamps.abbey.drawing,name:'Lantern temple',anchor:[2,8]}};
 const id=m.addPlace('abbey',[10,10],{spec});
 const {value:{icon:key}}=m.byId(id);
 assert.equal(m.editor.owned.length,1);
 const item=materialize(m.art).symbols[key];
 assert.deepEqual(item.anchor,[.25,.8]);assert.match(item.svg,/translate\(-2 -8\)/);
 assert.match(svg(m.world,m.art),/translate\(-2 -8\)/);
 const {data}=compile({maps:[m]});
 const text=data.get('data/glasswater.art.js');
 assert.match(text,/data:image\/svg\+xml/);assert.doesNotMatch(text,/"drawing":|"svg":/);
 const dup=m.duplicate(id);m.remove(id);assert.ok(m.art.symbols[key]);
 const chosen={key,name:spec.name,...m.art.symbols[key]};
 m.remove(dup);assert.ok(!m.art.symbols[key]);assert.ok(!m.json().includes('Lantern temple'));
 const again=m.addPlace('place',[25,20],{spec:chosen});
 assert.equal(m.art.symbols[m.byId(again).value.icon].drawing.name,'Lantern temple');
 m.check()
});
test('sparse vector layers can be searched and drawn into after opening',()=>{
 const m=blank();m.world.layers.push({id:'coast',name:'Coast'});
 const d=Draft.open(m.json());assert.deepEqual(d.layer('land').features,[]);
 d.add('land',[[50,50],[100,50],[90,90]]);d.check();
 assert.equal(d.layer('land').features.length,1)
});
test('opens the portable starter and rejects unsafe or missing external sources',()=>{
 const data=fs.readFileSync(path.join(__dirname,'../examples/bell-island/map.json'),'utf8');
 const d=Draft.open(data);d.move('bell',[120,195]);d.check();
 assert.deepEqual(d.world.roads['Ridge road'][0],[120,195]);
 for(const change of [
  m=>m.art.sheet='media/sheet.png',m=>m.art.symbols.a={svg:'<svg/>'},
  m=>m.art.symbols.a={drawing:{name:'False',tree:[{tag:'script'}]},viewBox:[0,0,10,10]},
  m=>{const id=m.add('river',[[1,1],[2,2]]);m.shapes[id].key='__proto__'},
  m=>{const id=m.add('wood',[[20,20]]);m.shapes[id].count+=2},
  m=>m.world.layers[0].features[0].style.fill='url(example)',
  m=>m.world.layers[0].geojson={file:'layers/outside.geojson'}
 ]){
  const bad=blank();change(bad);assert.throws(()=>Draft.open(bad.json()))
 }
});
