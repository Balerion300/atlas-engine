'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const sample=require('../examples/glass-coast/build.cjs');
const vigil=require('../examples/glass-coast/custom-themes.cjs');
const combine=require('../src/packs.js'),build=require('../src/build.cjs');
const sheet=require('../src/svg.cjs'),{drawLayers}=require('../src/renderer.js');

test('the optional Lantern vigil edition shares road points and isolates dated events from permanent places',()=>{
 const pair=vigil(),{world,art}=pair,ordinary=sample();
 const catalog=build.compile({maps:[ordinary,pair]}).catalog;
 assert.equal(catalog.maps.length,2);
 assert(!ordinary.world.layers.some(g=>g.id==='fires'));
 assert.deepEqual(world.roads,ordinary.world.roads);
 const walk=world.layers.find(g=>g.id==='pilgrimage');
 assert.deepEqual(walk.features[0].points,world.roads['Ridge road'].slice(0,5));
 const voices=sheet(world,art,{layerPreset:'voices'});
 assert.match(voices,/>Ridge speech<\/text>/);
 assert.match(voices,/>Harbour speech<\/text>/);
 const dedication=sheet(world,art,{layerPreset:'dedication'});
 assert.match(dedication,/id="feature-fire-1"/);
 assert.match(dedication,/id="geography-vigil-label"/);
 assert.match(dedication,/>Hill shrine<\/text>/);
 const later=sheet(world,art,{era:'survey',layerPreset:'walk'});
 assert.doesNotMatch(later,/id="layer-fires"|id="geography-vigil-label"/);
 assert.match(later,/id="feature-lantern-walk"/);
 assert.match(later,/id="point-spire-hill"/)
});

test('campaign and climate layers use different periods without changing the route network',()=>{
 const {world,art}=vigil();
 const march=sheet(world,art,{era:'blockade',layerPreset:'relief'});
 assert.match(march,/id="feature-relief-column"/);
 assert.match(march,/id="feature-encampment-3"/);
 assert.doesNotMatch(march,/id="layer-(pilgrimage|climate|fires)"/);
 const climate=sheet(world,art,{era:'survey',layerPreset:'rainfall'});
 assert.match(climate,/id="layer-climate"/);
 assert.doesNotMatch(climate,/id="layer-march"/);
 assert.deepEqual(world.roads,sample().world.roads)
});

test('presets start from defaults, actions override them and dormant layers return at their own date',()=>{
 const pair=sample(),{world,art}=pair,atlas=combine(world,art);
 const defaults=atlas.layerState();
 assert.equal(defaults.visibility.wards,false);
 assert.equal(defaults.visibility.roads,true);
 const state=atlas.layerState({layerPreset:'freight',visibility:{roads:true},opacity:{cargo:.32}});
 assert.equal(state.visibility.cargo,true);
 assert.equal(state.visibility.roads,true);
 assert.equal(state.opacity.goods,.8);
 assert.equal(state.opacity.cargo,.32);
 assert.deepEqual(atlas.layerState(state),state);
 assert.deepEqual(atlas.layerState(),defaults);
 assert.deepEqual(pair,sample());
 assert.throws(()=>atlas.layerState({layerPreset:'pilot',era:'charter'}),/unavailable/);
 assert.throws(()=>atlas.layerState({opacity:{roads:1}}),/opacity/);
 assert.throws(()=>atlas.layerState({visibility:{coast:false}}),/fixed/);
 assert.throws(()=>atlas.layerState({visibility:{wards:1}}),/visibility/);
 assert.throws(()=>atlas.layerState({opacity:{cargo:2}}),/opacity/);
 assert.throws(()=>atlas.layerState({layerPreset:'unknown'}),/preset/);
 assert.equal(sample({themes:false}).world.layerPresets,undefined)
});

test('invalid legends, dates, groups and preset references stop compilation before distribution',()=>{
 for(const [edit,error] of [
  [(w,g)=>g.opacity=-.1,/opacity/],
  [(w,g)=>g.category=' ',/category/],
  [(w,g)=>g.adjustable='yes',/adjustable/],
  [(w,g)=>g.legend=[{type:'symbol',label:'Port',symbol:'absent'}],/legend symbol/],
  [(w,g)=>g.legend=[{type:'line'}],/legend entry/],
  [(w,g)=>g.legend[0].style={dash:[3,-1]},/legend style/],
  [(w,g)=>g.available=['unknown'],/Unknown era/],
  [(w,g)=>g.legend[0].available=['unknown'],/Unknown era/],
  [w=>w.groups=[{id:'roads'}],/duplicate layer group/],
  [w=>w.layerPresets[0].show.push('absent'),/layer absent/],
  [w=>w.layerPresets[0].hide=['wards'],/repeated layer/],
  [w=>w.layerPresets[1].available=['unknown'],/Unknown era/],
  [w=>w.layerPresets.push({id:'freight',name:'Two'}),/duplicate layer preset/],
  [w=>w.layerPresets[0].opacity={wards:1.1},/opacity/]
 ]){
  const pair=sample();
  edit(pair.world,pair.world.layers.find(g=>g.id==='wards'));
  assert.throws(()=>build.compile({maps:[pair]}),error)
 }
});

test('editor exports retain independent layers, dated geometry and editable keys with linked symbols',()=>{
 const {world,art}=sample();
 const ordinary=sheet(world,art);
 assert.match(ordinary,/id="layer-wards"[^>]+style="display:none"/);
 assert.doesNotMatch(ordinary,/id="layer-legend"/);
 const printed=sheet(world,art,{era:'charter',layerPreset:'markets',opacity:{wards:.45}});
 assert.match(printed,/id="layer-wards"[^>]+inkscape:groupmode="layer"[^>]+opacity="0.45"/);
 assert.match(printed,/id="layer-legend"[^>]+inkscape:groupmode="layer"/);
 assert.match(printed,/id="feature-reedhaven-charter"/);
 assert.doesNotMatch(printed,/id="feature-reedhaven-survey"|id="layer-hazards"/);
 assert.match(printed,/>First charter boundary<\/text>/);
 assert.match(printed,/>Salt pans<\/text>/);
 assert(Number(printed.match(/viewBox="0 0 ([\d.]+)/)[1])>930);
 const freight=sheet(world,art,{layerPreset:'freight',visibility:{goods:false}});
 const key=freight.split('id="layer-legend"')[1];
 assert.match(key,/xlink:href="#symbol-port"/);
 assert.match(key,/stroke-dasharray="11 4"/);
 assert.doesNotMatch(key,/Salt pans|First charter boundary/);
 const clean=sheet(world,art,{layerPreset:'freight',legend:false});
 assert.doesNotMatch(clean,/id="layer-legend"/);
 assert.match(clean,/viewBox="0 0 930 680"/);
 assert.throws(()=>sheet(world,art,{era:'charter',layerPreset:'pilot'}),/unavailable/)
});

test('dates apply to linked labels, places and catalog search without excluding hidden but available sites',()=>{
 const coast=sample(),other=sample({themes:false});
 other.world.id=other.art.world='other';
 const {world,art}=coast;
 world.groups=[{id:'stations',available:['charter'],adjustable:true}];
 world.places[0].dates={survey:{layer:'stations'}};
 world.labels[0].layer='stations';
 world.labels[1].layer='goods';
 const {catalog}=build.compile({maps:[coast,other]});
 const ids=catalog.maps[0].search.map(row=>row[0]);
 assert(!ids.includes('reedhaven'));
 assert(!ids.includes('hills'));
 assert(ids.includes('glasswater'));
 const xml=sheet(world,art);
 assert.doesNotMatch(xml,/id="point-reedhaven"|id="geography-hills"/);
 assert.match(sheet(world,art,{era:'charter',opacity:{stations:.4}}),/id="geography-hills"[^>]+opacity="0.4"/)
});

test('standalone canvas skips hidden dates and fully transparent hits',()=>{
 const stack=[],drawn=[],hits=[];
 const ctx={globalAlpha:1,save(){stack.push(this.globalAlpha)},restore(){this.globalAlpha=stack.pop()},fill(){drawn.push(this.globalAlpha)}};
 const before=global.Path2D;
 global.Path2D=class{};
 try{
  const feature={id:'f',d:'M0 0H20V50Z',style:{fill:'red',opacity:.8}};
  const layer={id:'a',available:['new'],features:[feature,{...feature,id:'old',available:['old']}]};
  drawLayers(ctx,[layer],{hits,era:'old'});
  drawLayers(ctx,[layer],{hits,era:'new',opacity:{a:0}});
  assert.deepEqual(hits,[]);assert.deepEqual(drawn,[]);
  drawLayers(ctx,[layer],{hits,era:'new',opacity:{a:.5}});
  assert.deepEqual(hits.map(h=>h.id),['f']);assert.deepEqual(drawn,[.4])
 }finally{if(before)global.Path2D=before;else delete global.Path2D}
});

const channel=process.env.ATLAS_TEST_BROWSER;
async function reader(t,viewport,edit){
 const browser=await require('playwright').chromium.launch({channel:channel==='bundled'?undefined:channel});
 t.after(()=>browser.close());
 const page=await browser.newPage({viewport,hasTouch:true,reducedMotion:'reduce'}),errors=[];
 page.setDefaultTimeout(5000);
 page.on('pageerror',err=>errors.push(err.message));
 const pair=sample();edit?.(pair);
 const {data}=build.compile({maps:[pair]});
 const base='http://reader.test/';
 await page.route(base+'**',r=>{
  const file=new URL(r.request().url()).pathname.slice(1);
  const contentType=file.endsWith('.html')?'text/html':file.endsWith('.css')?'text/css':'text/javascript';
  return data.has(file)?r.fulfill({contentType,body:data.get(file)}):r.fulfill({status:404})
 });
 async function load(query=''){
  await page.goto(base+'index.html'+query);
  await page.waitForFunction(()=>window.atlas?.renderer.ready)
 }
 const state=()=>page.evaluate(()=>atlas.layerState());
 return {page,load,state,errors,pair}
}

test('phone layer preview leaves the map visible and shares switches without disclosing a saved name',
 {skip:!channel},async t=>{
 const {page,load,state,errors,pair}=await reader(t,{width:390,height:844});
 await load('?preset=pilot');
 const layers=page.getByRole('button',{name:'Layers',exact:true});
 await layers.tap();
 const map=await page.locator('#chart').boundingBox(),drawer=await page.locator('#drawer').boundingBox();
 assert(map.height>260&&map.y+map.height<=drawer.y+1);
 assert.equal(await page.locator('#layerPreset').inputValue(),'preset-pilot');
 const check=name=>page.getByRole('checkbox',{name,exact:true});
 await check('Market wards').check();
 const slider=page.getByRole('slider',{name:'Market wards opacity'});
 await slider.press('ArrowRight');
 assert.equal(await slider.getAttribute('aria-valuetext'),'57%');
 assert.equal((await state()).opacity.wards,.57);
 await check('Map pins').uncheck();
 const expected=await state();
 await page.locator('.layerSave summary').tap();
 await page.fill('.layerSave input','Private mix');
 await page.getByRole('button',{name:'Save',exact:true}).tap();
 assert.equal(await page.locator('#layerPreset').inputValue(),'saved-0');
 const query=new URL(await page.evaluate(()=>atlas.url())).search;
 assert(!query.includes('Private'));assert.match(query,/opacity=/);
 await load();
 assert.equal((await state()).visibility.wards,false);
 await layers.tap();
 await page.selectOption('#layerPreset',{label:'Private mix'});
 assert.deepEqual(await state(),expected);
 await page.locator('.layerSave summary').tap();
 await page.getByRole('button',{name:'Remove saved combination'}).tap();
 assert.equal(await page.locator('#layerPreset option').filter({hasText:'Private mix'}).count(),0);
 await load(query);assert.deepEqual(await state(),expected);
 await page.locator('#mapKey summary').tap();
 assert.match(await page.innerText('#mapKeyRows'),/Home port/);
 await page.selectOption('#era','charter');
 assert.doesNotMatch(await page.innerText('#mapKeyRows'),/Reef crest/);
 assert.match(await page.innerText('#mapKeyRows'),/First charter boundary/);
 assert.equal(await page.evaluate(()=>atlas.renderer.focus('outer-bank')),false);
 await layers.tap();
 assert.equal(await check('Shoals and reefs').count(),0);
 assert.equal(await page.locator('#layerPreset option[value="preset-pilot"]').count(),0);
 await page.selectOption('#era','survey');
 assert.deepEqual(await state(),expected);
 await page.evaluate(()=>window.dispatchEvent(new Event('beforeprint')));
 assert.match(await page.textContent('#printKey'),/Home port/);
 const exported=sheet(pair.world,pair.art,await state());
 assert.match(exported,/id="layer-wards"[^>]+opacity="0.57"/);
 assert.match(exported,/id="layer-points"[^>]+display:none/);
 await page.getByRole('button',{name:'Restore defaults'}).click();
 assert.equal((await state()).visibility.wards,false);
 assert.equal((await state()).opacity.wards,.56);
 assert.equal((await state()).style.showPins,true);
 assert.deepEqual(errors,[])
});

test('desktop key, transparent paths, unavailable links and blocked storage work without changing a route',
 {skip:!channel},async t=>{
 const {page,load,state,errors}=await reader(t,{width:1220,height:800});
 await page.addInitScript(()=>Object.defineProperty(window,'localStorage',{get:()=>{throw Error('Storage disabled')}}));
 await load('?era=charter&preset=pilot&opacity=goods:2,cargo:no,wards:0.2:bad&hide=coast');
 assert.equal((await state()).visibility.cargo,false);
 assert.equal((await state()).opacity.goods,1);
 assert.equal((await state()).opacity.wards,.56);
 await load('?preset=markets&opacity=wards:0');
 const pick=()=>page.evaluate(()=>{
  const point=atlas.renderer.worldToScreen(255,235);
  return atlas.renderer.pick(point.x,point.y)
 });
 assert.notEqual(await pick(),'reedhaven-survey');
 await page.fill('#search','Reedhaven ward');await page.press('#search','Enter');
 await page.getByRole('button',{name:'Show on map'}).click();
 assert.equal((await state()).opacity.wards,.56);
 await page.getByRole('button',{name:'Close panel'}).click();
 await page.evaluate(()=>atlas.renderer.fit(atlas.world.bounds,12,false));
 assert.equal(await pick(),'reedhaven-survey');
 await page.evaluate(()=>{atlas.planner.setMode('road');atlas.planner.add('reedhaven');atlas.planner.add('saltbell')});
 const miles=await page.evaluate(()=>atlas.planner.trip.distance);
 await page.getByRole('button',{name:'Layers',exact:true}).press('Enter');
 assert.equal(await page.evaluate(()=>document.activeElement.id),'layerPreset');
 const map=await page.locator('#chart').boundingBox(),drawer=await page.locator('#drawer').boundingBox();
 assert(map.x>=drawer.x+drawer.width);
 await page.selectOption('#layerPreset','preset-freight');
 assert.equal(await page.evaluate(()=>atlas.planner.trip.distance),miles);
 assert.equal((await state()).opacity.goods,.8);
 await page.locator('.layerSave summary').click();await page.fill('.layerSave input','On paper');
 await page.getByRole('button',{name:'Save',exact:true}).click();
 assert.match(await page.textContent('#badge'),/cannot save layers/);
 await page.keyboard.press('Escape');
 assert.equal(await page.evaluate(()=>document.activeElement.id),'layersToggle');
 assert.deepEqual(errors,[])
});

test('imported soundings paint and pick a track, a named depth and an area with a real hole',
 {skip:!channel},async t=>{
 const {page,load,errors}=await reader(t,{width:1100,height:800},({world})=>{
  const layer=world.layers.find(g=>g.id==='exploration');
  const depth=layer.features.find(f=>f.x===560&&f.y===569);
  Object.assign(depth,{id:'reading',name:'Eastern reading',kind:'Depth reading'})
 });
 const query='?v=530,540,5&era=survey';
 const probe=([x,y])=>page.evaluate(([x,y])=>{
  const {renderer}=atlas,p=renderer.worldToScreen(x,y),c=document.getElementById('chart');
  const r=c.getBoundingClientRect(),ctx=c.getContext('2d');
  const pixel=Array.from(ctx.getImageData(p.x*c.width/r.width,p.y*c.height/r.height,1,1).data);
  return {x:p.x+r.x,y:p.y+r.y,id:renderer.pick(p.x,p.y),pixel}
 },[x,y]);
 const hole=[532,540],area=[561,540],track=[543,568],reading=[560,569];
 await load(query);
 const holeBefore=await probe(hole),waterBefore=await probe(area);
 assert.equal(waterBefore.id,null);
 await load(query+'&preset=pilot');
 assert.deepEqual(await probe(hole),holeBefore);
 const filled=await probe(area);
 assert.notDeepEqual(filled.pixel,waterBefore.pixel);
 assert.equal(filled.id,'soundings');
 assert.equal((await probe(track)).id,'survey-track');
 assert.equal((await probe(reading)).id,'reading');
 const point=await probe(track);
 await page.mouse.click(point.x,point.y);
 assert.equal(await page.textContent('#place h2'),'The pilot’s log');
 await page.selectOption('#era','charter');
 assert.equal(await page.evaluate(()=>atlas.renderer.focus('survey-track')),false);
 assert.equal(await page.evaluate(()=>atlas.renderer.focus('soundings')),false);
 assert.deepEqual(errors,[])
});
