'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const path=require('node:path'),fs=require('node:fs'),os=require('node:os');
const build=require('../src/build.cjs'),combine=require('../src/packs.js');
const sheet=require('../src/svg.cjs'),demo=require('../examples/glass-coast/build.cjs');
const travel=require('../src/travel.js');
test('correction drafts accept one plain mailbox and reject recipient or header injection',()=>{
 const volume=demo(),{world}=volume;
 const email='atlas+feedback@example.invalid';
 for(const correction of [false,{url:'https://example.invalid/feedback'},{email}]){
  world.correction=correction;
  assert.doesNotThrow(()=>build.compile({maps:[volume]}))
 }
 for(const value of [null,'',[email],'mailto:'+email,email+','+email,email+'?cc='+email,
  email+'\r\nBcc: '+email,'a..b@example.invalid','a%0Ab@example.invalid','a@-example.invalid']){
  world.correction={email:value};
  assert.throws(()=>build.compile({maps:[volume]}),/world\.correction\.email/)
 }
});
test('unscaled world and art-only ornament remain independent',()=>{
 const {world,art}=demo();
 world.milesPerUnit=null;
 const ids=world.layers.map(l=>l.id);
 art.layers=[{id:'rose',features:[{x:120,y:25,r:20}]}];
 art.layerOrder=['rose',...ids];art.layerStyles={[ids[0]]:{opacity:.12}};
 const volume=combine(world,art);
 assert.equal(volume.layers[0].id,'rose');
 assert.equal(volume.layers[1].style.opacity,.12);
 assert.notEqual(world.layers[0].style?.opacity,.12);
 assert.throws(()=>volume.miles(40),/calibrated/);
 const route=travel.create(world);route.add('reedhaven');route.add('spire-hill');
 assert.equal(route.trip.unit,'map units');assert.equal(route.trip.days,null);
 assert.throws(()=>combine(world,{...art,layerOrder:ids}),/order/);
 assert.throws(()=>combine(world,{...art,layers:[world.layers[0]]}),/duplicate layer/)
});
test('a regional plate clips at page edges while retaining original coordinates',()=>{
 const {world,art}=demo();
 world.views=[{id:'west',name:'Western shore',bounds:[50,250,230,200]}];
 const svg=sheet(world,art,{region:'west',scale:2});
 assert.match(svg,/viewBox="50 250 230 200"/);
 assert.match(svg,/point-reedhaven/);
 assert.doesNotMatch(svg,/point-saltbell/);
 assert.throws(()=>sheet(world,art,{region:'absent'}),/Unknown region/)
});
test('compile two volumes to one local reader, reject invalid references before writing',t=>{
 const outDir=fs.mkdtempSync(path.join(os.tmpdir(),'atlas-catalog-'));
 t.after(()=>{
  assert.equal(path.dirname(outDir),os.tmpdir());assert.match(path.basename(outDir),/^atlas-catalog-\w+$/);
  assert(!fs.lstatSync(outDir).isSymbolicLink());
  fs.rmSync(outDir,{recursive:true,maxRetries:3})
 });
 const a=demo(),b=demo();
 assert.throws(()=>build({maps:[a,a],outDir}),/duplicate volume/);
 b.world.id=b.art.world='other';
 b.world.roadRules.sites.bad=['bogus'];
 assert.throws(()=>build({maps:[a,b],outDir}),/road reference/);
 assert.equal(fs.readdirSync(outDir).length,0);
 delete b.world.roadRules.sites.bad;
 const c=build({maps:[a,b],outDir});
 assert.equal(c.maps.length,2);
 for(const m of c.maps){
  assert.match(fs.readFileSync(path.join(outDir,m.world),'utf8'),/^window\.atlasWorld=/);
  assert.match(fs.readFileSync(path.join(outDir,m.art),'utf8'),/^window\.atlasArt=/)
 }
 const html=fs.readFileSync(path.join(outDir,'index.html'),'utf8');
 for(const [,file] of html.matchAll(/(?:src|href)="([^"]+)"/g))assert.ok(fs.existsSync(path.join(outDir,file)),file)
});
