'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const path=require('node:path'),fs=require('node:fs'),os=require('node:os');
const {pathToFileURL}=require('node:url');
const build=require('../src/build.cjs'),demo=require('../examples/glass-coast/build.cjs');
async function openReader(page,data,query=''){
 await page.route('http://reader.test/**',r=>{
  const file=new URL(r.request().url()).pathname.slice(1);
  const contentType=file.endsWith('.html')?'text/html':file.endsWith('.css')?'text/css':'text/javascript';
  return r.fulfill({body:data.get(file),contentType})
 });
 await page.goto('http://reader.test/index.html'+query);
 await page.waitForFunction(()=>window.atlas?.renderer.ready)
}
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
 assert.equal(await button('Open email draft').count(),0);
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

test('correction drafts preserve report text and fall back for long messages',{skip:!process.env.ATLAS_TEST_BROWSER},async t=>{
 const channel=process.env.ATLAS_TEST_BROWSER;
 const browser=await require('playwright').chromium.launch({channel:channel==='bundled'?undefined:channel});
 t.after(()=>browser.close());
 const volume=demo(),email='atlas+feedback@example.invalid',url='https://example.invalid/feedback';
 volume.world.correction={email,url};
 volume.world.name+=' & Quays\r\nBcc: extra';
 const page=await browser.newPage({viewport:{width:390,height:844},reducedMotion:'reduce'});
 page.setDefaultTimeout(5000);
 await page.addInitScript(()=>{
  // Capture the URI without launching any external application.
  const click=HTMLAnchorElement.prototype.click;
  window.drafts=[];
  HTMLAnchorElement.prototype.click=function(){
   if(this.protocol==='mailto:')window.drafts.push(this.href);else click.call(this)
  };
  Object.defineProperty(navigator,'clipboard',{value:{writeText:s=>window.copied=s}})
 });
 await openReader(page,build.compile({maps:[volume]}).data,'?place=reedhaven');
 const button=name=>page.getByRole('button',{name,exact:true});
 assert.equal(await page.locator('a[href^="mailto:"]').count(),0);
 await button('More').click();
 const address=page.getByText(email,{exact:true}),panel=page.locator('#correction');
 assert.equal(await address.count(),0);
 await panel.locator('summary').click();await address.waitFor();
 assert.equal(await panel.locator('a').getAttribute('href'),url);
 const draft=button('Open email draft'),field=panel.locator('textarea');
 await draft.click();
 assert.deepEqual(await page.evaluate(()=>window.drafts),[]);
 const note='Check the wharf & bridge + 50% #2.\nCafé? &cc=ignored';
 await field.fill(note);await draft.click();await button('Copy report').click();
 const {copied,drafts,view}=await page.evaluate(()=>({copied,drafts:window.drafts,view:atlas.url()}));
 assert.equal(drafts.length,1);
 const mail=new URL(drafts[0]);
 assert.equal(decodeURIComponent(mail.pathname),email);
 assert.deepEqual([...mail.searchParams.keys()],['subject','body']);
 const subject=mail.searchParams.get('subject');
 assert.match(subject,/Map correction.*The Glass Coast & Quays.*Reedhaven.*Harbour survey/);
 assert.doesNotMatch(subject,/[\r\n]/);
 assert(copied.includes(view)&&copied.endsWith(note));
 assert.equal(mail.searchParams.get('body'),copied.replace(/\r\n?|\n/g,'\r\n'));
 const long='☀'.repeat(500);
 await field.fill(long);await draft.click();
 assert.match(await panel.innerText(),/too long.*Copy or save/);
 assert.equal(await page.evaluate(()=>window.drafts.length),1);
 await button('Copy report').click();
 assert((await page.evaluate(()=>window.copied)).endsWith(long));
 const download=page.waitForEvent('download');await button('Save report').click();
 assert.equal(fs.readFileSync(await (await download).path(),'utf8'),await page.evaluate(()=>window.copied));
 await panel.locator('summary').click();await address.waitFor({state:'detached'})
});

test('changing pace updates an existing route, its exports and a phone import',{skip:!process.env.ATLAS_TEST_BROWSER},async t=>{
 const channel=process.env.ATLAS_TEST_BROWSER;
 const browser=await require('playwright').chromium.launch({channel:channel==='bundled'?undefined:channel});
 t.after(()=>browser.close());
 const {data}=build.compile({maps:[demo()]}),errors=[];
 async function reader(width){
  const page=await browser.newPage({viewport:{width,height:844},hasTouch:width<600,reducedMotion:'reduce'});
  page.setDefaultTimeout(5000);
  page.on('pageerror',e=>errors.push(e.message));
  await openReader(page,data);
  const key=name=>page.locator('[data-key="'+name+'"]');
  const activate=el=>width<600?el.tap():el.click();
  await activate(page.locator('[data-panel="travel"]'));
  const add=async id=>{await key('stop').selectOption(id);await activate(key('add'))};
  const exportsPanel=()=>activate(page.getByText('Save, open or export',{exact:true}));
  return {page,key,add,exportsPanel}
 }
 const {page,key,add,exportsPanel}=await reader(1280);
 await key('mode').selectOption('road');
 await add('reedhaven');await add('saltbell');
 const route=()=>page.evaluate(()=>atlas.planner.trip.legs[0].lines);
 const original=await route();
 assert.equal(await key('total').innerText(),'172.7 mi · 9.59 days');
 await key('list').locator('summary').click();
 await key('stop').selectOption('highmere');
 // Intermediate blank input is harmless. A valid rate should work before blur.
 await key('rate').fill('');
 assert.equal(await key('total').innerText(),'172.7 mi · 9.59 days');
 await key('rate').pressSequentially('36');
 const total='172.7 mi · 4.8 days';
 assert.equal(await key('total').innerText(),total);
 await key('rate').press('Tab');
 assert.equal(await key('list').locator('summary').innerText(),'Road · '+total);
 assert(await key('list').locator('details p').isVisible());
 assert.match(await key('list').locator('details p').innerText(),/On foot · 36 mi\/day/);
 assert.equal(await key('stop').inputValue(),'highmere');
 assert(await key('add').isEnabled());
 assert.deepEqual(await route(),original);
 await exportsPanel();
 async function download(format){
  const event=page.waitForEvent('download');
  await key(format).click();
  return fs.readFileSync(await (await event).path(),'utf8')
 }
 const json=await download('json'),record=JSON.parse(json);
 assert.equal(record.summary,total);assert.equal(record.stops[1].rate,36);
 const text=await download('txt');
 assert(text.includes(total)&&text.includes('On foot · 36 mi/day'));
 assert((await download('svg')).includes(total));

 const phone=await reader(390);
 await phone.exportsPanel();
 await phone.key('import').setInputFiles({name:'route.json',mimeType:'application/json',buffer:Buffer.from(json)});
 await phone.page.getByText(total,{exact:true}).waitFor();
 assert.equal(await phone.key('rate').inputValue(),'36');
 await phone.key('clear').tap();
 await phone.key('mode').selectOption('river');
 await phone.add('spring');await phone.add('mouth');await phone.add('spring');
 await phone.key('up').fill('18');await phone.key('rate').tap();
 assert.equal(await phone.key('total').innerText(),'152.5 mi · 6.14 days');
 assert.deepEqual(await phone.key('list').locator('summary').allTextContents(),[
  'River · 76.3 mi · 1.91 days','River · 76.3 mi · 4.24 days'
 ]);
 assert.deepEqual(errors,[])
});
