'use strict';
// Static catalog compiler. Input adapters own their relative media paths and
// their delivery policies. Never copy a source directory into a release.
const fs=require('node:fs'),path=require('node:path');
const combine=require('./packs.js');
const files=['packs.js','roads.js','renderer.js','travel.js','travel.css','reader.js','reader.css'];
function build({outDir,title='Atlas',maps}){
 const used=new Set();
 if(!Array.isArray(maps)||!maps.length)throw Error('Supply a map');
 const data=new Map();
 function script(filename,name,object){
  data.set(filename,'window.'+name+'='+JSON.stringify(object)+';\n');
  return filename
 }
 const catalog={title,maps:maps.map(({world,art})=>{
  combine(world,art);
  const {id,name,bounds}=world;
  if(!name||used.has(id.toLowerCase()))throw Error('Unnamed or duplicate volume '+id);
  used.add(id.toLowerCase());
  if(!Array.isArray(bounds)||bounds.length!==4||!bounds.every(Number.isFinite)||bounds[2]<=0||bounds[3]<=0)throw Error('Invalid map bounds');
  const ids=new Set();
  for(const p of [...world.places,...(world.labels||[]),...(world.notes||[])]){
   if(!p.id||ids.has(p.id))throw Error('Missing or duplicate entry '+p.id);
   ids.add(p.id)
  }
  for(const [road,stops] of Object.entries(world.roadRules?.sites||{})){
   if(!world.roads?.[road]||!stops.every(k=>world.places.some(p=>p.id===k)))throw Error('Invalid road reference '+road)
  }
  // Only names and IDs travel in the common catalog. A second volume's
  // terrain, evidence, and images stay unloaded until the reader switches.
  const search=maps.length>1&&world.catalogSearch!==false?
   [...world.places,...(world.labels||[]),...(world.notes||[])].filter(p=>p.catalogSearch!==false&&(!p.available||p.available.includes(world.defaultEra)))
    .map(p=>[p.id,p.dates?.[world.defaultEra]?.name||p.name,p.kind,p.aliases||[]]):[];
  return {id,name:world.shortName||name,search,world:script('data/'+id+'.world.js','atlasWorld',world),art:script('data/'+id+'.art.js','atlasArt',art)}
 })};
 script('catalog.js','atlasCatalog',catalog);
 for(const f of files)data.set('engine/'+f,fs.readFileSync(path.join(__dirname,f)));
 data.set('index.html',fs.readFileSync(path.join(__dirname,'reader.html')));
 for(const [name,bytes] of data){
  const dest=path.resolve(outDir,name);
  if(dest===path.join(__dirname,path.basename(name)))throw Error('Choose a separate output directory');
  fs.mkdirSync(path.dirname(dest),{recursive:true});
  fs.writeFileSync(dest,bytes)
 }
 return catalog
}
module.exports=build;
