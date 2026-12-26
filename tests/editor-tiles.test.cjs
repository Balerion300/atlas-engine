'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {createMedia}=require('../src/renderer.js');
const sample=require('../examples/glass-coast/build.cjs');
const combinePacks=require('../src/packs.js'),exportSVG=require('../src/svg.cjs');

// Exercise file URL interpolation and the queue without a server or a timer.
function loader(options={}){
 const loads=[],draws=[],errors=[],timers=new Set();
 let repaints=0;
 const win={
  navigator:{connection:{saveData:options.saveData}},
  setTimeout(fn){timers.add(fn);return fn},clearTimeout(fn){timers.delete(fn)},
  Image:class{constructor(){loads.push(this);this.naturalWidth=514;this.naturalHeight=514}}
 };
 const ctx={save(){},restore(){},resetTransform(){},drawImage:(img,...box)=>draws.push([img.src,...box])};
 const cache=createMedia(win,{cacheMB:options.cacheMB,onError:e=>errors.push(e.message)},()=>repaints++);
 const {world}=sample(),bounds=[-100,-50,...world.bounds.slice(2)];
 const camera={x:365,y:290,width:500,height:400,pixelsPerUnit:.5};
 const url=relative=>new URL(relative,'file:///Glass%20Coast/editor/index.html').href;
 const tiles={url:url('tiles/{z}/{x}-{y}.webp'),baseCols:2,maxLevel:3,maxGrid:1,tileSize:512,bleed:1};
 function paint(view=camera){
  draws.length=0;cache.begin();cache.terrain(ctx,tiles,bounds,view,1);cache.end()
 }
 return {loads,draws,errors,timers,cache,paint,camera,tiles,url,
  get repaints(){return repaints},
  idle(){for(const fn of timers)fn();timers.clear()}}
}

test('Glass Coast uses sparse replacements and falls back to original tiles on absent or broken overrides',()=>{
 const h=loader(),{cache,loads,draws,errors,url}=h;
 h.tiles.overrides={'0/1-0':url('patch/right.webp'),'1/0-0':url('patch/west.webp')};
 h.paint();assert.equal(cache.ready,false);
 assert.deepEqual(loads.map(i=>i.src),[url('tiles/0/0-0.webp'),url('patch/right.webp')]);
 loads[0].onload();loads[1].onerror();h.paint();
 assert.equal(errors.length,1);assert.match(errors[0],/right\.webp/);
 assert.equal(loads[2].src,url('tiles/0/1-0.webp'));assert.equal(cache.ready,false);
 loads[2].onload();h.paint();assert.equal(cache.ready,true);
 assert.deepEqual(draws.map(d=>d.slice(1)),[[1,1,512,512,18,30,232,340],[1,1,512,512,250,30,233,340]]);
 // Adjacent levels prefetch their overrides. A late decode after clear()
 // must not repaint the replacement project or revive the previous queue.
 h.idle();assert.equal(cache.ready,true);assert.equal(cache.stats().running,2);
 for(let i=3;i<loads.length;i++)loads[i].onload();
 assert(loads.some(i=>i.src===url('patch/west.webp')));
 assert(!loads.some(i=>i.src===url('tiles/1/0-0.webp')));
 h.paint({...h.camera,pixelsPerUnit:1});assert.equal(cache.stats().level,1);
 assert(draws.some(d=>d[0]===url('patch/west.webp')));
 h.paint({...h.camera,pixelsPerUnit:3});
 assert(draws.some(d=>d[0].includes('/1/')),'keep parents visible until finer tiles arrive');
 const before=h.repaints,stale=loads.at(-1).onload;
 cache.clear();stale();assert.equal(h.repaints,before);
 assert.equal(cache.stats().running,0);assert.equal(cache.stats().images,0);assert.equal(cache.stats().bytes,0);
 assert.equal(h.timers.size,0);assert(loads.every(i=>!i.onload&&!i.onerror));
 cache.dispose()
});

test('a tile with no decoded pixels never reaches the canvas',()=>{
 const h=loader();
 h.paint();h.loads[0].naturalWidth=0;
 for(const i of h.loads)i.onload();
 h.paint();
 assert.equal(h.draws.length,1);assert.equal(h.errors.length,1);
 h.loads[1].complete=false;h.paint();assert.equal(h.draws.length,0);
 h.cache.dispose()
});

test('data saving suppresses lookahead and a small cache steps down past the last grid split',()=>{
 const h=loader({saveData:true,cacheMB:6});
 h.paint();for(const image of h.loads)image.onload();
 h.paint();assert(h.cache.ready);assert.equal(h.timers.size,0);
 h.paint({...h.camera,x:245,y:141,pixelsPerUnit:6});
 assert.equal(h.cache.stats().level,2);
 h.cache.dispose();assert.equal(h.cache.stats().running,0)
});

test('a failed replacement cannot trigger a redraw loop when the base grid fills the cache',()=>{
 const h=loader({cacheMB:1.75});
 h.tiles.overrides={'0/0-0':h.url('lost.webp')};
 h.paint();h.loads[0].onerror();h.loads[1].onload();
 h.paint();h.loads[2].onload();
 for(let i=0;i<3;i++)h.paint();
 assert(h.cache.ready);assert.equal(h.loads.length,3);assert.equal(h.draws.length,2);
 h.cache.dispose()
});

test('a tunnel hides road ink and casings without trimming the editable path or changing the journey',()=>{
 const {world,art}=sample(),road=world.layers.find(l=>l.id==='roads');
 const points=structuredClone(world.roads['Ridge road']);
 art.theme.clipSheet=true;
 road.clipPath='M0 0H930V680H0Z M360 220H400V290H360Z';
 road.clipRule='evenodd';road.style.casings=[{stroke:'white',padding:2}];
 const xml=exportSVG(world,art);
 assert(xml.includes('<clipPath id="clip-roads"><path d="'+road.clipPath+'" clip-rule="evenodd" fill-rule="evenodd"/></clipPath>'));
 assert.match(xml,/id="layer-roads"[^>]+clip-path="url\(#trim-sheet\)">\s*<g clip-path="url\(#clip-roads\)"><g inkscape:label="Casing 1">/);
 assert(xml.includes('M159 355L185 297L253 288L287 249L340 252L389 253L428 272'));
 assert.deepEqual(world.roads['Ridge road'],points);
 road.clipRule='cutout';assert.throws(()=>combinePacks(world,art),/evenodd/);
 road.clipRule='nonzero';delete road.clipPath;assert.throws(()=>combinePacks(world,art),/clipPath/);
 road.clipPath='<path/>';assert.throws(()=>combinePacks(world,art),/path data/)
});

const channel=process.env.ATLAS_TEST_BROWSER;
const browserOptions={skip:!channel,timeout:60000};
const shell='<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1">'+
 '<style>body{margin:0}main{position:relative;width:100vw;height:65vh}main+main{height:35vh}'+
 'canvas{position:absolute;inset:0;width:100%;height:100%}</style>'+
 '<main><canvas></canvas><canvas></canvas></main>'.repeat(2);
const patch='#1775a1',west='#dcc55e',sea='#688197',line='#a9341a';
async function setup(t,phone){
 const browser=await require('playwright').chromium.launch({channel:channel==='bundled'?undefined:channel});
 const errors=[],requested=[];
 t.after(async()=>{await browser.close();assert.deepEqual(errors,[])});
 const page=await browser.newPage(phone?{viewport:{width:390,height:844},hasTouch:true,isMobile:true,deviceScaleFactor:2}:
  {viewport:{width:1080,height:840}});
 page.setDefaultTimeout(7500);page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',route=>{
  const file=new URL(route.request().url()).pathname;
  if(file==='/')return route.fulfill({contentType:'text/html',body:shell});
  requested.push(file);
  const fill=({'/patch.svg':patch,'/sheet.svg':sea,'/port.svg':'#012345','/seal.svg':'#21ba44','/flag.svg':'#763491'})[file]
    ||(file.startsWith('/tiles/0/')?west:'#dd8866');
  const svg='<svg xmlns="http://www.w3.org/2000/svg" width="514" height="514"><rect width="514" height="514" fill="'+fill+'"/></svg>';
  return route.fulfill({contentType:'image/svg+xml',body:svg})
 });
 await page.goto('https://studio.test/');
 await page.addScriptTag({content:require('../scripts/editor.cjs')()});
 for(const name of ['ink','stamps','model','board']){
  await page.addScriptTag({content:fs.readFileSync(path.join(__dirname,'../editor/'+name+'.js'),'utf8')})
 }
 await page.evaluate(({line})=>{
  const {world,art}=AtlasKit.sample(),url=s=>new URL(s,location.href).href;
  world.bounds=[-200,-100,1300,950];world.labels=[];
  for(const l of world.layers)l.visible=false;
  const points=[[-185,75],[50,75]];
  world.layers.push({id:'guide',features:[{id:'guide-line',points}],
   clipPath:'M-200 -100H1100V850H-200Z M-75 0H-5V120H-75Z',clipRule:'evenodd',
   style:{stroke:line,width:24,casings:[{stroke:'#fffcef',padding:4}]}});
  art.tiles={url:url('tiles/{z}/{x}-{y}.svg'),tileSize:512,maxLevel:2,maxGrid:1,baseCols:2,baseRows:2,bleed:1,
   overrides:{'0/1-0':url('patch.svg')}};
  art.symbols.port={url:url('port.svg'),width:52,height:32,size:48,anchor:[.2,.9]};
  art.symbols.seal={url:url('seal.svg')};art.symbols.flag={url:url('flag.svg')};
  art.shields={reedhaven:{survey:'seal',charter:'flag'}};
  world.places[0].dates={charter:{name:'New Quay',x:215,y:313}};
  const mirror=structuredClone({world,art});
  delete mirror.art.tiles;mirror.art.sheet=url('sheet.svg');
  const [canvas,overlay,sheet,guide]=document.querySelectorAll('canvas');
  const shared={tool:'select',selected:'reedhaven',era:'survey'};
  window.board=new AtlasBoard(canvas,overlay,{map:new AtlasDraft({world,art}),showTerrain:false,maxZoom:170,...shared});
  board.map.shapes['guide-line']={tool:'road',nodes:points};
  window.second=new AtlasBoard(sheet,guide,{map:new AtlasDraft(mirror),maxZoom:64,...shared});
  board.onOverlay=c=>{c.fillStyle='#ff3300';c.fillRect(6,6,6,6)};
  window.color=(canvas,x,y,dpr)=>'#'+Array.from(canvas.getContext('2d').getImageData(Math.floor(x*dpr),Math.floor(y*dpr),1,1).data)
    .slice(0,3).map(n=>n.toString(16).padStart(2,'0')).join('');
  window.pixel=(b,x,y)=>color(b.sheet,...b.screen([x,y]),b.dpr)
 },{line});
 await page.waitForFunction(()=>board.ready&&second.ready);
 return {page,requested}
}
for(const phone of [false,true])test('Glass Coast sheet and tile boards share editor coordinates on '+(phone?'phone':'desktop'),browserOptions,async t=>{
 const {page,requested}=await setup(t,phone);
 assert(!requested.some(s=>s.startsWith('/tiles/')||s==='/patch.svg'));
 assert.equal(await page.evaluate(()=>pixel(second,-110,15)),sea);
 await page.evaluate(()=>{board.ui.showTerrain=true;board.draw()});
 await page.waitForFunction(()=>board.ready);
 const first=await page.evaluate(()=>{
  const m=board.layout.marks.find(t=>t.p.id==='reedhaven'),[x,y,w,h]=m.main;
  const center=b=>color(board.sheet,b[0]+b[2]/2,b[1]+b[3]/2,board.dpr);
  return {west:pixel(board,-110,15),east:pixel(board,970,15),line:pixel(board,-110,75),
   overlay:color(board.overlay,8,8,board.dpr),port:center(m.main),seal:center(m.seal),
   aligned:Math.abs(x+w*.2-m.origin.x)<1e-6&&Math.abs(y+h*.9-m.origin.y)<1e-6,
   hit:board.hit([x+w/2,y+h/2]),level:board.stats().level}
 });
 assert.deepEqual(first,{west,east:patch,line,overlay:'#ff3300',port:'#012345',seal:'#21ba44',aligned:true,hit:'reedhaven',level:0});
 assert(requested.includes('/patch.svg'));assert(!requested.includes('/tiles/0/1-0.svg'));
 const crossing=await page.evaluate(()=>{
  const canvas=document.createElement('canvas');board.sheet.parentElement.append(canvas);
  const reader=AtlasKit.renderer.create(canvas,{bounds:board.map.world.bounds,layers:[board.map.layers.at(-1)]});
  const hit=x=>{
   const screen=reader.worldToScreen(x,75);
   return [reader.pick(screen.x,screen.y),board.hit(board.screen([x,75]))??null]
  };
  const result={open:hit(-110),hidden:hit(-35),pixel:pixel(board,-35,75)};
  reader.destroy();canvas.remove();return result
 });
 assert.deepEqual(crossing,{open:['guide-line','guide-line'],hidden:[null,null],pixel:west});
 const printed=await page.evaluate(async()=>{
  const {art}=AtlasKit.sample();art.theme.clipSheet=true;
  const xml=AtlasKit.svg(board.map.world,art,{legend:false}),img=new Image();
  img.src=URL.createObjectURL(new Blob([xml],{type:'image/svg+xml'}));
  try{
   await img.decode();
   const out=document.createElement('canvas');
   out.width=img.naturalWidth;out.height=img.naturalHeight;out.getContext('2d').drawImage(img,0,0);
   return [color(out,90,175,1),color(out,165,175,1)]
  }finally{URL.revokeObjectURL(img.src)}
 });
 assert.deepEqual(printed,[line,sample().art.theme.ocean]);
 await page.evaluate(()=>{
  board.ui.era='charter';board.setView({x:215,y:313,zoom:300});
  second.setView(board.getView())
 });
 await page.waitForFunction(()=>board.ready&&second.ready);
 const zoomed=await page.evaluate(()=>{
  const m=board.layout.marks.find(t=>t.p.id==='reedhaven'),b=m.seal;
  const {width,height}=board.getView(),at=[width*.41,height*.44],q=board.world(at);
  const result={zoom:board.zoom,mirror:second.zoom,level:board.stats().level,name:m.p.name,
   anchor:[m.origin.x-width/2,m.origin.y-height/2],seal:color(board.sheet,b[0]+b[2]/2,b[1]+b[3]/2,board.dpr)};
  board.zoomAt(.5,at);
  result.focused=board.screen(q).every((n,i)=>Math.abs(n-at[i])<1e-7);
  board.setView({zoom:.05});result.minimum=board.zoom;
  board.destroy();second.destroy();result.images=board.stats().images+second.stats().images;
  return result
 });
 assert.deepEqual(zoomed,{zoom:170,mirror:64,level:2,name:'New Quay',anchor:[0,0],seal:'#763491',focused:true,minimum:.45,images:0})
});
