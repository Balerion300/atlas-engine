'use strict';
// A single atomic ledger contains current changes and one rollback. The base
// packs, distribution and downloaded proposal are never edited by this module.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const Project=require('../editor/project.js');
const digest=value=>crypto.createHash('sha256').update(JSON.stringify(value)).digest('hex');
const guard=(ok,msg)=>{if(!ok)throw Error(msg)};
function atomic(file,text){
 const dir=path.dirname(file);fs.mkdirSync(dir,{recursive:true});
 const temp=path.join(dir,'.'+path.basename(file)+'.'+crypto.randomUUID()+'.tmp');
 const handle=fs.openSync(temp,'wx',0o600);
 try{
  try{fs.writeFileSync(handle,text,'utf8');fs.fsyncSync(handle)}finally{fs.closeSync(handle)}
  fs.renameSync(temp,file)
 }finally{if(fs.existsSync(temp))fs.unlinkSync(temp)}
}
// A revision identifies the map inputs. Presentation, tour stops and the
// opening camera can change without altering a registered coordinate.
const inputs=({id,maps,terrain,channels,links})=>digest([id,maps,terrain,channels,links]);
const format='atlas-ledger/2';
const signature=({checksum,...body})=>digest(body);
const revision=(base,edits)=>edits.length?digest([base,edits]):base;
const read=file=>fs.existsSync(file)?fs.readFileSync(file,'utf8'):null;
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);

// Fingerprint the original source, including single-map handles discarded
// on entry to the linked editor. Only digests and record names go to disk.
function fingerprints(config,project){
 const out={};
 for(const [side,{world:w,art,editor}] of config.maps.entries()){
  const stamp=(name,value)=>{out[(side+1)+' · '+name]=digest(value)};
  stamp('chart registration',[w.id,art.id,art.world,w.bounds,w.milesPerUnit,w.eras,w.defaultEra]);
  const layers=[...w.layers||[],...art.layers||[]];
  const places=new Map(w.places.map(p=>[p.id,p]));
  const shapes=Object.entries(editor?.shapes||{});
  const sites=new Set(),moved=new Set(),symbols=new Set(),features=new Set(),fields=new Set();
  const routes={road:new Set(),river:new Set()};
  let terrain=false,network=false,channels=false;
  for(const [index,op] of project.edits.entries()){
   if(op.side!==side&&!op.pair&&op.type!=='pair')continue;
   const {type,id}=op;
   if(['move','offset','anchor','size','facts','icon','shield','add','pair'].includes(type)){
    sites.add(id);
    if(type==='move'){moved.add(id);network=true}
    if(op.key)symbols.add(op.key)
    if(['icon','shield','pair','anchor'].includes(type)){
     const p=places.get(id),arm=art.shields?.[id],icons=art.byPlace?.[id];
     for(const era of op.era==='*'?w.eras:[op.era]){
      const date=p?.dates?.[era];
      if(type==='anchor'){
       if(!p||!Project.visible(p,era))continue;
       const key=date?.icon||p.icon||date?.symbol||icons?.[era]||icons?.['*']||art.defaults?.[p.kind];
       if(typeof key==='string'){
        symbols.add(key);
        const detail=art.symbols?.[key]?.detail?.symbol;
        if(typeof detail==='string')symbols.add(detail)
       }
       continue
      }
      const prior=type==='shield'?(typeof arm==='string'?arm:arm?.[era]||arm?.['*'])||date?.shield||p?.shield:
       date?.icon||p?.icon||icons?.[era]||icons?.['*']||art.defaults?.[p?.kind];
      if(typeof prior==='string')symbols.add(prior)
     }
    }
   }else if(type==='route'){
    const r=op.edit;
    if(r.kind==='channel'){
     channels=true;fields.add(r.key.split('/')[0])
    }else{
     network=true;
     const keys=routes[r.kind];keys.add(r.key);
     if(r.action==='rename')keys.add(r.name);
     if(r.place)sites.add(r.place);
     for(const link of r.links||[])if(link.place)sites.add(link.place);else keys.add(link.key)
    }
   }else if(type==='layer')fields.add(id);
   else if(type==='base')stamp('background',[config.terrain?.[side],editor?.background,art.sheet,art.tiles]);
   else if(['shape','remove','label','erase','paint'].includes(type)){
    if(type!=='label'&&!(type==='remove'&&w.labels?.some(l=>l.id===id)))terrain=true;
    if(type==='erase'){
     for(const [key,s] of shapes)if(!['road','river','sea'].includes(s.tool))features.add(key)
    }else features.add(id||project.report[index].id)
   }else throw Error('No source comparison for '+type+'.')
  }
  for(const id of sites){
   const p=places.get(id),byPlace=art.byPlace?.[id],shields=art.shields?.[id];
   stamp('place '+id,[p,byPlace,shields,art.sizes?.[id],art.defaults?.[p?.kind],w.redirects?.[id],config.links?.includes(id)??false]);
   if(moved.has(id)){
    stamp('access '+id,[w.sea?.ports?.filter(s=>s.id===id),w.rivers?.stops?.filter(s=>s.id===id)]);
    for(const [key,ids] of Object.entries(w.roadRules?.sites||{}))if(ids.includes(id))routes.road.add(key)
   }
  }
  for(const key of symbols)stamp('symbol '+key,[art.symbols?.[key],art.sizes?.[key]]);
  if(terrain){
   const ground=config.terrain?.[side];
   stamp('terrain tools',[ground,editor?.ground,editor?.next,editor?.locked,editor?.targets,editor?.roles]);
   if(ground?.landLayer)fields.add(ground.landLayer)
  }
  if(channels)for(const id of config.channels?.[side]||[]){
   const before=layers.find(l=>l.id===id),after=project.maps[side].layers.find(l=>l.id===id);
   if(!same(before,after))fields.add(id)
  }
  for(const id of fields){
   const layer=layers.find(l=>l.id===id),ids=new Set(layer?.features?.map(f=>f.id));
   const controls=shapes.filter(([key])=>ids.has(key));
   stamp('layer '+id,[layer,controls,w.groups?.find(l=>l.id===id),art.layerStyles?.[id],config.channels?.[side]?.includes(id)])
  }
  for(const id of features){
   const layer=project.maps[side].byId(id)?.layer?.id;
   const original=layers.find(l=>l.id===layer);
   const parts=layers.flatMap(l=>(l.features||[]).filter(f=>f.id===id||f.artGroup===id).map(f=>[l.id,f]));
   stamp('feature '+id,[editor?.shapes?.[id],parts,w.labels?.find(l=>l.id===id),layer,original?.style,original?.clipPath])
  }
  if(!network)continue;
  const end=project.maps[side].world,rules=w.roadRules||{},water=w.rivers||{};
  // Moving a pin or junction can move other roads or tributaries too.
  for(const [k,line] of Object.entries(w.roads||{}))if(!same(line,end.roads?.[k]))routes.road.add(k);
  for(const [k,line] of Object.entries(water.reaches||{}))if(!same(line,end.rivers?.reaches?.[k]))routes.river.add(k);
  for(const [kind,keys] of Object.entries(routes))for(const key of keys){
   const road=kind==='road',raw=road?w.roads?.[key]:water.reaches?.[key];
   const points=road?raw:raw?.points;
   const handles=shapes.filter(([id,s])=>s.tool===kind&&(s.key===key||id===key));
   const painted=[];
   if(points)for(const l of layers)for(const f of l.features||[]){
    const match=(road?f.roadKey:f.reach)===key||handles.some(([id])=>id===f.id)||
     f.points?.length===points.length&&(same(f.points,points)||same(f.points.slice().reverse(),points));
    if(match)painted.push([l.id,f])
   }
   const atSite=(rules.sites?.[key]||[]).map(id=>{
    const p=places.get(id);return [id,p?.x,p?.y,p?.available]
   });
   const joins=road?[atSite,rules.available?.[key],rules.approachLimits?.[key],rules.maxApproach,
    rules.sharedEnds?.filter(c=>c.roads.includes(key)),rules.connections?.filter(c=>c.roads.includes(key)),
    rules.junctions?.filter(pair=>pair.includes(key))]:
    [water.stops?.filter(s=>s.reach===key),Object.entries(water.reaches||{}).filter(([,r])=>r.parent===key)];
   stamp(kind+' '+key,[raw,handles,painted,joins])
  }
 }
 return out
}
function readSession(source,ledger,rebasing=false){
 const file=path.resolve(ledger),initial=read(file),hash=inputs(source);
 const config={...source,revision:source.revision||hash};
 const data=initial!==null?JSON.parse(initial):{format,project:config.id,source:config.revision,current:[],previous:null};
 const legacy=data?.format==='atlas-ledger/1';
 guard((legacy||data?.format===format)&&data.project===config.id&&Array.isArray(data.current)&&
  (data.previous===null||Array.isArray(data.previous)),'Unrecognized local edit ledger.');
 if(initial!==null){
  const checksum=legacy?digest([data.project,data.source,data.current,data.previous]):signature(data);
  guard(data.checksum===checksum,'The edit ledger has changed outside the review tool.');
  guard(legacy||data.generation&&data.guards?.current&&data.inputs,'Missing registered source information.')
 }
 if(rebasing){
  guard(initial!==null&&!legacy,'Rebase needs an accepted ledger with original source fingerprints.');
  guard(data.source!==config.revision,'Rebase needs a new source revision.')
 }else if(initial!==null){
  const matching=data.source===config.revision||legacy&&!source.revision&&data.source===digest(source);
  guard(matching&&(legacy||data.inputs===hash),'The registered source has changed. Review the saved operations against the new source before rebuilding.')
 }
 const replay=edits=>new Project(config).load({format:Project.format,project:config.id,revision:config.revision,edits});
 function proposal(action,staged,current,previous,guards,log){
  const next=structuredClone({format,project:config.id,source:config.revision,inputs:hash,current,previous,guards});
  const token=digest([action,file,initial,next]).slice(0,16),target=revision(config.revision,current);
  for(const [index,line] of staged.report.entries()){
   log.push((index+1)+'. '+line.type+' · '+line.name+(line.era?' · '+line.era:''));
   for(const {side,text} of line.changes)log.push('   '+staged.maps[side].world.name+'   '+text);
   if(line.reason)log.push('   '+line.reason)
  }
  function accept(code){
   guard(code===token,'Use the review code for this exact set of changes.');
   guard(inputs(source)===hash&&(source.revision||hash)===next.source,'The registered source has changed since review.');
   fs.mkdirSync(path.dirname(file),{recursive:true});
   const lock=file+'.lock',fd=fs.openSync(lock,'wx',0o600);
   try{
    guard(read(file)===initial,'Another review has changed this project. Reopen the current maps.');
    // Even a return to the identical source gets a fresh browser draft.
    next.generation=crypto.randomUUID();next.checksum=signature(next);
    atomic(file,JSON.stringify(next,null,2)+'\n')
   }finally{fs.closeSync(fd);fs.unlinkSync(lock)}
   return target
  }
  return {token,accept,log:log.join('\n'),staged,rollback:action==='rollback',revision:target}
 }
 return {config,data,initial,file,replay,proposal}
}
function open(source,ledger){
 const {config,data,initial,file,replay,proposal}=readSession(source,ledger);
 const applied=replay(data.current);
 const active={...config,...data.current.length?{maps:applied.packs(),links:[...applied.links]}:{},
  revision:revision(config.revision,data.current),draftKey:initial===null?config.revision:data.generation||digest(initial)};
 function review(input){
  const rollback=input===null;
  guard(!rollback||data.previous!==null,'There is no previous generation.');
  const staged=rollback?replay(data.previous):new Project(active).load(input);
  const changes=rollback?data.previous:[...data.current,...staged.edits];
  guard(rollback||staged.edits.length,'The change list is empty.');
  // Rebuild every accepted operation from its original registration.
  const complete=rollback?staged:replay(changes);
  guard(digest(staged.packs())===digest(complete.packs()),'Rebuilt maps differ from the preview.');
  const title=rollback?'Restore the previous generation':'Apply '+staged.edits.length+' local edit'+(staged.edits.length===1?'':'s');
  const log=[config.title||config.id,title,'Revision '+active.revision];
  if(rollback)log.push('Replace '+data.current.length+' saved changes with '+changes.length+'.');
  return proposal(rollback?'rollback':'apply',staged,changes,data.current,
   {current:fingerprints(config,complete),previous:data.guards?.current||fingerprints(config,applied)},log)
 }
 return {config:active,applied,review,count:data.current.length,canUndo:data.previous!==null,file}
}
function rebase(source,ledger){
 const {config,data,replay,proposal}=readSession(source,ledger,true);
 const log=[config.title||config.id,'Rebase '+data.current.length+' accepted edits','From '+data.source,'To '+config.revision];
 function verify(slot){
  const staged=replay(data[slot]),before=data.guards[slot],after=fingerprints(config,staged);
  const conflicts=[...new Set([...Object.keys(before),...Object.keys(after)])].filter(k=>before[k]!==after[k]);
  guard(!conflicts.length,'Changed source records on chart '+conflicts.join(', ')+'.');
  return staged
 }
 let staged;
 try{staged=verify('current')}catch(error){throw Error('Rebase conflict. '+error.message)}
 let previous=data.previous;
 if(previous!==null){
  try{verify('previous');log.push('The previous generation remains available for rollback.')}
  catch(error){
   log.push('The previous generation cannot be restored on this source and will be dropped on acceptance. '+error.message);
   previous=null
  }
 }
 return proposal('rebase',staged,data.current,previous,
  {current:data.guards.current,previous:previous===null?null:data.guards.previous},log)
}
function launcher(config,{base='',assets='',solo='index.html',extras='',shelf=null}={}){
 const safe=value=>JSON.stringify(value).replaceAll('<','\\u003c');
 const attr=value=>value.replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;');
 const page=fs.readFileSync(path.resolve(__dirname,'../editor/linked.html'),'utf8');
 const block='<script type="application/json" id="registered">'+safe(config)+'</script>'+
  (shelf?'\n<script type="application/json" id="shelf">'+safe(shelf)+'</script>':'')+extras;
 return page.replace('<!-- local-base -->',()=>base?'<base href="'+attr(base)+'">':'')
  .replace(/(src|href)="([a-z-]+\.(?:js|css))"/g,(_,k,v)=>k+'="'+attr(assets+v)+'"')
  .replace('href="index.html"',()=> 'href="'+attr(solo)+'"')
  .replace('<!-- registered-project -->',()=>block)
}
module.exports={open,rebase,launcher,digest,inputs,atomic};
