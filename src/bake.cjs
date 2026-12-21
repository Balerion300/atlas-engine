'use strict';
// A build-time helper only. The reader needs neither Node nor sharp.
const fs=require('node:fs/promises');
const path=require('node:path');
const fail=message=>{throw new TypeError(message)};
const integer=(n,min,max,key)=>{
 if(!Number.isInteger(n)||n<min||n>max)fail(key+' must be an integer in '+min+'…'+max);
 return n
};
function parse(source){
 const xml=source.replace(/^\uFEFF/,'').replace(/^\s*<\?xml[^?]*\?>/,'').replace(/<!--[\s\S]*?-->/g,'').trim();
 const root=xml.match(/^<svg\b([^>]*)>/i);
 if(!root||!/<\/svg>\s*$/i.test(xml))fail('Expected one self-contained SVG document');
 if(/<!DOCTYPE|<!ENTITY|<(?:script|foreignObject)\b|@import|\bhref\s*=\s*['"](?!#|data:image\/(?:jpeg|png|webp);base64,)|url\(\s*['"]?(?!['"#\s])/i.test(xml))
  fail('Use a trusted static SVG with local fragment references and embedded raster images only');
 const attr=key=>root[1].match(new RegExp('\\s'+key+'\\s*=\\s*(["\\\'])(.*?)\\1','i'))?.[2];
 const px=key=>Number(attr(key)?.replace(/px$/i,''));
 const box=attr('viewBox')?.trim().split(/[\s,]+/).map(Number)||[0,0,px('width'),px('height')];
 if(box.length!==4||!box.every(Number.isFinite)||box[2]<=0||box[3]<=0)fail('Supply a positive SVG viewBox or dimensions in pixels');
 // Preserve nested viewports, gradients, patterns and percentage units by
 // rendering the same full sheet under a small translated window each time.
 const rest=root[1].replace(/\s(?:x|y|viewBox|width|height|preserveAspectRatio)\s*=\s*(["']).*?\1/gi,'');
 return {box,rest,content:xml.slice(root[0].length)}
}
function plan(box,options){
 let {baseCols,baseRows}=options;
 if(baseCols==null&&baseRows==null){
  // Recognise simple aspect ratios without filling the coarsest level with
  // dozens of tiles. The reader always restores the exact world dimensions.
  for(let n=1;n<=6;n++){
   const k=n*box[2]/box[3];
   if(Math.abs(k-Math.round(k))<1e-8&&k>=1&&k<=6){baseCols=Math.round(k);baseRows=n;break}
  }
 }
 baseCols=integer(baseCols??1,1,64,'baseCols');
 baseRows=integer(baseRows??1,1,64,'baseRows');
 const tileSize=integer(options.tileSize??512,16,4096,'tileSize');
 const maxLevel=integer(options.maxLevel??3,0,12,'maxLevel');
 const maxGrid=integer(options.maxGrid??maxLevel,0,maxLevel,'maxGrid');
 if(tileSize*2**(maxLevel-maxGrid)>4096)fail('The biggest tile exceeds 4096 px. Increase maxGrid or reduce tileSize');
 const url=options.url??'tiles/{z}/{x}-{y}.webp';
 if(typeof url!=='string'||!url.endsWith('{z}/{x}-{y}.webp'))fail('Tile URL must end in {z}/{x}-{y}.webp');
 const levels=[];
 for(let z=0;z<=maxLevel;z++){
  const n=2**Math.min(maxGrid,z);
  levels.push({z,cols:baseCols*n,rows:baseRows*n,size:tileSize*2**Math.max(0,z-maxGrid)})
 }
 return {tiles:{url,tileSize,baseCols,baseRows,maxLevel,maxGrid,bleed:1},levels,
  count:levels.reduce((n,l)=>n+l.cols*l.rows,0)}
}
function codec(){
 try{return require('sharp')}catch(e){
  throw new Error('SVG baking requires the optional sharp package in this Node environment.',{cause:e})
 }
}
function tilePixels(pixels,W,x,y,side){
 const out=Buffer.allocUnsafe(4*side*side);
 for(let row=0;row<side;row++){
  const offset=4*(W*(y+row)+x);
  pixels.copy(out,4*side*row,offset,offset+4*side)
 }
 return out
}
async function bake(options={}){
 const {source,outDir,onProgress}=options;
 if(typeof source!=='string'||!source||typeof outDir!=='string'||!outDir)fail('Provide source and outDir paths');
 const doc=parse(await fs.readFile(source,'utf8'));
 const {tiles,levels,count}=plan(doc.box,options);
 const quality=integer(options.quality??88,1,100,'quality');
 const format={quality,lossless:options.lossless===true,effort:4,alphaQuality:100};
 const sharp=options.sharp||codec();
 const dest=path.resolve(outDir);
 await fs.mkdir(dest,{recursive:true});
 if((await fs.lstat(dest)).isSymbolicLink()||(await fs.readdir(dest)).length)fail('Choose a new or empty tile directory');
 const created=[],dirs=[];
 let bytes=0;
 try{
  for(const {z,cols,rows,size} of levels){
   const folder=path.join(dest,String(z));
   await fs.mkdir(folder);dirs.push(folder);
   const batch=Math.max(1,Math.floor(2048/size));
   for(let j=0;j<rows;j+=batch)for(let i=0;i<cols;i+=batch){
    const nx=Math.min(batch,cols-i),ny=Math.min(batch,rows-j);
    const W=nx*size+2,H=ny*size+2;
    const window='<svg xmlns="http://www.w3.org/2000/svg" width="'+W+'" height="'+H+'">'+
     '<svg x="'+(1-i*size)+'" y="'+(1-j*size)+'" width="'+cols*size+'" height="'+rows*size+
     '" viewBox="'+doc.box.join(' ')+'" preserveAspectRatio="none"'+doc.rest+'>'+doc.content+'</svg>';
    const {data,info}=await sharp(Buffer.from(window)).ensureAlpha().raw().toBuffer({resolveWithObject:true});
    if(info.channels!==4||info.width!==W||info.height!==H)throw Error('Unexpected raster dimensions');
    // Internal gutters sample the adjacent cell. Outermost gutters repeat
    // the terminal row or column, including the corners and alpha channel.
    for(let k=0;k<H;k++){
     const left=k*W*4,right=left+(W-1)*4;
     if(!i)data.copy(data,left,left+4,left+8);
     if(i+nx===cols)data.copy(data,right,right-4,right)
    }
    if(!j)data.copy(data,0,W*4,W*8);
    if(j+ny===rows)data.copy(data,(H-1)*W*4,(H-2)*W*4,(H-1)*W*4);
    for(let y=0;y<ny;y++)for(let x=0;x<nx;x++){
     const side=size+2;
     const pixels=tilePixels(data,W,x*size,y*size,side);
     const image=await sharp(pixels,{raw:{width:side,height:side,channels:4}}).webp(format).toBuffer();
     const file=path.join(folder,(x+i)+'-'+(y+j)+'.webp');
     const handle=await fs.open(file,'wx');
     created.push(file);
     try{await handle.writeFile(image)}finally{await handle.close()}
     bytes+=image.length
    }
    await onProgress?.({level:z,written:created.length,count,bytes})
   }
  }
  return {bounds:doc.box,tiles,count,bytes}
 }catch(error){
  // Only release files opened by this invocation. Never replace a previous
  // generation or recursively remove a caller-owned output directory.
  for(const file of created)await fs.unlink(file).catch(()=>{});
  for(const dir of dirs)await fs.rmdir(dir).catch(()=>{});
  throw error
 }
}
module.exports=bake;
module.exports.bake=bake;
