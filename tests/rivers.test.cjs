'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const demo=require('../examples/glass-coast/build.cjs');
const {compile}=require('../src/build.cjs'),sheet=require('../src/svg.cjs');
const {drawLayers}=require('../src/renderer.js');
const streams=w=>w.layers.find(l=>l.id==='streams');
const sharp=(()=>{try{return require('sharp')}catch{return null}})();

test('bank passes finish before the water, with a single hit per branch',t=>{
 const layer=streams(demo().world),calls=[],hits=[];
 const original=global.Path2D;
 t.after(()=>{if(original)global.Path2D=original;else delete global.Path2D});
 global.Path2D=class{moveTo(){}lineTo(){}};
 const ctx={globalAlpha:1,save(){},restore(){},stroke(path){calls.push([this.strokeStyle,this.lineWidth,path])}};
 layer.features[1].id='feeder';
 layer.style.screen=true;
 drawLayers(ctx,[layer],{style:{ink:'black',paper:'cream',ocean:'teal'},pixelsPerUnit:2,hits});
 assert.deepEqual(calls.map(([color,width])=>[color,Number(width.toFixed(2))]),
  [['cream',3.9],['cream',3.05],['black',3],['black',2.15],['teal',2.35],['teal',1.5]]);
 assert.deepEqual(hits.map(h=>h.id),['brook','feeder']);
 calls.forEach(([, ,p],i)=>assert.equal(p,hits[i%2].path));
 layer.features[1].minZoom=3;
 calls.length=0;
 drawLayers(ctx,[layer],{zoom:2});
 assert.equal(calls.length,3);
 drawLayers(ctx,[layer],{visibility:{streams:false}});
 assert.equal(calls.length,3);
});

test('one editable path supplies the banks in the dated SVG',()=>{
 const {world,art}=demo(),layer=streams(world);
 const xml=sheet(world,art);
 assert.equal(xml.split('id="line-brook"').length,2);
 assert.equal(xml.split('xlink:href="#line-brook"').length,3);
 assert.equal(xml.split('data-id="brook"').length,2);
 assert(xml.indexOf('xlink:href="#line-brook"')<xml.indexOf('id="line-brook"'));
 world.eras.push('dry');
 layer.features[1].available=['survey'];
 const dry=sheet(world,art,{era:'dry'});
 assert(!dry.includes(layer.features[1].d));
 assert(!dry.includes('xlink:href="#line-streams"'));
 assert(dry.includes('xlink:href="#line-brook"'));
 for(const bad of [{},[{}],[{stroke:'red',padding:-1}],[...layer.style.casings].reverse()]){
  assert.throws(()=>compile({maps:[{world,art:{...art,layerStyles:{streams:{casings:bad}}}}]}),/casing/i);
 }
});

// Sample both arms and the end cap. Inking either branch on its own
// over the other would leave a stripe across these samples.
const samples=[[453.75,256],[452,254.25],[455.4,258],[454.65,253.4],[455.35,251.8]];
const water=[136,182,181];
test('Glass Coast SVG has continuous water in both drawing orders',{skip:!sharp},async()=>{
 const {world,art}=demo();
 for(let i=0;i<2;i++){
  const xml=sheet(world,art).replace('width="930" height="680" viewBox="0 0 930 680"',
   'width="320" height="320" viewBox="444 246 20 20"');
  const pixels=await sharp(Buffer.from(xml)).removeAlpha().raw().toBuffer();
  for(const [x,y] of samples){
   const offset=(Math.floor((y-246)*16)*320+Math.floor((x-444)*16))*3;
   assert.deepEqual([...pixels.subarray(offset,offset+3)],water,[x,y].join(','));
  }
  streams(world).features.reverse();
 }
});

const channel=process.env.ATLAS_TEST_BROWSER;
test('browser paints the same uninterrupted junction at close zoom',{skip:!channel},async t=>{
 const browser=await require('playwright').chromium.launch({channel:channel==='bundled'?undefined:channel});
 t.after(()=>browser.close());
 const page=await browser.newPage();
 const {world,art}=demo();
 await page.addScriptTag({path:require.resolve('../src/renderer.js')});
 const colors=await page.evaluate(({layer,style,samples})=>{
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=320;
  const ctx=canvas.getContext('2d');
  ctx.setTransform(16,0,0,16,-444*16,-246*16);
  AtlasRenderer.drawLayers(ctx,[layer],{style,pixelsPerUnit:16});
  return samples.map(([x,y])=>Array.from(ctx.getImageData((x-444)*16,(y-246)*16,1,1).data));
 },{layer:streams(world),style:art.theme,samples});
 for(const color of colors)assert.deepEqual(color,[...water,255]);
});
