'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {execFileSync}=require('node:child_process'),{pathToFileURL}=require('node:url');
const channel=process.env.ATLAS_TEST_BROWSER;
const root=path.resolve(__dirname,'..'),entry=pathToFileURL(path.join(root,'editor/index.html')).href;
const options={skip:!channel,timeout:100000};
async function setup(t,phone=false){
 const browser=await require('playwright').chromium.launch({channel:channel==='bundled'?undefined:channel});
 const errors=[],remote=[];
 t.after(async()=>{await browser.close();assert.deepEqual(errors,[]);assert.deepEqual(remote,[])});
 const page=await browser.newPage(phone?{viewport:{width:390,height:844},hasTouch:true,isMobile:true}:{viewport:{width:1320,height:840}});
 page.setDefaultTimeout(7500);
 page.on('pageerror',e=>errors.push(e.message));
 await page.route(/^https?:/,r=>{remote.push(r.request().url());return r.abort()});
 await page.goto(entry);
 await page.waitForFunction(()=>window.AtlasRenderer&&Studio.board.layout?.marks.length===4);
 const click=id=>page.locator('#'+id).click();
 const at=async p=>page.evaluate(q=>{
  const {left,top}=document.getElementById('drawing').getBoundingClientRect();
  const [x,y]=Studio.board.screen(q);return [x+left,y+top]
 },p);
 const tap=async(x,y)=>{const a=await at([x,y]);return phone?page.touchscreen.tap(...a):page.mouse.click(...a)};
 const drag=async(a,b)=>{
  await page.mouse.move(...await at(a));await page.mouse.down();
  await page.mouse.move(...await at(b),{steps:6});await page.mouse.up()
 };
 const read=()=>page.evaluate(()=>Studio.ui.map.pack());
 const tool=k=>click('tool-'+k);
 const get=async run=>{
  const [d]=await Promise.all([page.waitForEvent('download'),run()]);
  assert.equal(await d.failure(),null);return d
 };
 const exportFile=async i=>{await click('export');return get(()=>page.locator('#content .option').nth(i).click())};
 return {page,tool,at,tap,drag,read,click,get,exportFile}
}
test('draw a shortcut, move one end, preview, reopen and build both exports from the actual downloads',options,async t=>{
 const temp=fs.realpathSync(os.tmpdir()),dir=fs.mkdtempSync(path.join(temp,'atlas-editor-'));
 t.after(()=>{
  assert.equal(path.dirname(dir),temp);assert.match(path.basename(dir),/^atlas-editor-\w+$/);
  assert.equal(fs.realpathSync(dir),dir);assert.ok(!fs.lstatSync(dir).isSymbolicLink());
  const bytes=fs.readdirSync(dir,{recursive:true}).map(f=>fs.statSync(path.join(dir,f))).filter(s=>s.isFile()).reduce((a,s)=>a+s.size,0);
  fs.rmSync(dir,{recursive:true,maxRetries:3});assert.ok(!fs.existsSync(dir));
  t.diagnostic('Removed '+bytes+' bytes of temporary edit and export checks.')
 });
 const {page,tool,tap,drag,read,click,get,exportFile}=await setup(t);
 await tool('road');
 await tap(159,355);await page.keyboard.down('Alt');await tap(240,284);await page.keyboard.up('Alt');
 await tap(340,252);await click('finish');
 const rename=page.locator('#itemName');
 await rename.fill('Beacon road');await rename.press('Tab');
 assert.deepEqual((await read()).world.roadRules.sites['Beacon road'],['reedhaven','spire-hill']);
 await click('preview');
 const frame=page.frames().find(f=>f!==page.mainFrame());
 await frame.waitForFunction(()=>window.atlas?.planner);
 const distance=await frame.evaluate(()=>{
  const p=window.atlas.planner;p.setMode('road');p.add('reedhaven');p.add('spire-hill');return p.trip.distance
 });
 assert.ok(distance>41.5&&distance<44,String(distance));
 await click('return');
 await drag([340,252],[378,305]);
 const moved=(await read()).world;
 assert.ok(Math.abs(moved.places[1].x-378)<2);
 assert.deepEqual(moved.roads['Beacon road'].at(-1),moved.roads['Ridge road'][4]);
 await click('undo');assert.deepEqual((await read()).world.roads['Beacon road'].at(-1),[340,252]);
 await click('redo');assert.deepEqual((await read()).world.roads['Beacon road'],moved.roads['Beacon road']);
 const project=await get(()=>click('save'));
 assert.equal(project.suggestedFilename(),'map.json');
 await project.saveAs(path.join(dir,'map.json'));
 const projectText=fs.readFileSync(path.join(dir,'map.json'),'utf8');
 await page.locator('#projectFile').setInputFiles(path.join(dir,'map.json'));
 await page.waitForFunction(()=>Studio.ui.history.length===0);
 assert.equal(JSON.stringify(await read()),projectText);
 const svg=await exportFile(1);await svg.saveAs(path.join(dir,'proof.svg'));
 const xml=fs.readFileSync(path.join(dir,'proof.svg'),'utf8');
 assert.match(xml,/Beacon road/);
 assert.equal(await page.evaluate(text=>{
  const dom=new DOMParser().parseFromString(text,'image/svg+xml');
  return !dom.querySelector('parsererror')&&dom.querySelectorAll('g').length>80
 },xml),true);
 const report=JSON.parse(execFileSync(process.execPath,[path.join(root,'scripts/atlas.cjs'),'build',dir,'--json'],{encoding:'utf8'}));
 assert.ok(!report.warnings?.length);
 assert.equal(fs.readFileSync(path.join(dir,'dist/map.svg'),'utf8')===xml,true);
 const html=await exportFile(0);await html.saveAs(path.join(dir,'reader.html'));
 const reader=fs.readFileSync(path.join(dir,'reader.html'),'utf8');
 assert.doesNotMatch(reader,/symbolLibrary|class Draft|editor\/model\.js|<script src=/);
 await page.goto(pathToFileURL(path.join(dir,'reader.html')).href);
 await page.waitForFunction(()=>window.atlas?.planner);
 const live=await page.evaluate(()=>{
  const {world,planner:p}=window.atlas;p.setMode('road');p.add('reedhaven');p.add('spire-hill');
  return {route:world.roads['Beacon road'],distance:p.trip.distance,notices:document.getElementById('badge').textContent}
 });
 assert.deepEqual(live.route,moved.roads['Beacon road']);assert.notEqual(live.distance,distance);
 assert.equal(live.notices,'')
});
test('blank map, terrain, new layer, illustration, label, reference, scale and recovery are usable offline',options,async t=>{
 const {page,tool,tap,drag,read,click,exportFile,get}=await setup(t);
 const data='A bay </script><script>window.injected=true</script>';
 await click('new');await page.getByLabel('Map name').fill(data);
 await page.getByText('Create map',{exact:true}).click();
 assert.equal(await page.locator('[data-choice="land"]').getAttribute('aria-pressed'),'true');
 for(const q of [[70,100],[840,155],[740,550],[225,430]])await tap(...q);
 await page.keyboard.press('Enter');
 assert.equal((await read()).world.places.length,0);
 await tool('terrain');await page.locator('[data-choice="wood"]').click();
 await drag([320,300],[550,320]);
 assert.equal((await read()).editor.shapes.woodland.tool,'wood');
 await click('layers');await page.getByRole('button',{name:'New layer',exact:true}).click();
 await page.locator('#content input').fill('Pine wood');await page.getByText('Create layer',{exact:true}).click();
 await tool('terrain');await tap(450,380);
 const wood=(await read()).world.layers.find(l=>l.name==='Pine wood');
 assert.ok(wood?.features.length>5);
 await tool('place');
 const {pair}=require('../examples/glass-coast/illustration.cjs');
 const json=JSON.stringify({name:'Trial shelf',symbols:[{name:'Beacon',tree:pair,anchor:[25,25]},
  {name:'Unused drawing',tree:pair}]});
 await page.locator('#symbolFile').setInputFiles({name:'example.json',mimeType:'application/json',buffer:Buffer.from(json)});
 await page.getByRole('button',{name:'Beacon',exact:true}).click();
 await tap(650,323);
 const m=await read(),item=m.world.places[0];
 assert.equal(item.name,'Beacon');assert.deepEqual(m.art.symbols[item.icon].drawing.anchor,[25,25]);
 assert.doesNotMatch(JSON.stringify(m),/Unused drawing|Trial shelf/);
 const symbol=await get(()=>page.getByRole('button',{name:'Save symbol JSON'}).click());
 const sent=require('../src/symbol-import.cjs').parseSymbol(fs.readFileSync(await symbol.path(),'utf8'));
 assert.deepEqual(sent,m.art.symbols[item.icon].drawing);
 await page.locator('#itemName').fill('Twin beacon');
 await page.locator('#controls textarea').click();
 assert.ok(await page.locator('#controls textarea').evaluate(x=>document.activeElement===x));
 await page.locator('#controls textarea').fill('A fire overlooks the bay.');
 const typing=await get(()=>page.keyboard.press('Control+s'));
 const edited=JSON.parse(fs.readFileSync(await typing.path(),'utf8'));
 assert.equal(edited.world.places[0].description,'A fire overlooks the bay.');
 await tool('label');await page.getByLabel('Lettering',{exact:true}).fill('Glasswater');await tap(349,551);
 assert.equal((await read()).world.labels[0].name,'Glasswater');
 await tool('measure');await tap(205,412);await tap(405,412);await click('finish');await click('finish');
 await page.getByLabel('Known miles').fill('10');await page.locator('#content').getByText('Set scale',{exact:true}).click();
 assert.ok(Math.abs((await read()).world.milesPerUnit-.05)<.001);
 await tool('reference');
 const jpeg=await page.screenshot({type:'jpeg'});
 await page.locator('#refFile').setInputFiles({name:'Reference only.jpg',mimeType:'image/jpeg',buffer:jpeg});
 await page.getByText('Reference only.jpg',{exact:true}).waitFor();
 await click('export');await page.locator('#content input[type=checkbox]').check();
 const html=await get(()=>page.locator('#content .option').first().click());
 const file=fs.readFileSync(await html.path(),'utf8');
 assert.doesNotMatch(file,/Reference only|blob:file|Unused drawing|<script>window.injected=true/);
 const embedded=JSON.parse(file.match(/id="atlas-data" type="application\/json">([\s\S]+?)<\/script>/)[1]);
 const stamp=embedded.atlasArt.symbols[item.icon];
 assert.match(stamp.url,/^data:image\/png;base64,/);assert.ok(!stamp.drawing&&!stamp.svg);
 const png=fs.readFileSync(await (await exportFile(3)).path());
 assert.equal(png.toString('ascii',1,4),'PNG');assert.equal(png.readUInt32BE(16),3000);
 await click('preview');
 const frame=page.frames().at(-1);await frame.waitForFunction(()=>window.atlas?.planner);
 assert.deepEqual(await frame.evaluate(()=>[window.atlas.world.name,!!window.injected]),[data,false]);
 await click('return');
 await page.reload();await click('restore');
 const again=await read();assert.equal(again.world.name,data);
 assert.equal(again.world.layers.find(l=>l.name==='Pine wood').features.length,wood.features.length);
 assert.equal(await page.evaluate(()=>Studio.ui.ref),null);
 await tool('river');await tap(381,222);await tap(475,289);await tap(397,512);await click('finish');
 assert.ok((await read()).world.rivers.reaches.river.points.length>3)
});
test('erase a clearing, undo, redo and exchange a separate survey layer',options,async t=>{
 const {page,drag,read,click,get}=await setup(t);
 const before=await read();
 await drag([143,155],[430,150]);
 const painted=await read();
 const key=Object.keys(painted.editor.shapes).find(id=>!before.editor.shapes[id]);
 assert.equal(painted.editor.shapes[key].tool,'wood');
 await page.keyboard.press('e');await drag([287,86],[287,224]);
 const cut=await read();
 assert.equal(cut.editor.shapes[key].cuts.length,1);
 await page.keyboard.press('Control+z');assert.deepEqual(await read(),painted);
 await page.keyboard.press('Control+Shift+z');assert.deepEqual(await read(),cut);
 await click('layers');await page.getByRole('button',{name:'Import GeoJSON'}).click();
 const survey=path.join(root,'examples/glass-coast/survey.geojson');
 await page.getByLabel('Feature collection').setInputFiles(survey);
 await page.getByRole('button',{name:'Import layer'}).click();
 const out=await get(()=>page.getByRole('button',{name:'Save GeoJSON'}).click());
 const geo=JSON.parse(fs.readFileSync(await out.path(),'utf8'));
 assert.deepEqual(geo.features[0].geometry,JSON.parse(fs.readFileSync(survey,'utf8')).features[0].geometry);
 const done=await read();
 assert.deepEqual(done.world.roads,before.world.roads);
 const project=await get(()=>click('save'));
 await click('new');await page.getByText('Create map',{exact:true}).click();
 assert.equal((await read()).world.places.length,0);
 await page.locator('#projectFile').setInputFiles({name:'map.json',mimeType:'application/json',buffer:fs.readFileSync(await project.path())});
 await page.waitForFunction(()=>!!Studio.ui.map.editor.surveys);
 assert.deepEqual(await read(),done);
 assert.equal(await page.locator('#message.error:visible').count(),0)
});
test('phone controls fit, tap to place and join, drop a draft and recover from a bad import',options,async t=>{
 const {page,tool,tap,read,click}=await setup(t,true);
 const layout=await page.evaluate(()=>[...document.querySelectorAll('#tools button')].map(b=>{
  const r=b.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&r.height>37
 }));
 assert.ok(layout.length===10&&layout.every(Boolean));
 await tool('place');await page.locator('[data-choice="town"]').tap();
 await tap(288,336);
 const m=await read();assert.equal(m.world.places.at(-1).kind,'town');
 await tool('road');await tap(288,336);await tap(168,350);await click('finish');
 assert.equal((await read()).world.roadRules.sites.Road.length,2);
 await tool('terrain');await page.locator('[data-choice="lake"]').tap();
 await tap(605,442);await tap(621,542);await click('cancel');
 assert.equal((await read()).editor.shapes.lake,undefined);
 const bad={name:'broken.json',mimeType:'application/json',buffer:Buffer.from('{"world":{}}')};
 await page.locator('#projectFile').setInputFiles(bad);await page.locator('#message.error').waitFor();
 assert.equal((await read()).world.places.length,5)
});
