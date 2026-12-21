'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {execFileSync}=require('node:child_process');
const {pathToFileURL}=require('node:url');

const channel=process.env.ATLAS_TEST_BROWSER;
test('CLI starter opens offline with linked artwork, dated names and a measured road',
 {skip:!channel},async t=>{
 const temp=fs.realpathSync(os.tmpdir());
 const dir=fs.mkdtempSync(path.join(temp,'atlas-cli-browser-'));
 let browser;
 t.after(async()=>{
  try{await browser?.close()}finally{
   assert.equal(path.dirname(dir),temp);
   assert.match(path.basename(dir),/^atlas-cli-browser-\w+$/);
   assert(!fs.lstatSync(dir).isSymbolicLink());
   assert.equal(fs.realpathSync(dir),dir);
   fs.rmSync(dir,{recursive:true,maxRetries:3});
   assert(!fs.existsSync(dir))
  }
 });
 // Use a working directory outside the checkout, including a space in the project path.
 const project=path.join(dir,'Bell Island'),dist=path.join(project,'dist');
 const cli=path.resolve(__dirname,'../scripts/atlas.cjs');
 const run=command=>execFileSync(process.execPath,[cli,command,project],{cwd:dir,encoding:'utf8'});
 run('init');
 const file=path.join(project,'map.json');
 const map=JSON.parse(fs.readFileSync(file,'utf8'));
 const boat='<svg xmlns="http://www.w3.org/2000/svg" width="48" height="32" viewBox="0 0 48 32">'+
  '<path fill="#285660" d="M2 21H46L36 30H12Z M23 2V18H6Z"/><path fill="#b44b25" d="M26 5L41 18H26Z"/></svg>';
 const sheet='<svg xmlns="http://www.w3.org/2000/svg" width="500" height="340" viewBox="0 0 500 340">'+
  '<rect width="500" height="340" fill="#1853aa"/></svg>';
 fs.writeFileSync(path.join(project,'media','boat.svg'),boat);
 fs.writeFileSync(path.join(project,'media','sheet.svg'),sheet);
 map.art.symbols.boat={url:'media/boat.svg',width:48,height:32};
 map.art.sheet='media/sheet.svg';
 fs.writeFileSync(file,JSON.stringify(map,null,2));
 run('build');
 assert.equal(fs.readFileSync(path.join(dist,'media','boat.svg'),'utf8'),boat);
 assert.equal(fs.readFileSync(path.join(dist,'media','sheet.svg'),'utf8'),sheet);
 const svg=fs.readFileSync(path.join(dist,'map.svg'),'utf8');
 assert.match(svg,/href="media\/boat\.svg"/);

 browser=await require('playwright').chromium.launch({channel:channel==='bundled'?undefined:channel});
 const page=await browser.newPage({offline:true,reducedMotion:'reduce'});
 page.setDefaultTimeout(5000);
 const errors=[];
 page.on('pageerror',err=>errors.push(err.message));
 page.on('requestfailed',req=>errors.push(req.url()));
 page.on('request',req=>{if(/^https?:/.test(req.url()))errors.push(req.url())});
 await page.goto(pathToFileURL(path.join(dist,'index.html')).href);
 await page.waitForFunction(()=>window.atlas?.renderer.ready);
 const sheets=await page.evaluate(xml=>{
  const doc=new DOMParser().parseFromString(xml,'image/svg+xml');
  return [...doc.querySelectorAll('g')].filter(g=>g.getAttribute('inkscape:groupmode')==='layer'&&
   g.getAttribute('inkscape:label')==='Base sheet').map(g=>g.querySelector('image')?.getAttribute('xlink:href'))
 },svg);
 assert.deepEqual(sheets,['media/sheet.svg']);
 // Local file images can prevent direct canvas readback. Sample one displayed pixel in open water.
 const clip=await page.locator('#chart').evaluate(canvas=>{
  const rect=canvas.getBoundingClientRect();
  const pt=window.atlas.renderer.worldToScreen(45,45);
  return {x:Math.floor(rect.left+pt.x),y:Math.floor(rect.top+pt.y),width:1,height:1}
 });
 const png=await page.screenshot({clip,scale:'css'});
 const pixel=await page.evaluate(async bytes=>{
  const bitmap=await createImageBitmap(new Blob([new Uint8Array(bytes)],{type:'image/png'}));
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=1;
  const ctx=canvas.getContext('2d');
  ctx.drawImage(bitmap,0,0);
  bitmap.close();
  return [...ctx.getImageData(0,0,1,1).data]
 },[...png]);
 assert.deepEqual(pixel,[24,83,170,255]);
 const search=async name=>{
  await page.fill('#search',name);
  await page.press('#search','Enter');
  await page.locator('#place').getByRole('heading',{name,exact:true}).waitFor()
 };
 await search('Bell Quay');
 const image=page.getByRole('img',{name:'Bell Quay',exact:true});
 await image.evaluate(img=>img.decode());
 assert.deepEqual(await image.evaluate(img=>[img.currentSrc,img.naturalWidth,img.naturalHeight]),
  [pathToFileURL(path.join(dist,'media','boat.svg')).href,48,32]);
 await search('Watch Hill');
 await page.selectOption('#era',{label:'First survey'});
 assert.equal(await page.textContent('#place h2'),'Bare Hill');
 await page.getByRole('button',{name:'Journey',exact:true}).click();
 await page.selectOption('[data-key="mode"]',{label:'Road'});
 for(const label of ['Bell Quay','Bare Hill']){
  await page.selectOption('[data-key="stop"]',{label});
  await page.getByRole('button',{name:'Add',exact:true}).click()
 }
 assert.match(await page.textContent('[data-key="total"]'),/^34 mi\b/);
 assert.deepEqual(errors,[])
});
