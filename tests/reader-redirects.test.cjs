'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const build=require('../src/build.cjs'),demo=require('../examples/glass-coast/build.cjs');

function volumes(){
 const coast=demo(),second=demo();
 coast.world.eras.push('late');
 coast.world.places.find(p=>p.id==='reedhaven').dates={late:{name:'New Reedhaven'}};
 Object.assign(coast.world.redirects,{'first-stream':'brook','upper-lands':'hills'});
 second.world.id=second.art.world='inland';
 second.world.name='The Ridge';
 second.world.redirects={'report-quay':'spire-hill','old-rumour':'rumour'};
 second.world.notes=[{id:'rumour',name:'A lost lookout',unplaced:true}];
 second.world.eras.push('early');
 second.world.places.find(p=>p.id==='spire-hill').available=['survey'];
 return [coast,second]
}

test('retired links stay within the volume and add no search entries',()=>{
 const {catalog,data}=build.compile({maps:volumes()});
 assert.equal(JSON.stringify(catalog).includes('report-quay'),false);
 for(const [map,target] of [['glass-coast','reedhaven'],['inland','spire-hill']]){
  assert(data.get('data/'+map+'.world.js').includes('"report-quay":"'+target+'"'));
  assert.equal(catalog.maps.find(m=>m.id===map).search.filter(([id])=>id===target).length,1)
 }
});

const channel=process.env.ATLAS_TEST_BROWSER;
test('old links open the current entry and copy its dated view',{skip:!channel},async t=>{
 const browser=await require('playwright').chromium.launch({channel:channel==='bundled'?undefined:channel});
 t.after(()=>browser.close());
 const page=await browser.newPage({reducedMotion:'reduce'}),errors=[];
 page.setDefaultTimeout(5000);
 page.on('pageerror',e=>errors.push(e.message));
 await page.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{value:{writeText:s=>window.copied=s}}));
 const {data}=build.compile({maps:volumes()});
 const base='http://reader.test/index.html';
 await page.route('http://reader.test/**',r=>{
  const file=new URL(r.request().url()).pathname.slice(1);
  const contentType=file.endsWith('.html')?'text/html':file.endsWith('.css')?'text/css':'text/javascript';
  return r.fulfill({body:data.get(file),contentType})
 });
 async function open(query,id){
  await page.goto(base+query);
  await page.waitForFunction(()=>window.atlas?.renderer.ready);
  assert.equal(await page.evaluate(()=>atlas.selected),id,query);
  const addr=new URL(page.url());
  assert.equal(addr.origin,'http://reader.test');
  if(id)assert.equal(addr.searchParams.get('place'),id,query);
  return addr
 }

 const suffix='&era=late&v=159,355,4&hide=roads&showIcons=0';
 const current=await open('?place=report-quay'+suffix+'#foreword','reedhaven');
 assert.equal(current.hash,'#foreword');
 assert.equal(await page.locator('#place h2').innerText(),'New Reedhaven');
 await page.getByRole('button',{name:'Copy view link'}).click();
 const link=new URL(await page.evaluate(()=>window.copied));
 for(const [key,value] of new URLSearchParams('map=glass-coast&place=reedhaven'+suffix)){
  if(key==='v')assert.deepEqual(link.searchParams.get(key).split(',').map(Number),[159,355,4]);
  else assert.equal(link.searchParams.get(key),value)
 }
 assert.equal(link.hash,'');
 await open(link.search,'reedhaven');

 await page.setViewportSize({width:390,height:844});
 assert.equal((await open('#report-quay','reedhaven')).hash,'');
 assert.equal((await open('?map=glass-coast#report%2Dquay','reedhaven')).hash,'');
 await open('?map=inland&era=early#report-quay','spire-hill');
 assert.match(await page.locator('#place').innerText(),/unavailable for early/i);
 await page.getByRole('button',{name:'View in Harbour survey'}).click();
 assert.equal(await page.evaluate(()=>atlas.era),'survey');
 await open('?map=inland&place=old-rumour','rumour');
 await open('?map=glass-coast&place=old-rumour',null);
 await open('?place=first-stream','brook');
 await open('?place=upper-lands','hills');
 assert.equal((await open('?place=saltbell#report-quay','saltbell')).hash,'#report-quay');
 assert.equal((await open('?map=glass-coast#foreword',null)).hash,'#foreword');
 await page.evaluate(()=>location.hash='report-quay');
 await page.waitForFunction(()=>atlas.selected==='reedhaven');
 assert.equal(new URL(page.url()).searchParams.get('place'),'reedhaven');
 await open('?place=constructor',null);

 // An explicit old fragment wins over a saved location, just like ?place=.
 await page.evaluate(()=>{
  const key='atlas.view.v1.'+location.pathname+'.'+atlas.world.id;
  sessionStorage.setItem(key,JSON.stringify({version:atlas.world.version,view:'?v=793,405,3&place=saltbell'}))
 });
 await open('?resume=1#report-quay','reedhaven');
 assert.notEqual(await page.evaluate(()=>atlas.renderer.getView().x),793);
 // A saved entry may itself predate the change. A local host can also deny
 // address rewrites, without affecting selection or subsequent sharing.
 await page.evaluate(()=>{
  const key='atlas.view.v1.'+location.pathname+'.'+atlas.world.id;
  sessionStorage.setItem(key,JSON.stringify({version:atlas.world.version,view:'?place=report-quay'}))
 });
 await page.addInitScript(()=>{history.replaceState=()=>{throw Error('History unavailable')}});
 for(const q of ['?map=glass-coast&resume=1','?place=report-quay']){
  await page.goto(base+q);
  await page.waitForFunction(()=>window.atlas?.renderer.ready);
  assert.equal(new URL(await page.evaluate(()=>atlas.url())).searchParams.get('place'),'reedhaven')
 }
 assert.deepEqual(errors,[])
});
