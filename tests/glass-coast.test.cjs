'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const path=require('node:path'),fs=require('node:fs');
const {pathToFileURL}=require('node:url');
const sample=require('../examples/glass-coast/build.cjs');
const study=path.resolve(__dirname,'../examples/glass-coast/index.html');

test('editable copies of the example do not share data between builds',()=>{
 const first=sample(),edited=sample();
 edited.world.eras.push('late');
 edited.world.roads['Ridge road'][0][0]+=1;
 edited.art.symbols.port[0]='';
 edited.art.defaults.port='fort';
 assert.deepEqual(sample(),first);
 assert.notDeepEqual(edited,first)
});

test('Lantern Brook reaches the shore in the reader and style study',()=>{
 const {world}=sample(),layers=Object.fromEntries(world.layers.map(l=>[l.id,l.features]));
 const mouth=world.rivers.stops.find(s=>s.id==='mouth').point;
 const brook=world.rivers.reaches.brook.points;
 assert.deepEqual(brook.at(-1),mouth);
 assert(layers.coast.some(f=>f.style.fill==='$land'&&f.d.includes(' '+mouth.join(' ')+' ')));
 const source=fs.readFileSync(study,'utf8');
 const studyPath=source.match(/<path id="brook-line" d="([^"]+)"/)[1];
 const tributary=layers.streams[1].d;
 assert(studyPath.endsWith('T'+mouth.join(' ')));
 assert.equal(source.match(/<path id="brook-feeder" d="([^"]+)"/)[1],tributary);
 assert(brook.some(point=>tributary.endsWith('T'+point.join(' '))))
});

test('style import, reset and failed import preserve the selected journey on mobile',
 {skip:!process.env.ATLAS_TEST_BROWSER},async t=>{
 const browser=await require('playwright').chromium.launch({channel:process.env.ATLAS_TEST_BROWSER==='bundled'?undefined:process.env.ATLAS_TEST_BROWSER});
 t.after(()=>browser.close());
 const page=await browser.newPage({viewport:{width:390,height:844},reducedMotion:'reduce'});
 page.setDefaultTimeout(5000);
 const errors=[];
 page.on('pageerror',err=>errors.push(err.message));
 await page.goto(pathToFileURL(study).href);
 const select=(name,label)=>page.getByRole('combobox',{name}).selectOption({label});
 const flags=page.getByRole('checkbox');
 const caption=()=>page.locator('figcaption').textContent();
 assert.match(await caption(),/Saltbell.*172\.7 miles/);
 await select('Places','Plain dots');
 assert(await flags.isDisabled());
 await select('Places','Survey marks');
 assert(await flags.isEnabled());
 assert(await flags.isChecked());
 await select('Background','Blue hour');
 const downloading=page.waitForEvent('download');
 await page.getByRole('button',{name:'Save style'}).click();
 const download=await downloading;
 const buffer=fs.readFileSync(await download.path());
 const pack=JSON.parse(buffer);
 assert.equal(pack.version,1);
 assert.equal(pack.destination,undefined);
 await select('Destination','Highmere');
 const route=await caption();
 assert.match(route,/Highmere/);
 await page.getByRole('button',{name:'Reset style'}).click();
 assert.equal(await caption(),route);
 assert.equal(await page.locator('#palette').inputValue(),'Sea glass');
 const load=data=>page.locator('#file').setInputFiles({name:'style.json',mimeType:'application/json',buffer:data});
 await load(buffer);
 await page.getByText('Loaded style.json',{exact:true}).waitFor();
 assert.equal(await page.locator('#routeInk').inputValue(),pack.palette[7]);
 assert.equal(await caption(),route);
 await load(Buffer.from('{}'));
 await page.getByText(/Could not read that pack/).waitFor();
 assert.equal(await page.locator('#routeInk').inputValue(),pack.palette[7]);
 assert.equal(await caption(),route);
 assert.deepEqual(errors,[])
});
