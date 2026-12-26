'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {create,drawLayers}=require('../src/renderer.js');

// In-memory canvas recorder for the Node suite. The real browser tests also
// exercise image decode, text metrics and Path2D hit testing.
class Shape{
 constructor(d){this.d=d}
 lineTo(){} moveTo(){} arc(){} closePath(){}
}
global.Path2D=Shape;
function host(){
 const calls=[],images=[],frames=new Map(),idle=new Map(),keys=new Map();
 let id=0;
 const schedule=(list,fn)=>{list.set(++id,fn);return id};
 function step(list=frames){
  for(const [key,fn] of [...list]){list.delete(key);fn(100)}
 }
 const ctx=new Proxy({globalAlpha:1,measureText:s=>({width:s.length*8}),
  fill:p=>calls.push(['fill',p?.d]),stroke:p=>calls.push(['stroke',p?.d]),
  fillText:(s)=>calls.push(['text',s]),drawImage:(im)=>calls.push(['image',im.src]),
  isPointInPath:()=>true,isPointInStroke:()=>true
 },{get:(obj,key)=>obj[key]??(()=>{})});
 const win={
  addEventListener(){},removeEventListener(){},devicePixelRatio:1,
  navigator:{},performance:{now:()=>0},requestAnimationFrame:fn=>schedule(frames,fn),
  cancelAnimationFrame:n=>frames.delete(n),setTimeout:fn=>schedule(idle,fn),clearTimeout:n=>idle.delete(n),
  Image:class{constructor(){images.push(this);this.naturalWidth=512;this.naturalHeight=512}}
 };
 const canvas={
  style:{},clientWidth:1000,clientHeight:500,
  ownerDocument:{defaultView:win,baseURI:'file:///demo/index.html',createElement:()=>({getContext:()=>ctx})},
  getContext:()=>ctx,getBoundingClientRect:()=>({left:0,top:0,width:1000,height:500}),
  hasAttribute:()=>true,addEventListener:(k,fn)=>keys.set(k,fn),removeEventListener:k=>keys.delete(k)
 };
 function pointer(name,x,y,n=1){keys.get(name)({type:name,button:0,pointerId:n,clientX:x,clientY:y})}
 return {canvas,ctx,calls,images,step,idle,pointer,keys}
}
const bounds=[-100,-50,400,200];
const close=(a,b)=>assert(Math.abs(a-b)<1e-8,a+' differs from '+b);
test('a drawer may fit a map below overview zoom while regular zoom retains its floor',()=>{
 const h=host(),r=create(h.canvas,{bounds},{frameMinZoom:.15});
 r.setView({zoom:.4});close(r.getView().zoom,.4);
 r.zoomAt(1.5);close(r.getView().zoom,.6);
 r.fit();r.zoomAt(.25);close(r.getView().zoom,1);
 r.destroy()
});
test('fit, pan, cursor zoom, fractional positions and restore use CSS pixels',()=>{
 const h=host(),r=create(h.canvas,{bounds},{style:{fitPadding:0}});
 h.step();
 assert.deepEqual(r.getView(),{x:100,y:50,width:1000,height:500,zoom:1,pixelsPerUnit:2.5});
 const anchor=r.screenToWorld(708,183);
 r.zoomAt(2.5,708,183);
 const pos=r.worldToScreen(anchor.x,anchor.y);
 close(pos.x,708);close(pos.y,183);
 const state=r.getView();
 r.fit([0,0,100,150],0);close(r.getView().pixelsPerUnit,500/150);
 r.setView(state);assert.deepEqual(r.getView(),state);
 r.setScene({bounds,labels:[]});assert.deepEqual(r.getView(),state);
 r.destroy();assert.equal(h.keys.size,0)
});
test('adaptive visibility, selection, rank and hit boxes follow the current scene',()=>{
 const h=host(),places=[{id:'b',name:'Minor',x:100,y:50,rank:5},{id:'a',name:'Central',x:100,y:50,rank:1}];
 const r=create(h.canvas,{bounds,places,labels:[{name:'Sea',x:184,y:60,minZoom:2}]});
 h.step();assert.equal(r.pick(500,250),'a');assert.equal(r.stats().labels,1);
 r.setSelection('b');r.zoomAt(2);h.step();assert.equal(r.pick(500,250),'b');assert.equal(r.stats().labels,2);
 r.setStyle({showLabels:false});h.step();assert.equal(r.stats().labels,0);
 r.setSelection(null);r.setScene({bounds,places:[{id:'p',x:100,y:50,icon:'v',offset:[60,0]}],
  symbols:{v:{anchor:[.5,1],viewBox:[0,0,50,40],paths:[{d:'M0 0H50V40Z',fill:'$accent'}]}}});
 h.step();assert.equal(r.pick(560,225),'p');assert.equal(r.pick(500,250),'p');
 r.destroy()
});
test('two shoreline marks can share a survey point across zooms and alternate drawings',()=>{
 const h=host(),art={viewBox:[0,0,50,40],paths:[{d:'M0 0H50V40Z'}]};
 const sites=[
  {id:'reedhaven',anchor:[.5,1.02],offset:[0,-6]},
  {id:'quay',anchor:[.5,0],offset:[0,6]}
 ].map(p=>({...p,x:100,y:50,icon:'v'}));
 const r=create(h.canvas,{bounds,places:sites,symbols:{v:{...art,detail:{zoom:4,symbol:'port'}},port:art}});
 for(const zoom of [1,3.9,4,40])for(const selected of sites){
  r.setSelection(selected.id);r.setView({x:100,y:50,zoom});h.step();
  const {x,y}=r.worldToScreen(100,50);
  assert.equal(r.pick(x,y),selected.id);
  assert.equal(r.pick(x,y-21),'reedhaven');
  assert.equal(r.pick(x,y+21),'quay');
 }
 r.destroy();
});
test('geometry layer toggles and detail thresholds apply to drawing and picking',()=>{
 const h=host(),d='M0 0H200V100H0Z';
 const layers=[{id:'ground',minZoom:2,features:[{id:'island',bounds:[0,0,200,100],style:{fill:'$paper'},d}]}];
 drawLayers(h.ctx,layers,{zoom:3});assert.deepEqual(h.calls,[['fill',d]]);
 const r=create(h.canvas,{bounds,layers});
 h.step();assert.equal(r.pick(500,250),null);
 r.zoomAt(2);h.step();assert.equal(r.pick(500,250),'island');
 r.setLayers({ground:false});h.step();assert.equal(r.pick(500,250),null);
 r.destroy()
});
test('file URLs, gutters, rectangular tile matrices and adjacent-level lookahead',()=>{
 const h=host(),tiles={url:'s/{z}/{x}-{y}.webp',tileSize:512,baseCols:2,baseRows:1,maxGrid:1,maxLevel:3,bleed:1};
 const r=create(h.canvas,{bounds,baseURL:'art/',tiles});
 h.step();
 assert.deepEqual(h.images.map(im=>im.src),['file:///demo/art/s/0/0-0.webp','file:///demo/art/s/0/1-0.webp']);
 for(const im of h.images)im.onload();
 h.step();assert.equal(r.ready,true);h.step(h.idle);
 assert(h.images.slice(2).some(im=>im.src.includes('/s/1/')));
 r.zoomAt(4);h.step();assert.equal(r.stats().level,2);
 assert(h.images.some(im=>im.src.includes('/s/2/')));
 r.destroy();assert(h.images.every(im=>!im.onload))
});
test('click consumption, pinch anchor, drag and freehand strokes remain independent',()=>{
 const h=host(),events=[];
 const r=create(h.canvas,{bounds,places:[{id:'p',name:'Port',x:100,y:50}]},
 {onPoint:p=>{events.push(p.id);return true},onSelect:()=>assert.fail('consumed click')});
 h.step();h.pointer('pointerdown',500,250);h.pointer('pointerup',500,250);
 assert.deepEqual(events,['p']);
 h.pointer('pointerdown',450,250);h.pointer('pointerdown',550,250,2);
 h.pointer('pointermove',400,250);h.pointer('pointermove',600,250,2);
 h.pointer('pointerup',600,250,2);h.pointer('pointerup',400,250);
 close(r.getView().zoom,2);close(r.getView().x,100);
 h.pointer('pointerdown',100,200);h.pointer('pointermove',200,200);h.pointer('pointerup',200,200);
 assert(r.getView().x<100);
 let stroke;
 r.setDrawing(true,points=>{stroke=points});
 h.pointer('pointerdown',200,250);h.pointer('pointermove',220,250);h.pointer('pointerup',240,250);
 assert.equal(stroke.length,3);close(stroke[0][1],50);
 assert.equal(events.length,1);r.destroy()
});

test('a review diamond belongs to the clickable label, never to the place name',()=>{
 const h=host(),p={id:'shinglewatch',name:'Shinglewatch',x:100,y:50,placementReview:'Verify the bank.'};
 const renderer=require('../src/renderer.js'),style={...renderer.defaults,showReviews:true};
 const label=()=>renderer.layout(h.ctx,[p],[],{bounds},style,{width:1000,height:500,zoom:1},
  (x,y)=>({x:(x+100)*2.5,y:(y+50)*2.5}),null).texts[0];
 const flagged=label();assert(flagged.flag>0);assert.equal(flagged.words,p.name);
 style.showReviews=false;const plain=label();
 close(flagged.bounds[2]-plain.bounds[2],flagged.flag);
 assert.equal(plain.flag,0);assert.equal(plain.words,p.name);
 const r=create(h.canvas,{bounds,places:[p]},{style:{fitPadding:0}});
 h.step();assert.equal(r.pick(flagged.bounds[0]+2,flagged.v),p.id);
 r.destroy()
});

test('a short jetty inset avoids the selected Glass Coast pin on a narrow chart',()=>{
 const h=host();h.canvas.clientWidth=390;
 const route={id:'jetty',points:[[49,163],[50,163]],sketch:{caption:'Reedhaven jetty'}};
 const place={id:'spire-hill',name:'Spire Hill',x:195,y:250};
 const r=create(h.canvas,{bounds:[0,0,390,500],places:[place],layers:[{id:'roads',features:[route]}]},{style:{fitPadding:0}});
 r.setSelection(place.id);h.step();
 assert(h.calls.some(([k,v])=>k==='text'&&v===route.sketch.caption));
 assert.equal(r.pick(195,250),place.id);
 assert.equal(r.pick(191,76),route.id);
 r.destroy()
});

test('Glass Coast short route sketch respects zoom, labels and layer visibility',()=>{
 const h=host(),route={id:'jetty',points:[[159,355],[160,355]],sketch:{caption:'Reedhaven jetty',minZoom:3}}
 const r=create(h.canvas,{bounds:[0,0,930,680],layers:[{id:'roads',features:[route]}]})
 function painted(view){
  h.calls.length=0;r.setView(view);h.step()
  return h.calls.some(([k,v])=>k==='text'&&v==='Reedhaven jetty')
 }
 const v={x:159,y:355,zoom:8}
 assert.equal(painted({...v,zoom:2}),false)
 assert.equal(painted(v),true)
 r.setLayers({roads:false});assert.equal(painted(v),false)
 r.setLayers({roads:true});r.setStyle({showLabels:false});assert.equal(painted(v),false)
 r.destroy()
})
