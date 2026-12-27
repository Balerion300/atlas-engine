'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {pathToFileURL}=require('node:url');
const cli=require('../scripts/linked.cjs'),{digest}=require('../src/linked.cjs');
const Project=require('../editor/project.js'),demo=require('../editor/coast-pair.js');
const channel=process.env.ATLAS_TEST_BROWSER;
function sandbox(t){
 const parent=fs.realpathSync(os.tmpdir()),root=fs.mkdtempSync(path.join(parent,'linked-atlas-'));
 t.after(()=>{
  assert.equal(fs.realpathSync(root),root);assert.equal(path.dirname(root),parent);
  let bytes=0;
  for(const name of fs.readdirSync(root,{recursive:true})){
   const f=path.join(root,name),info=fs.lstatSync(f);assert(!info.isSymbolicLink());
   if(info.isFile())bytes+=info.size
  }
  fs.rmSync(root,{recursive:true});assert(!fs.existsSync(root));t.diagnostic('Removed '+bytes+' bytes from linked atlas test.')
 });
 return root
}
test('accuracy command reports on installed Glass Coast pins without writing to either map',t=>{
 const root=sandbox(t),dir=path.join(root,'charts'),file=path.join(root,'report.html');
 cli.init(dir);
 const original=cli.session(dir),key=digest(original.applied.packs());
 const names=fs.readdirSync(dir);
 cli.main(['accuracy']);
 cli.main(['accuracy',dir,file,'charter','12.5']);
 const html=fs.readFileSync(file,'utf8');
 assert(html.includes('Placement accuracy'));
 assert(!html.includes('overrides.json')&&!html.includes('data:image')&&!html.includes('<svg'));
 const data=JSON.parse(html.match(/<script id="survey" type="application\/json">([\s\S]*?)<\/script>/)[1]);
 assert.equal(data.era,'charter');
 assert.deepEqual(data.runs.map(r=>[r.side,r.gap,r.summary.n]),[[0,0,4],[0,12.5,4],[1,0,4],[1,12.5,4]]);
 assert.throws(()=>cli.main(['accuracy',dir,file]),/new .html/);
 assert.throws(()=>cli.main(['accuracy',dir,path.join(root,'more.html'),'charter','0']),/positive gap/);
 assert.throws(()=>cli.main(['accuracy',dir,file,'unknown']),/date/);
 assert.deepEqual(fs.readdirSync(dir),names);
 assert.equal(digest(cli.session(dir).applied.packs()),key);
 assert.equal(html,fs.readFileSync(file,'utf8'))
});
test('local pair builder accepts a sample change, rebuilds both volumes and restores original charts',t=>{
 const root=sandbox(t),dir=path.join(root,'two maps');
 cli.init(dir);const original=cli.session(dir);
 assert.equal(original.config.revision,demo().revision);
 const edit=new Project(demo());edit.apply({type:'move',side:0,id:'spire-hill',point:[357,244],pair:true});
 const proposal=path.join(root,'candidate.edits.json');fs.writeFileSync(proposal,edit.json());
 const review=original.review(edit.json());
 cli.main(['review',dir,proposal,review.token]);
 const restored=cli.session(dir);
 assert.equal(restored.count,1);assert.equal(restored.config.revision,review.revision);
 const html=fs.readFileSync(path.join(dir,'linked.html'),'utf8');
 assert(html.includes('id="registered"')&&html.includes('linked-tools.js'));
 const out=path.join(root,'reader');
 cli.main(['build',dir,out]);
 for(const m of edit.maps){
  const text=fs.readFileSync(path.join(out,'data',m.world.id+'.world.js'),'utf8');
  assert(!text.includes('atlas-edits/')&&!text.includes('artGroupControls'));
  const world=JSON.parse(text.slice('window.atlasWorld='.length,-2));
  assert.deepEqual(world.roads,m.world.roads)
 }
 assert(!fs.existsSync(path.join(out,'project.json')));
 assert.throws(()=>cli.main(['build',dir,out]),/empty/);
 assert.throws(()=>cli.main(['review',dir,proposal,review.token]),/changed/);
 cli.main(['rollback',dir,restored.review(null).token]);
 assert.equal(cli.session(dir).count,0);
 assert.equal(digest(cli.session(dir).applied.packs()),digest(new Project(demo()).packs()));
 assert.throws(()=>cli.init(dir),/empty/);
 const file=path.join(dir,'detail.json'),data=JSON.parse(fs.readFileSync(file));
 data.art.sheet='https://invalid.example/photo.png';fs.writeFileSync(file,JSON.stringify(data));
 assert.throws(()=>cli.session(dir),/relative/);
 data.art.sheet='media/../photo.png';fs.writeFileSync(file,JSON.stringify(data));
 assert.throws(()=>cli.session(dir),/relative/)
});
test('paired reader collects just the real grid, replacement cells and fallback assets',t=>{
 const dir=sandbox(t),media=path.join(dir,'media');
 fs.mkdirSync(media);
 const tiles={url:'media/%7Bz%7D-{x}-{y}.webp',maxGrid:1,minLevel:1,maxLevel:2,overrides:{'2/0-1':'media/patch.webp'}};
 const chart={art:{tiles}};
 for(const name of ['patch','private',...['1','2'].flatMap(z=>['0-0','0-1','1-0','1-1'].map(id=>z+'-'+id))])
  fs.writeFileSync(path.join(media,name+'.webp'),'pixel');
 const files=cli.images(dir,[chart]);
 assert.equal(files.size,9);assert(!files.has('media/private.webp'));
 assert(files.has('media/2-0-1.webp'));assert(files.has('media/patch.webp'));
 tiles.overrides['2/0-2']='media/private.webp';
 assert.throws(()=>cli.images(dir,[chart]),/replacement tile/);
 tiles.minLevel=3;assert.throws(()=>cli.images(dir,[chart]),/tile grid/)
});
test('Glass Coast review filters placements, edits only the chosen chart and shows the warning in the reader',{skip:!channel},async t=>{
 const root=sandbox(t),dir=path.join(root,'pilot'),dest=path.join(root,'reader');
 const {main}=require('../examples/glass-coast/transfer.cjs');
 main(dir);
 assert.throws(()=>main(dir),/EEXIST/);
 const reg=cli.session(dir);
 cli.build(dir,reg,dest);
 const browser=await require('playwright').chromium.launch({channel:channel==='bundled'?undefined:channel});
 t.after(()=>browser.close());
 const p=await browser.newPage({viewport:{width:1290,height:800}}),errors=[];
 p.setDefaultTimeout(9000);
 p.on('pageerror',e=>errors.push(e.message));
 p.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url())});
 const href=pathToFileURL(path.join(dir,'linked.html')).href;
 const ready=()=>p.waitForFunction(()=>typeof linkedAtlas!=='undefined'&&linkedAtlas.boards.length===2&&linkedAtlas.boards.every(b=>b.ready));
 const button=name=>p.getByRole('button',{name,exact:true});
 const source=()=>p.evaluate(()=>linkedAtlas.project.point(0,'shinglewatch'));
 await p.goto(href+'#review=orchard-end');await ready();
 assert.equal(await p.evaluate(()=>linkedAtlas.state.id),'orchard-end');
 await p.locator('#review').click();await button('Check placements · 1').click();
 const filter=p.getByLabel('Filter placements');
 await filter.fill('unknown');assert.equal(await p.locator('.result').count(),0);
 await filter.fill('bank');await filter.press('Enter');
 assert.deepEqual(await p.evaluate(()=>[linkedAtlas.state.side,linkedAtlas.state.id,...linkedAtlas.views.map(v=>v.era)]),[1,'shinglewatch','survey','survey']);
 assert.match(await p.locator('#controls').textContent(),/Check placement.+east bank/);
 assert.equal(await p.getByLabel('Move site on both maps').isChecked(),false);
 assert.equal(await p.getByLabel('Update both maps').isChecked(),false);
 const before=await source();
 await p.getByRole('spinbutton',{name:'X',exact:true}).fill('473');
 await p.locator('#controls').getByRole('button',{name:'Apply',exact:true}).first().click();
 assert.deepEqual(await source(),before);
 assert.equal(await p.evaluate(()=>linkedAtlas.project.point(1,'shinglewatch').x),473);
 assert.equal(await p.evaluate(()=>linkedAtlas.project.edits.length),1);
 await p.setViewportSize({width:360,height:800});
 await p.goto(href+'#review=shinglewatch&map=glass-passage&era=survey');await ready();
 await p.locator('#review').click();await button('Check placements · 1').click();
 assert(await p.locator('#content').evaluate(e=>e.scrollWidth<=e.clientWidth+1));
 await button('Shinglewatch').click();
 assert.equal(await p.evaluate(()=>linkedAtlas.state.side),1);
 await p.goto(pathToFileURL(path.join(dest,'index.html')).href+'?map=glass-passage&era=survey&place=shinglewatch');
 await p.locator('#place strong').filter({hasText:'Check placement'}).waitFor();
 await p.evaluate(()=>atlas.display('layers'));
 const flags=p.getByLabel('◆ Placements to check',{exact:true});
 await flags.uncheck();
 assert.equal(await p.evaluate(()=>new URL(atlas.url()).searchParams.get('showReviews')),'0');
 await p.evaluate(()=>atlas.inspect('shinglewatch'));
 assert.match(await p.locator('#place').innerText(),/Check placement/);
 await button('Open in The Glass Coast').click();
 await p.waitForFunction(()=>window.atlas?.world.id==='glass-coast'&&atlas.selected==='shinglewatch');
 assert.doesNotMatch(await p.locator('#place').textContent(),/Check placement/);
 assert.equal(await flags.count(),0);
 assert.deepEqual(errors,[])
});
test('linked editor moves pins and drawings independently, honours dates, saves, previews and draws on both charts',{skip:!channel},async t=>{
 const browser=await require('playwright').chromium.launch({channel:channel==='bundled'?undefined:channel});
 t.after(()=>browser.close());
 const p=await browser.newPage({viewport:{width:1380,height:855}}),errors=[];
 p.setDefaultTimeout(15000);
 p.on('pageerror',e=>errors.push(e.message));
 p.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
 const ready=()=>p.waitForFunction(()=>typeof linkedAtlas!=='undefined'&&linkedAtlas.boards.length===2&&linkedAtlas.boards.every(b=>b.ready));
 const button=name=>p.getByRole('button',{name,exact:true});
 const click=id=>p.locator('#'+id).click();
 const saved=()=>p.evaluate(()=>linkedAtlas.project.document());
 await p.goto(pathToFileURL(path.resolve(__dirname,'../editor/linked.html')).href);
 await ready();
 const drag=async(i,from,to)=>{
  const box=await p.locator('#map-'+i).boundingBox();
  await p.mouse.move(box.x+from[0],box.y+from[1]);await p.mouse.down();
  await p.mouse.move(box.x+to[0],box.y+to[1],{steps:6});await p.mouse.up()
 };
 const mark=()=>p.evaluate(()=>{
  const a=linkedAtlas,b=a.boards[0],m=b.layout.marks.find(t=>t.p.id===a.state.id);
  return [m.main[0]+m.main[2]/2,m.main[1]+m.main[3]/2]
 });
 let q=await mark();
 await drag(0,q,[q[0]+17,q[1]-10]);await ready();
 const moved=await saved();
 assert.equal(moved.edits[0].type,'move');assert.equal(moved.edits[0].pair,true);
 const afterMove=await p.evaluate(()=>linkedAtlas.project.maps.map(m=>m.world.roads['Ridge road']));
 assert.notDeepEqual(afterMove[1],demo().maps[1].world.roads['Ridge road']);
 await button('Move drawing').click();q=await mark();
 await drag(0,q,[q[0]+22,q[1]+9]);await ready();
 assert.equal((await saved()).edits[1].type,'offset');
 assert.deepEqual(await p.evaluate(()=>linkedAtlas.project.maps.map(m=>m.world.roads['Ridge road'])),afterMove);
 await click('undo');assert.deepEqual(await saved(),moved);await click('redo');
 await p.getByText('Drawing anchor',{exact:true}).click();
 await p.getByLabel('Anchor point',{exact:true}).selectOption('0,100');
 await p.getByLabel('Anchor from top (%)',{exact:true}).fill('90');
 await button('Set anchor').click();await ready();
 assert.deepEqual((await saved()).edits.at(-1),{type:'anchor',side:0,id:'spire-hill',era:'survey',anchor:[0,.9]});
 for(const z of [1.35,2.4]){
  await p.evaluate(z=>linkedAtlas.boards[0].zoomAt(z),z);
  await p.waitForFunction(()=>{
   const a=linkedAtlas,b=a.boards[0],m=b.layout.marks.find(t=>t.p.id===a.state.id);
   return m?.main&&Math.abs(m.main[0]-m.x)<.001&&Math.abs(m.main[1]+m.main[3]*.9-m.y)<.001
  });
 }
 assert.deepEqual(await p.evaluate(()=>linkedAtlas.project.maps.map(m=>m.world.roads['Ridge road'])),afterMove);
 await button('Reset anchor').click();await ready();
 assert.equal((await saved()).edits.at(-1).anchor,null);
 await click('undo');await click('undo');await ready();
 await p.locator('#chart-0 select').selectOption('charter');
 await button('Shield').click();await p.locator('#modal').getByRole('button',{name:'Star',exact:true}).click();
 const updated=await saved();
 assert.equal(updated.edits.at(-1).type,'shield');assert.equal(updated.edits.at(-1).pair,false);
 await click('review');
 await p.locator('#content input').first().fill('Field survey, new road alignment');
 await p.locator('#content input').first().blur();
 const [download]=await Promise.all([p.waitForEvent('download'),p.locator('#actions').getByRole('button',{name:'Save edits'}).click()]);
 const bytes=fs.readFileSync(await download.path());await download.delete();
 t.diagnostic('Removed '+bytes.length+' downloaded bytes.');
 const file=JSON.parse(bytes);assert.equal(file.edits[0].reason,'Field survey, new road alignment');
 await click('dismiss');await p.reload();await ready();assert.deepEqual(await saved(),file);
 await click('preview');
 await p.waitForFunction(()=>document.querySelector('#modal iframe')?.contentWindow!=null);
 const view=p.frames().find(f=>f!==p.mainFrame());
 await view.waitForFunction(()=>window.atlas?.world.id==='glass-coast');
 assert.equal(await view.evaluate(()=>window.atlas.world.places.find(p=>p.id==='spire-hill').x),file.edits[0].point[0]);
 await click('dismiss');
 await click('tool-road');
 await p.getByLabel('Choose a road').selectOption('Ridge road');await ready();
 const bend=await p.evaluate(()=>linkedAtlas.boards[0].screen(linkedAtlas.ui.route().points[5]));
 await drag(0,bend,[bend[0]+6,bend[1]-15]);await ready();
 const route=(await saved()).edits.at(-1);
 assert.equal(route.type,'route');assert.equal(route.edit.index,5);assert.equal(route.pair,true);
 await click('tool-terrain');
 assert(await p.getByLabel('Keep paint on dry land').isChecked());
 await drag(0,[132,264],[175,268]);assert.equal((await saved()).edits.at(-1).type,'paint');
 await click('tool-river');await button('Map ink').click();
 await p.getByLabel('Choose a channel').selectOption({index:1});
 await p.getByLabel('Select a point').selectOption('1');
 const x=p.getByRole('spinbutton',{name:'X',exact:true});
 await x.fill(String(Number(await x.inputValue())+2));await button('Apply').click();
 const ink=(await saved()).edits.at(-1);
 assert.equal(ink.edit.kind,'channel');assert.equal(ink.pair,false);assert.equal(ink.edit.index,1);
 await click('undo');await click('redo');assert.deepEqual((await saved()).edits.at(-1),ink);
 await p.getByLabel('Choose a channel').waitFor();
 await click('tool-place');
 await p.getByLabel('New place name').fill('Shelter');
 await p.locator('#map-0').click({position:{x:140,y:190}});
 assert.equal((await saved()).edits.at(-1).type,'add');
 assert.equal((await saved()).edits.at(-1).key,'castle');
 await p.getByText('Suggested position',{exact:true}).waitFor();
 assert.equal(await p.evaluate(()=>linkedAtlas.project.point(1,linkedAtlas.state.id)),undefined);
 await button('Skip').click();
 assert.equal((await saved()).edits.at(-1).type,'add');
 await button('Place on The Pilot’s Chart').click();
 const aim=await p.evaluate(()=>linkedAtlas.state.pairing.point);
 const pin=await p.evaluate(()=>linkedAtlas.boards[1].screen(linkedAtlas.state.pairing.point));
 await drag(1,pin,[pin[0]+28,pin[1]+13]);
 await button('Reset estimate').click();
 assert.deepEqual(await p.evaluate(()=>linkedAtlas.state.pairing.point),aim);
 await p.locator('#map-1').click({position:{x:160,y:203}});
 assert.equal((await saved()).edits.at(-1).type,'add');
 const revised=await p.evaluate(()=>linkedAtlas.state.pairing.point);
 assert.notDeepEqual(aim,revised);
 await button('Place here').click();
 assert.equal((await saved()).edits.at(-1).type,'pair');
 assert.deepEqual((await saved()).edits.at(-1).point,revised);
 assert.match((await saved()).edits.at(-1).reason,/Adjusted/);
 await click('undo');assert.equal((await saved()).edits.at(-1).type,'add');await click('redo');
 await click('tool-measure');
 assert.equal(await p.locator('#controls .reading strong').count(),2);
 assert.match(await p.locator('#controls').textContent(),/mi\/day/);
 await p.getByLabel('From · The Glass Coast').selectOption('');
 assert.equal(await p.getByLabel('From · The Pilot’s Chart').inputValue(),'');
 const final=await saved();
 const check=new Project(demo()).load(final);check.check();
 await p.locator('#file').setInputFiles({name:'sample.json',mimeType:'application/json',buffer:bytes});
 await button('Use this draft').click();assert.deepEqual(await saved(),file);
 await p.locator('#file').setInputFiles({name:'bad.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({...file,revision:'old'}))});
 await p.locator('#toast.error').waitFor({state:'visible'});assert.deepEqual(await saved(),file);
 await p.reload();await ready();
 await click('search');await p.getByLabel('Search both maps').fill('Old Quay');
 await p.locator('.result').first().click();assert.equal(await p.evaluate(()=>linkedAtlas.state.id),'reedhaven');
 for(const width of [390,320]){
  await p.setViewportSize({width,height:820});
  await p.reload();await ready();
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width);
  assert(await p.locator('#panel').isHidden());
  await click('inspector');assert(await p.locator('#panel').isVisible());await click('closePanel');
  const box=await p.locator('#map-1').boundingBox();
  assert(box.width<=width&&box.height>130)
 }
 assert.deepEqual(errors,[])
});
