'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const path=require('node:path'),fs=require('node:fs'),os=require('node:os');
const {pathToFileURL}=require('node:url');
const build=require('../src/build.cjs'),demo=require('../examples/glass-coast/build.cjs');
// Run with ATLAS_TEST_BROWSER=chrome and Playwright installed for browser checks.
test('More, corrections, hidden results and shared framing', {skip:!process.env.ATLAS_TEST_BROWSER},async t=>{
 const browser=await require('playwright').chromium.launch({channel:process.env.ATLAS_TEST_BROWSER==='bundled'?undefined:process.env.ATLAS_TEST_BROWSER});
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'atlas-sharing-'));
 t.after(async()=>{
  await browser.close();
  assert.equal(path.dirname(dir),os.tmpdir());assert.match(path.basename(dir),/^atlas-sharing-\w+$/);
  assert(!fs.lstatSync(dir).isSymbolicLink());
  const bytes=fs.readdirSync(dir,{recursive:true}).map(f=>fs.statSync(path.join(dir,f)))
   .reduce((n,f)=>n+(f.isFile()?f.size:0),0);
  fs.rmSync(dir,{recursive:true,maxRetries:3});
  assert(!fs.existsSync(dir));t.diagnostic('Removed temporary reader build ('+bytes+' bytes)')
 });
 const volume=demo(),{world}=volume;
 world.groups=[{id:'ports',name:'Port details'}];
 world.places[0].layer='ports';
 world.eras=[...world.eras,'second'];
 world.places[0].dates={second:{name:'New Reedhaven'}};
 build({outDir:dir,maps:[volume]});
 const page=await browser.newPage({reducedMotion:'reduce'});
 page.setDefaultTimeout(5000);
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{value:{writeText:s=>window.copied=s}}));
 const load=async href=>{await page.goto(href);await page.waitForFunction(()=>window.atlas?.renderer.ready)};
 const button=name=>page.getByRole('button',{name,exact:true});
 const search=async term=>{await page.fill('#search',term);await page.press('#search','Enter')};
 const url=()=>page.evaluate(()=>atlas.url());
 await load(pathToFileURL(path.join(dir,'index.html')).href+'?hide=ports,roads&showLabels=0');
 for(const name of ['Ridge road','The Lantern Hills','Reedhaven']){
  await search(name);await button('Show on map').click();
  assert.equal(await button('Show on map').count(),0)
 }
 const start=await url();
 assert.equal(new URL(start).searchParams.get('place'),'reedhaven');
 assert.equal(new URL(start).searchParams.has('hide'),false);
 assert.equal(new URL(start).searchParams.has('showLabels'),false);
 await button('More').click();await button('Copy view link').click();
 assert.equal(await page.evaluate(()=>window.copied),start);
 await load(start);assert.equal(await url(),start);
 await button('Suggest a correction').click();
 const field=page.locator('#options textarea');
 await field.fill('Move the marker.\nSurvey p. 4');
 await button('Copy report').click();
 const report=await page.evaluate(()=>window.copied);
 assert.match(report,/The Glass Coast \[glass-coast\]/);
 assert.match(report,/Harbour survey \[survey\]/);
 assert.match(report,/Reedhaven \[reedhaven\]/);
 assert(report.includes('index.html'+new URL(start).search));
 assert(!report.includes('file:///'));
 const download=page.waitForEvent('download');await button('Save report').click();
 assert.equal(fs.readFileSync(await (await download).path(),'utf8'),report);
 await page.selectOption('#era','second');assert.equal(await field.inputValue(),'');
 await page.selectOption('#era','survey');
 await page.locator('#options summary').click();assert.match(await field.inputValue(),/Survey p\. 4/);
 await page.evaluate(()=>navigator.clipboard.writeText=()=>{throw Error('denied')});
 await button('Copy report').click();assert.equal(await page.locator('#copy textarea').inputValue(),report);
 await button('Done').click();await button('Close panel').click();
 assert.equal(await page.evaluate(()=>atlas.active),'place');
 await button('Copy view link').click();assert.equal(await page.locator('#copy input').inputValue(),start);
 await button('Done').click();
 await page.setViewportSize({width:390,height:844});await load(start);
 assert.equal(await page.evaluate(()=>atlas.selected),'reedhaven');
 const mobile=await url();
 await button('More').click();await button('Copy view link').click();
 assert.equal(await page.evaluate(()=>window.copied),mobile);
 await page.locator('#correction summary').click();await field.fill('Mobile note');
 await button('Copy report').click();assert((await page.evaluate(()=>window.copied)).includes(new URL(mobile).search));
 await button('Close panel').click();await search('Saltbell');
 await button('Suggest a correction').click();
 assert.equal(await field.inputValue(),'');
 assert.deepEqual(errors,[])
});
