'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const path=require('node:path');
const demo=require('../examples/glass-coast/build.cjs');

// Serve the existing reader and two example packs from memory. No atlas files,
// build directory or running service are needed for this optional browser test.
test('Introduction stays out of shared views, search and map controls',{skip:!process.env.ATLAS_TEST_BROWSER},async t=>{
 const browser=await require('playwright').chromium.launch({channel:process.env.ATLAS_TEST_BROWSER==='bundled'?undefined:process.env.ATLAS_TEST_BROWSER});
 t.after(()=>browser.close());
 const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,reducedMotion:'reduce'});
 page.setDefaultTimeout(5000);
 const a=demo({themes:false}),b=demo({themes:false}),base='http://reader.test/';
 b.world.id=b.art.world='detail';b.world.name='Detail';
 b.world.eras=[...b.world.eras,'second'];
 const maps=[a,b].map(({world},i)=>({id:world.id,name:world.name,world:i+'.world.js',art:i+'.art.js'}));
 const welcome={title:'Select a map',intro:'Select a place',warning:'Historical notes included',
  maps:[{id:a.world.id,title:a.world.name,reference:'First survey'},{id:b.world.id,title:b.world.name,note:'Two surveys'}]};
 const scripts={'catalog.js':'window.atlasCatalog='+JSON.stringify({title:'Example',maps,welcome})};
 for(const [i,volume] of [a,b].entries()){
  scripts[maps[i].world]='window.atlasWorld='+JSON.stringify(volume.world);
  scripts[maps[i].art]='window.atlasArt='+JSON.stringify(volume.art)
 }
 await page.route(base+'**',r=>{
  const file=path.basename(new URL(r.request().url()).pathname);
  if(file in scripts)return r.fulfill({contentType:'text/javascript',body:scripts[file]});
  return r.fulfill({path:path.resolve(__dirname,'../src',file==='index.html'?'reader.html':file)})
 });
 async function load(query=''){
  await page.goto(base+'index.html'+query);
  await page.waitForFunction(()=>window.atlas?.renderer.ready)
 }
 const reopen=async()=>{await page.tap('[data-panel="options"]');await page.tap('#welcomeOpen')};
 await load('?place=reedhaven');
 assert(!await page.isVisible('#welcome'));
 assert.equal(await page.evaluate(()=>atlas.selected),'reedhaven');
 await load();
 assert(await page.isVisible('#welcome'));
 assert.equal(await page.textContent('#series'),'First survey');
 const before=await page.evaluate(()=>atlas.url());
 await page.keyboard.press('Escape');
 assert(!await page.isVisible('#welcome'));
 assert.equal(await page.evaluate(()=>atlas.url()),before);
 await load();
 assert(!await page.isVisible('#welcome'));
 await reopen();await page.tap('#search');assert(!await page.isVisible('#welcome'));
 await page.press('#search','Escape');
 await reopen();await page.tap('#welcome [data-map="detail"]');
 await page.waitForFunction(()=>window.atlas?.world.id==='detail');
 assert(await page.isVisible('#dateLabel'));assert(!await page.isVisible('#welcome'));
 await reopen();await page.tap('#welcomeClose');
 assert.equal(await page.evaluate(()=>document.activeElement.id),'chart')
});
