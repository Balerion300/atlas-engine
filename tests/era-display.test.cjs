'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const path=require('node:path');
const sheet=require('../src/svg.cjs');

function fixture(){
 const world={id:'delta',name:'Delta',schema:1,version:'1.0.0',bounds:[0,0,800,400],
  eras:['early','late'],defaultEra:'early',milesPerUnit:null,
  places:[
   {id:'wharf',name:'Wharf',kind:'port',x:110,y:190},
   {id:'gate',name:'Gate',kind:'fort',x:320,y:190},
   {id:'spire',name:'Spire',kind:'tower',x:600,y:190,shield:'reed'}
  ],
  labels:[{id:'flats',name:'Salt flats',x:300,y:80,available:['early']}],
  layers:[{id:'works',features:[
   {id:'canal',name:'Ship canal',points:[[100,300],[600,300]],available:['late']},
   {id:'road',name:'Highway',points:[[110,190],[320,190]]}
  ]}]
 };
 const symbols=Object.fromEntries(['crown','fish','reed','wave'].map(key=>[key,{url:key+'.svg',width:12,height:12}]));
 const art={id:'ink',schema:1,version:'1.0.0',world:world.id,worldVersion:world.version,symbols,
  shields:{wharf:'fish',gate:{'*':'wave',late:'crown'},spire:{late:'wave'}}};
 return {world,art}
}
const expected={early:['fish','wave','reed'],late:['fish','crown','wave']};

test('editable sheets resolve dated features, labels and shield fallbacks',()=>{
 const {world,art}=fixture();
 for(const [era,keys] of Object.entries(expected)){
  const xml=sheet(world,art,{era});
  assert.equal(xml.includes('data-id="flats"'),era==='early');
  assert.equal(xml.includes('data-id="canal"'),era==='late');
  assert.ok(xml.includes('data-id="road"'));
  for(const [i,p] of world.places.entries()){
   const group=xml.split('id="shield-'+p.id+'"')[1]?.split('</g>')[0];
   assert.ok(group?.includes('xlink:href="#symbol-'+keys[i]+'"'),era+' '+p.id)
  }
 }
});

const channel=process.env.ATLAS_TEST_BROWSER;
test('reader search, renderer and shield cards follow the same era as the sheet',{skip:!channel},async t=>{
 const browser=await require('playwright').chromium.launch({channel:channel==='bundled'?undefined:channel});
 t.after(()=>browser.close());
 const page=await browser.newPage({reducedMotion:'reduce'}),{world,art}=fixture();
 page.setDefaultTimeout(5000);
 const catalog={title:'Test',maps:[{id:world.id,name:world.name,world:'world.js',art:'art.js'}]};
 const scripts={'catalog.js':['atlasCatalog',catalog],'world.js':['atlasWorld',world],'art.js':['atlasArt',art]};
 await page.route('http://reader.test/**',r=>{
  const file=path.basename(new URL(r.request().url()).pathname);
  if(file.endsWith('.svg'))return r.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12"><circle r="5" cx="6" cy="6"/></svg>'});
  if(scripts[file]){
   const [key,pack]=scripts[file];
   return r.fulfill({contentType:'text/javascript',body:'window.'+key+'='+JSON.stringify(pack)})
  }
  return r.fulfill({path:path.resolve(__dirname,'../src',file==='index.html'?'reader.html':file)})
 });
 await page.goto('http://reader.test/index.html');
 await page.waitForFunction(()=>window.atlas?.renderer.ready);
 for(const era of ['early','late','early']){
  await page.selectOption('#era',era);
  for(const item of [...world.labels,...world.layers[0].features]){
   const present=!item.available||item.available.includes(era);
   assert.equal(await page.evaluate(id=>atlas.renderer.focus(id),item.id),present);
   await page.fill('#search',item.name);
   assert.equal(await page.locator('#matches button').count(),present?1:0)
  }
  const images=await page.evaluate(()=>atlas.world.places.map(p=>{
   atlas.inspect(p.id,false);
   return document.querySelector('#place img.shield')?.getAttribute('src')
  }));
  assert.deepEqual(images,expected[era].map(key=>key+'.svg'))
 }
});
