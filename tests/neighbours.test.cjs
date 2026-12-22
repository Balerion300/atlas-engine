'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const demo=require('../examples/glass-coast/build.cjs');
const {compile}=require('../src/build.cjs'),sheet=require('../src/svg.cjs');

test('check links, dates, symbols and paired framing before writing the reader',()=>{
 for(const [edit,why] of [
  [p=>p.aliases='Old Quay',/aliases/],
  [p=>p.related=[['Pier','missing']],/related entry/],
  [p=>p.dates={survey:{related:[['','brook']]}},/related entry/],
  [p=>p.dates={survey:{icon:'lost'}},/Unknown symbol lost/],
  [p=>p.offset=['1',2],/offset/],
  [p=>p.anchor=[1,Infinity],/anchor/],
  [p=>p.bounds=[0,0,-1,1],/bounds/],
  [p=>p.route='false',/route flag/],
  [(_,w)=>w.redirects={'report-quay':'unmapped'},/redirect/],
  [(_,w)=>w.redirects={'old':'report-quay','report-quay':'reedhaven'},/redirect/],
  [(_,w)=>w.redirects={'brook':'reedhaven'},/redirect/],
  [(_,w)=>w.redirects={'':'reedhaven'},/redirect/],
  [(_,w)=>w.redirects=[],/redirect/],
  [(_,w,a)=>a.symbols.boat={url:'boat.png',detail:{symbol:'lost'}},/Unknown symbol lost/]
 ]){
  const {world,art}=demo();
  edit(world.places[0],world,art);
  assert.throws(()=>compile({maps:[{world,art}]}),why);
 }
});

test('the other volume can find former names and the default survey aliases',()=>{
 const first=demo(),other=demo();
 other.world.id=other.art.world='coast-copy';
 first.world.eras.push('later');
 first.world.places[0].dates={survey:{name:'The Roads',aliases:['East pier']},later:{name:'Port Reed',aliases:['Old jetty']}};
 const {catalog}=compile({maps:[first,other]});
 const [id,name,,aliases]=catalog.maps[0].search.find(([id])=>id==='reedhaven');
 assert.equal(id,'reedhaven');assert.equal(name,'The Roads');
 assert.deepEqual(new Set(aliases),new Set(['Old Quay','East pier','Port Reed','Reedhaven']));
});

test('coordinates stay fixed when neighbouring symbols use opposite anchors',()=>{
 const {world,art}=demo(),port=world.places[0];
 Object.assign(port,{anchor:[.5,1.02],offset:[0,-6]});
 world.places.push({...port,id:'quay',name:'Quay',kind:'village',anchor:[.5,0],offset:[0,6],route:false});
 compile({maps:[{world,art}]});
 const svg=sheet(world,art);
 for(const id of ['reedhaven','quay']){
  const group=svg.split('id="point-'+id+'"')[1].split('</g>')[0];
  assert(group.includes('cx="159" cy="355"'));
 }
});

const channel=process.env.ATLAS_TEST_BROWSER;
test('Glass Coast searches and neighbour links keep both pins in the available map area',
 {skip:!channel},async t=>{
 const browser=await require('playwright').chromium.launch({channel:channel==='bundled'?undefined:channel});
 t.after(()=>browser.close());
 const {data}=compile({maps:[demo()]});
 const page=await browser.newPage({reducedMotion:'reduce'});
 page.setDefaultTimeout(5000);
 await page.route('http://coast.test/**',r=>{
  const f=new URL(r.request().url()).pathname.slice(1);
  return r.fulfill({body:data.get(f),contentType:f.endsWith('.html')?'text/html':f.endsWith('.css')?'text/css':'text/javascript'});
 });
 for(const [width,height] of [[1366,844],[1058,1261],[390,844],[320,640]]){
  await page.setViewportSize({width,height});
  await page.goto('http://coast.test/index.html');
  await page.waitForFunction(()=>window.atlas?.renderer.ready);
  await page.fill('#search','Old Quay');
  await page.press('#search','Enter');
  for(const id of ['reedhaven','spire-hill']){
   if(id==='spire-hill'){
    await page.getByText('Local places',{exact:true}).click();
    await page.getByRole('button',{name:'Spire Hill',exact:true}).click();
   }
   await page.waitForFunction(id=>atlas.selected===id&&atlas.renderer.ready,id);
   const hit=await page.evaluate(()=>{
    const r=atlas.renderer,canvas=document.querySelector('#chart').getBoundingClientRect();
    const drawer=document.querySelector('#drawer').getBoundingClientRect();
    return atlas.world.places.slice(0,2).map(p=>{
     const {x,y}=r.worldToScreen(p.x,p.y),u=x+canvas.left,v=y+canvas.top;
     if(x<0||y<0||x>=canvas.width||y>=canvas.height||u>drawer.left&&u<drawer.right&&v>drawer.top&&v<drawer.bottom)return 'hidden';
     return r.pick(x,y);
    });
   });
   assert.deepEqual(hit,['reedhaven','spire-hill'],width+' '+id);
  }
 }
});
