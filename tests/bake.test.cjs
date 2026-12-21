'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const os=require('node:os');
const path=require('node:path');
const bake=require('../src/bake.cjs');
const sharp=(()=>{try{return require('sharp')}catch{return null}})();
const optional=sharp?{}:{skip:'Install the optional sharp package for pixel tests'};
async function fixture(t,xml){
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'atlas-bake-'));
 const source=path.join(root,'land.svg'),outDir=path.join(root,'tiles');
 t.after(async()=>{
  assert.equal(path.dirname(root),os.tmpdir());
  assert(/^atlas-bake-\w+$/.test(path.basename(root)));
  assert(!(await fs.lstat(root)).isSymbolicLink());
  await fs.rm(root,{recursive:true,maxRetries:4})
 });
 await fs.writeFile(source,xml);
 return {source,outDir}
}
const chart='<svg xmlns="http://www.w3.org/2000/svg" width="300" height="200" viewBox="-20 5 300 200">'+
 '<defs><linearGradient id="tint"><stop stop-color="#020305"/><stop offset="1" stop-color="#ffe4ba"/></linearGradient></defs>'+
 '<rect x="-20" y="5" width="300" height="200" fill="url(#tint)"/></svg>';
test('rejects invalid dimensions, external images and impossible pyramid sizes',async t=>{
 const opts=await fixture(t,chart);
 await assert.rejects(bake({...opts,tileSize:2048,maxLevel:3,maxGrid:1}),/4096/);
 await fs.writeFile(opts.source,'<svg viewBox="1 1 0 0"></svg>');
 await assert.rejects(bake(opts),/positive SVG viewBox/);
 await fs.writeFile(opts.source,'<svg width="4" height="4"><image href="other.png"/></svg>');
 await assert.rejects(bake(opts),/trusted static/);
});
test('wide pyramid preserves gradient positions, one-pixel gutters and frozen grid',optional,async t=>{
 const opts=await fixture(t,chart);
 const result=await bake({...opts,lossless:true,maxLevel:2,maxGrid:1,tileSize:24});
 assert.deepEqual(result.bounds,[-20,5,300,200]);
 assert.deepEqual(result.tiles,{url:'tiles/{z}/{x}-{y}.webp',tileSize:24,bleed:1,maxGrid:1,maxLevel:2,baseCols:3,baseRows:2});
 assert.equal(result.count,54);assert(result.bytes>0);
 const tile=async (z,x,y)=>sharp(await fs.readFile(path.join(opts.outDir,String(z),x+'-'+y+'.webp'))).ensureAlpha().raw().toBuffer({resolveWithObject:true});
 const a=await tile(0,0,0),b=await tile(0,1,0),c=await tile(0,0,1);
 const pixel=({data,info},x,y)=>data.subarray((y*info.width+x)*4,(y*info.width+x+1)*4);
 assert.equal(a.info.width,26);assert.equal((await tile(2,5,3)).info.height,50);
 assert.deepEqual(pixel(a,0,0),pixel(a,1,1));
 assert.equal(pixel(a,1,1)[3],255);
 assert.deepEqual(pixel(a,25,9),pixel(b,1,9));
 assert.deepEqual(pixel(a,24,9),pixel(b,0,9));
 assert.deepEqual(pixel(a,12,25),pixel(c,12,1));
 assert(pixel(a,12,10)[0]<pixel(b,12,10)[0]);
 await assert.rejects(bake(opts),/new or empty/);
});
test('vertical sheet, interruption cleanup and transparent margins',optional,async t=>{
 const opts=await fixture(t,"<svg xmlns='http://www.w3.org/2000/svg' viewBox='10 20 100 200'><path fill='#777' d='M10 20h100v100H10Z'/></svg>");
 const args={...opts,tileSize:32,maxLevel:0};
 await assert.rejects(bake({...args,onProgress(){throw Error('cancelled')}}),/cancelled/);
 assert.deepEqual(await fs.readdir(opts.outDir),[]);
 const result=await bake(args);
 assert.equal(result.tiles.baseRows,2);assert.equal(result.count,2);
 const image=sharp(await fs.readFile(path.join(opts.outDir,'0','0-1.webp')));
 assert((await image.metadata()).hasAlpha);
});
