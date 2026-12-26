'use strict';
// Static catalog compiler. Input adapters own their relative media paths and
// their delivery policies. Never copy a source directory into a release.
const combine=require('./packs.js');
const {materialize}=require('./symbol-import.cjs');
const {validatePlacement}=require('./placement.cjs');
const files=['packs.js','roads.js','renderer.js','travel.js','travel.css','reader.js','reader.css'];
const text=value=>typeof value==='string'&&value.trim().length>0;
const pair=v=>Array.isArray(v)&&v.length===2&&v.every(Number.isFinite);
const frame=b=>Array.isArray(b)&&b.length===4&&b.every(Number.isFinite)&&b[2]>0&&b[3]>0;
const validKey=id=>typeof id==='string'&&/^[a-z0-9][a-z0-9._-]*$/i.test(id);

function checkRedirects(redirects,ids){
 if(redirects===undefined)return;
 if(!redirects||typeof redirects!=='object'||Array.isArray(redirects))throw Error('Invalid world.redirects');
 for(const [old,id] of Object.entries(redirects)){
  if(!validKey(old)||ids.has(old)||!ids.has(id))throw Error('Invalid redirect '+old+' to '+id);
 }
}

// Keep the same symbol checks for JS adapters and projects built from JSON.
function checkArtwork(world,art){
 const symbol=key=>{
  if(key!=='dot'&&!(typeof key==='string'&&Object.hasOwn(art.symbols||{},key)))
   throw Error('Unknown symbol '+key+'. Define it in art.symbols or use dot.');
 };
 for(const spec of Object.values(art.symbols||{})){
  if(spec?.anchor!=null&&!pair(spec.anchor))throw Error('Invalid symbol anchor');
  if(spec?.detail)symbol(spec.detail.symbol);
 }
 for(const key of Object.values(art.defaults||{}))symbol(key);
 for(const assignment of Object.values(art.byPlace||{}))Object.values(assignment).forEach(symbol);
 const places=new Set(world.places.map(p=>p.id));
 for(const [id,variants] of Object.entries(art.shields||{})){
  if(!places.has(id))throw Error('Unknown shield location '+id);
  if(typeof variants==='string')symbol(variants);
  else for(const [date,key] of Object.entries(variants)){
   if(date!=='*'&&!world.eras.includes(date))throw Error('Unknown shield date '+date+' for '+id);
   symbol(key)
  }
 }
 for(const p of [...world.places,...(world.labels||[])]){
  for(const record of [p,...Object.values(p.dates||{})]){
   if(record.icon)symbol(record.icon);
   if(record.shield)symbol(record.shield);
   if(record.anchor!=null&&!pair(record.anchor))throw Error('Invalid anchor for '+p.id);
   if(record.offset!=null&&!pair(record.offset))throw Error('Invalid offset for '+p.id);
   if(record.bounds!=null&&!frame(record.bounds))throw Error('Invalid view bounds for '+p.id);
   if(record.route!=null&&typeof record.route!=='boolean')throw Error('Invalid route flag for '+p.id);
  }
 }
}
function readerArt(art){
 if(!art.symbols)return art;
 const symbols={...art.symbols};
 for(const [key,item] of Object.entries(symbols)){
  if(item&&Object.hasOwn(item,'svg')){
   const {svg,...visible}=item;
   symbols[key]=visible;
  }
 }
 return {...art,symbols}
}
// The desktop builder and the offline editor share validation and redaction.
function compileData({title='Atlas',maps,welcome}){
 const used=new Set();
 if(!Array.isArray(maps)||!maps.length)throw Error('Supply a map');
 const data=new Map();
 function script(filename,name,object){
  data.set(filename,{name,object});
  return filename
 }
 const catalog={title,maps:maps.map(({world,art})=>{
  art=materialize(art);
  const volume=combine(world,art);
  const {id,name,bounds}=world;
  if(!name||used.has(id.toLowerCase()))throw Error('Unnamed or duplicate volume '+id);
  used.add(id.toLowerCase());
  if(!frame(bounds))throw Error('Invalid map bounds');
  const ids=new Set(),references=[];
  function entry(p,selectable=true){
   if(selectable){
    if(!validKey(p.id)||ids.has(p.id))throw Error('Missing, invalid or duplicate entry '+p.id);
    ids.add(p.id)
   }
   if(p.available!=null&&(!Array.isArray(p.available)||p.available.some(e=>!world.eras.includes(e))))
    throw Error('Unknown era for '+(p.id||'feature'));
   for(const date of Object.keys(p.dates||{})){
    if(!world.eras.includes(date))throw Error('Unknown date '+date+' for '+p.id)
   }
   if(selectable)for(const record of [p,...Object.values(p.dates||{})]){
    if(record.aliases!=null&&(!Array.isArray(record.aliases)||!record.aliases.every(text)))
     throw Error('Invalid aliases for '+p.id);
    if(record.related!=null){
     if(!Array.isArray(record.related))throw Error('Invalid related list for '+p.id);
     for(const link of record.related)references.push([p.id,link]);
    }
   }
  }
  for(const p of [...world.places,...(world.labels||[]),...(world.notes||[])])entry(p);
  // The reader indexes named features alongside places. An ambiguous key
  // would otherwise replace a place in search and shared view links.
  for(const layer of volume.layers){
   for(const feature of layer.features||[])entry(feature,!!(feature.id&&feature.name))
  }
  for(const [owner,link] of references){
   if(!Array.isArray(link)||link.length!==2||!text(link[0])||!ids.has(link[1]))
    throw Error('Invalid related entry for '+owner);
  }
  checkRedirects(world.redirects,ids);
  checkArtwork(world,art);
  validatePlacement(world);
  for(const [road,stops] of Object.entries(world.roadRules?.sites||{})){
   if(!world.roads?.[road]||!stops.every(k=>world.places.some(p=>p.id===k)))throw Error('Invalid road reference '+road)
  }
  // Only search fields travel in the common catalog. A second volume's
  // terrain, evidence, and images stay unloaded until the reader switches.
  const absent=new Set([...volume.layers,...world.groups||[]]
   .filter(g=>g.available&&!g.available.includes(world.defaultEra)).map(g=>g.id));
  const search=maps.length>1&&world.catalogSearch!==false?
   [...world.places,...(world.labels||[]),...(world.notes||[])].filter(p=>p.catalogSearch!==false&&
     (!p.available||p.available.includes(world.defaultEra))&&!absent.has(p.dates?.[world.defaultEra]?.layer??p.layer))
    .map(p=>{
     const current=p.dates?.[world.defaultEra],name=current?.name||p.name;
     const aliases=new Set([...(p.aliases||[]),...(current?.aliases||[]),p.name,...Object.values(p.dates||{}).map(d=>d.name)]);
     return [p.id,name,p.kind,[...aliases].filter(a=>a&&a!==name)]
    }):[];
  // Measurement constraints and alternate print artwork are build inputs.
  const {placementChecks,...readerWorld}=world;
  return {id,name:world.shortName||name,search,world:script('data/'+id+'.world.js','atlasWorld',readerWorld),art:script('data/'+id+'.art.js','atlasArt',readerArt(art))}
 })};
 if(welcome){
  if(!welcome.title||!Array.isArray(welcome.maps)||welcome.maps.length!==maps.length||
     new Set(welcome.maps.map(m=>m.id)).size!==maps.length||
     welcome.maps.some(m=>!m.title||!catalog.maps.some(v=>v.id===m.id)))throw Error('Welcome cards must match the volumes');
  catalog.welcome=welcome
 }
 script('catalog.js','atlasCatalog',catalog);
 return {catalog,data}
}
function compile(options){
 const fs=require('node:fs'),path=require('node:path');
 const {catalog,data}=compileData(options),{title}=catalog;
 for(const [name,item] of data)data.set(name,'window.'+item.name+'='+JSON.stringify(item.object)+';\n');
 for(const f of files)data.set('engine/'+f,fs.readFileSync(path.join(__dirname,f)));
 data.set('engine/LICENSE',fs.readFileSync(path.join(__dirname,'../LICENSE')));
 const titleText=String(title).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
 data.set('index.html',fs.readFileSync(path.join(__dirname,'reader.html'),'utf8').replace('<title>Atlas</title>',()=>'<title>'+titleText+'</title>'));
 return {catalog,data}
}
function build({outDir,...options}){
 const fs=require('node:fs'),path=require('node:path');
 const {catalog,data}=compile(options);
 for(const [name,bytes] of data){
  const dest=path.resolve(outDir,name);
  if(dest===path.join(__dirname,path.basename(name)))throw Error('Choose a separate output directory');
  fs.mkdirSync(path.dirname(dest),{recursive:true});
  fs.writeFileSync(dest,bytes)
 }
 return catalog
}
module.exports=build;
module.exports.compile=compile;
module.exports.compileData=compileData;
