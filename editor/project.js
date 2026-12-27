'use strict';
// A project is two trusted map packs. The portable file contains only the
// user's operations. It cannot change a media URL, a script or the base maps.
const AtlasProject=(()=>{
 const node=typeof module!=='undefined'&&module.exports;
 const Draft=node?require('./model.js'):AtlasDraft;
 const Network=node?require('./network.js'):AtlasNetwork;
 const Channels=node?require('./channels.js'):AtlasChannels;
 const Ground=node?require('./ground.js'):AtlasGround;
 const Symbols=node?require('../src/symbol-import.cjs'):AtlasKit.symbols;
 const {ink,tools}=Draft,copy=structuredClone;
 const format='atlas-edits/1';
 const need=(test,message)=>{if(!test)throw Error(message)};
 const has=(o,k)=>o&&Object.hasOwn(o,k);
 const bare=o=>o&&typeof o==='object'&&!Array.isArray(o);
 const isKey=s=>typeof s==='string'&&s.length<=160&&/^[a-z0-9][a-z0-9._-]*$/i.test(s)&&!has(Object.prototype,s)&&s!=='prototype';
 const short=(s,n=180)=>typeof s==='string'&&s.trim().length>0&&s.length<=n&&!/[\x00-\x1f\x7f]/.test(s);
 const finite=(v,min,max)=>Number.isFinite(v)&&v>=min&&v<=max;
 const vector=p=>Array.isArray(p)&&p.length===2&&p.every(x=>Number.isFinite(x));
 const xy=p=>[p.x,p.y];
 const ids=m=>m.world.places.map(p=>p.id);
 const location=(m,id)=>m.world.places.find(p=>p.id===id);
 const visible=(p,era)=>p&&(!p.available||p.available.includes(era));
 const clean=value=>Math.round(value*1e6)/1e6;
 const fmt=p=>p.map(ink.round).join(', ');
 const writable=['name','description','holder','status','note','kind'];
 const drawings=['icon','shield'];
 function fields(o,keys){
  need(bare(o)&&Object.keys(o).every(k=>keys.includes(k)),'Unexpected field in edit.');
 }
 function inspect(value,depth=0){
  need(depth<90,'The change file is nested too deeply.');
  if(typeof value==='number')need(Number.isFinite(value),'Invalid number in edits.');
  if(value&&typeof value==='object')for(const [k,v] of Object.entries(value)){
   need(!['__proto__','prototype','constructor'].includes(k),'Reserved field in edits.');
   inspect(v,depth+1)
  }
 }
 function parse(json){
  need(typeof json==='string'&&new TextEncoder().encode(json).length<=25000000,'Open an edits file up to 25 MB.');
  const doc=JSON.parse(json.replace(/^\uFEFF/,''));inspect(doc);
  fields(doc,['format','project','revision','edits']);
  need(doc.format===format&&isKey(doc.project)&&short(doc.revision,256)&&Array.isArray(doc.edits)&&doc.edits.length<=5000,'Choose an Atlas edits file.');
  return doc
 }
 function bounds(map,p){
  const [x,y,w,h]=map.world.bounds;
  need(vector(p)&&finite(p[0],x,x+w)&&finite(p[1],y,y+h),'That position is outside '+map.world.name+'.');
  return p.slice()
 }
 function safeDrawing(value){
  fields(value,['drawing','viewBox','width','height']);
  const b=value.viewBox;
  need(Array.isArray(b)&&b.length===4&&b.every(n=>finite(n,-100000,100000))&&b[2]>0&&b[3]>0,'Invalid drawing bounds.');
  const drawing=Symbols.parseSymbol(JSON.stringify({symbols:[value.drawing]}));
  return {drawing,viewBox:b.slice(),width:b[2],height:b[3]}
 }
 function install(map,op){
  const table=map.art.symbols,key=op.key;
  need(isKey(key),'Invalid symbol key.');
  if(op.artwork){
   const spec=safeDrawing(op.artwork);
   need(!has(table,key)||JSON.stringify(table[key])===JSON.stringify(spec),'That drawing key is already in use.');
   table[key]=spec
  }
  need(has(table,key)||key==='dot','No drawing named '+key+' on '+map.world.name+'.');
  return key
 }
 function variant(map,id,era){
  const base=tools.combinePacks(map.world,map.art).resolve(id,era);
  if(!base)return null;
  const p={...base,...base.dates?.[era]},art=map.art,arm=art.shields?.[id];
  p.shield=(typeof arm==='string'?arm:arm?.[era]||arm?.['*'])||p.shield;
  p.icon=p.icon??p.symbol;
  p.iconSize=art.sizes?.[id]??art.sizes?.[p.icon]??p.iconSize;
  return p
 }
 function dated(map,p,op){
  const era=op.era;
  need(map.world.eras.includes(era)&&visible(p,era),'The place is unavailable on that date.');
  const old=variant(map,p.id,era);
  const target=((p.dates??={})[era]??={});
  if(op.type==='facts'){
   fields(op.values,writable);
   const names=Object.keys(op.values);
   need(names.length,'Choose a field to change.');
   for(const [k,v] of Object.entries(op.values)){
    need(typeof v==='string'&&v.length<=12000&&!/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(v),'Invalid place text.');
    if(k==='kind')need(isKey(v),'Invalid type.');
    if(k==='name')need(short(v),'Enter a name.');
    target[k]=v
   }
   return names.map(k=>k+' · '+(old[k]||'—')+' → '+(target[k]||'—')).join('\n')
  }
  const key=op.key===null&&op.type==='shield'&&!op.artwork?null:install(map,op);
  const field=op.type==='shield'?'shields':'byPlace',table=map.art[field]??={};
  if(typeof table[p.id]==='string')table[p.id]={'*':table[p.id]};
  const entries=table[p.id]??={};
  if(!key){
   // A wildcard shield must continue to apply on other dates only.
   if(entries['*']){
    for(const date of map.world.eras)entries[date]??=entries['*'];
    delete entries['*']
   }
   delete entries[era];target.shield=null
  }else{
   entries[era]=key;
   // Direct icon assignments in older packs take precedence over byPlace.
   target[op.type]=key
  }
  return (old[op.type]||'none')+' → '+(key||'none')
 }
 function position(map,id,point){
  const p=location(map,id),before=xy(p);
  [p.x,p.y]=bounds(map,point);
  need(!Object.values(p.dates||{}).some(r=>r.x!=null||r.y!=null),'This place has date-specific positions. Edit its source.');
  if(p.bounds){
   p.bounds[0]+=p.x-before[0];p.bounds[1]+=p.y-before[1]
  }
  Network.movePlace(map.pack(),id,before,point.slice());
  return fmt(before)+' → '+fmt(point)
 }
 function routeFields(r,map){
  need(bare(r)&&['road','river','channel'].includes(r.kind)&&short(r.key,360)&&!has(Object.prototype,r.key)&&r.key!=='prototype','Choose an existing route or a new name.');
  const actions={move:['index','point'],insert:['index','point'],remove:['index'],rename:['name'],stop:['place'],add:['name','points','links','available']};
  need(has(actions,r.action),'Unknown path action.');
  fields(r,['kind','key','action',...actions[r.action]]);
  if(actions[r.action].includes('index'))need(Number.isInteger(r.index)&&r.index>=0,'Select a vertex.');
  if(actions[r.action].includes('name'))need(short(r.name)&&!has(Object.prototype,r.name)&&r.name!=='prototype','Enter a route name.');
  if(r.action==='stop')need(isKey(r.place)&&location(map,r.place),'Select a stop on this map.');
  if(actions[r.action].includes('point'))bounds(map,r.point);
  if(r.action==='add'){
   need(Array.isArray(r.points)&&r.points.length>=2&&r.points.length<=20000,'Choose a route with at least two points.');
   r.points.forEach(p=>bounds(map,p));
   need(Array.isArray(r.links||[]),'Invalid route connections.');
   for(const link of r.links||[]){
    fields(link,['index','key','place']);
    need(Number.isInteger(link.index)&&link.index>=0&&link.index<r.points.length&&
     ((isKey(link.place)&&!link.key&&location(map,link.place))||(short(link.key)&&!link.place&&!has(Object.prototype,link.key)&&link.key!=='prototype')),'Invalid junction.')
   }
  }
 }
 function asDraft(pack){
  // The network owns road and river controls in this mode. A later terrain
  // deletion must never regenerate a pre-edit route from single-map handles.
  for(const [id,s] of Object.entries(pack.editor?.shapes||{}))if(Draft.isLine(s.tool))delete pack.editor.shapes[id];
  return new Draft({...pack,editor:pack.editor||{schema:1,next:1,shapes:{},marks:{},locked:[]}})
 }
 const properties={
  move:['id','point','pair'],offset:['id','offset'],anchor:['id','era','anchor'],size:['id','size'],facts:['id','era','values','pair'],
  icon:['id','era','key','artwork','pair'],shield:['id','era','key','artwork','pair'],
  add:['id','name','kind','point','key','artwork','era'],pair:['id','point','era','key','artwork'],
  route:['edit','pair'],paint:['tool','points','radius','size','density','name','smooth','clip'],
  erase:['points','radius','era'],shape:['id','points'],remove:['id'],base:['hide'],
  layer:['id','visible','opacity'],label:['id','name','point','size']
 };
 function step(state,op,config,clone){
  need(bare(op)&&[0,1].includes(op.side)&&has(properties,op.type),'Unknown operation or chart.');
  fields(op,['type','side','reason',...properties[op.type]]);
  if(has(op,'reason'))need(short(op.reason,1200),'Use a shorter change note.');
  if(has(op,'pair'))need(typeof op.pair==='boolean','Invalid link setting.');
  if(has(op,'id'))need(isKey(op.id),'Invalid feature ID.');
  if(has(op,'artwork'))need(op.artwork&&isKey(op.key),'Assign a key to the new artwork.');
  const maps=state.maps.slice(),links=new Set(state.links),s=op.side,t=1-s,both=!!op.pair;
  const affected=both?[s,t]:[s],changes=[];
  if(clone)for(const i of affected)maps[i]=asDraft(copy(maps[i].pack()));
  const m=maps[s],other=maps[t],id=op.id,place=location(m,id);
  const title=name=>({type:op.type,name,changes,reason:op.reason||'',id,era:op.type==='erase'?undefined:op.era});
  const change=(side,text)=>changes.push({side,text});
  let summary;
  if(['move','offset','anchor','size','facts',...drawings].includes(op.type)){
   need(place,'Unknown place.');
   if(both)need(links.has(id)&&location(other,id),'Place the matching site on the other chart first.');
   summary=title(place.name);
   if(op.type==='move'){
    bounds(m,op.point);
    const delta=op.point.map((v,i)=>v-xy(place)[i]);
    change(s,position(m,id,op.point));
    if(both){
     const a=m.world.milesPerUnit,b=other.world.milesPerUnit;
     need(a>0&&b>0,'Both maps need a distance scale for a paired move.');
     const to=xy(location(other,id)).map((v,i)=>clean(v+delta[i]*a/b));
     change(t,position(other,id,to))
    }
   }else if(op.type==='offset'){
    need(vector(op.offset)&&op.offset.every(n=>Math.abs(n)<=2000),'Enter drawing offsets within 2000 pixels.');
    change(s,fmt(place.offset||[0,0])+' → '+fmt(op.offset)+' px');
    place.offset=op.offset.slice();
    for(const v of Object.values(place.dates||{}))delete v.offset
   }else if(op.type==='anchor'){
    const all=op.era==='*',a=op.anchor;
    need(all||m.world.eras.includes(op.era)&&visible(place,op.era),'The place is unavailable on that date.');
    need(a===null||vector(a)&&a.every(n=>finite(n,0,1)),'Choose an anchor between 0 and 100 percent.');
    // Reset means inherit the place or symbol anchor, including later changes
    // to the library. It must not freeze the current fallback into the pack.
    const target=all?place:place.dates?.[op.era];
    const describe=v=>v?v.map(n=>clean(n*100)+'%').join(', '):'inherited';
    const before=describe(target?.anchor);
    const count=all?Object.values(place.dates||{}).filter(v=>v.anchor!=null).length:0;
    if(a===null){if(target)delete target.anchor}
    else if(all)place.anchor=a.slice();
    else ((place.dates??={})[op.era]??={}).anchor=a.slice();
    if(all)for(const v of Object.values(place.dates||{}))delete v.anchor;
    change(s,'Drawing anchor · '+before+' → '+describe(a)+(count?' · replaces '+count+' dated anchor'+(count===1?'':'s'):''))
   }else if(op.type==='size'){
    need(finite(op.size,6,400),'Use a drawing size between 6 and 400 pixels.');
    const before=variant(m,id,place.available?.[0]||m.era)?.iconSize??'automatic';
    (m.art.sizes??={})[id]=op.size;change(s,before+' → '+op.size+' px')
   }else{
    if(both&&drawings.includes(op.type)&&isKey(op.key)&&!op.artwork&&has(m.art.symbols,op.key)&&!has(other.art.symbols,op.key))
     other.art.symbols[op.key]=copy(m.art.symbols[op.key]);
    for(const i of affected)change(i,dated(maps[i],location(maps[i],id),op))
   }
  }else if(['add','pair'].includes(op.type)){
   const mate=op.type==='pair';
   need(isKey(id)&&!m.ids.has(id)&&!has(m.world.redirects,id),'This identifier already exists here.');
   need(op.era==='*'||m.world.eras.includes(op.era),'Choose a valid date.');
   let source;
   if(mate){
    const from=location(other,id);
    need(from,'No site on the other map.');
    if(op.era==='*')need(m.world.eras.every(era=>other.world.eras.includes(era)&&visible(from,era)),
     'Choose a shared date for this site.');
    const era=op.era==='*'?other.era:op.era;
    need(other.world.eras.includes(era)&&visible(from,era),'The source is unavailable on that date.');
    source=variant(other,id,era);links.add(id)
   }else need(!other.ids.has(id),'This identifier is in use on the other map. Link it or choose a new ID.');
   const name=source?.name||op.name,kind=source?.kind||op.kind;
   need(short(name)&&isKey(kind),'Enter a name and a valid site type.');
   const [x,y]=bounds(m,op.point);
   const item={id,name,kind,x,y,rank:2};
   if(op.era!=='*')item.available=[op.era];
   if(op.key)item.icon=install(m,op);
   else if(source?.icon&&has(other.art.symbols,source.icon)){
    if(!has(m.art.symbols,source.icon))m.art.symbols[source.icon]=copy(other.art.symbols[source.icon]);
    item.icon=source.icon
   }
   m.world.places.push(item);summary=title(name);
   change(s,(mate?'Linked at ':'Added at ')+fmt(op.point))
  }else if(op.type==='route'){
   const r=op.edit;routeFields(r,m);
   const channel=r.kind==='channel';
   if(channel)need(!both&&['move','insert','remove'].includes(r.action),'Edit a mapped channel on one chart at a time.');
   const second=both&&Network.transfer(m.pack(),other.pack(),copy(r));
   if(both)need(second,'No corresponding stretch. Apply this edit to one chart.');
   for(const i of affected){
    const edit=copy(i===s?r:second),p=maps[i].pack();
    const layers=config.channels?.[i]||[];
    const previous=(channel?Channels.list(p,layers):Network.list(p)).find(x=>x.kind===edit.kind&&x.key===edit.key);
    const before=edit.action==='move'||edit.action==='remove'?previous?.points[edit.index]:null;
    const label=edit.action+' '+(edit.index!=null?'#'+(edit.index+1)+' ':'')+(before?fmt(before)+' → ':'')+
     (edit.point?fmt(edit.point):edit.place||edit.name||(edit.action==='remove'?'deleted':''));
    if(channel)Channels.apply(p,edit,layers);
    else Network.apply(p,edit);
    change(i,label)
   }
   summary=title(r.key)
  }else if(['paint','erase','shape'].includes(op.type)){
   const line=op.points;
   need(Array.isArray(line)&&line.length>0&&line.length<=12000,'Use a shorter stroke.');
   line.forEach(p=>bounds(m,p));
   if(op.type==='shape'){
    const shape=m.shapes[id];
    need(shape&&ink.surfaces.includes(shape.tool)&&line.length>=3,'Choose an editable area.');
    Ground.validate(line);shape.nodes=copy(line);m.refresh(id);Ground.validate(m.byId(id).value.points);
    Ground.refresh(m,config.terrain?.[s]);summary=title(id)
   }else if(op.type==='erase'){
    need(m.world.eras.includes(op.era)&&finite(op.radius,.001,600*m.unit),'Choose a valid eraser size and date.');
    const n=m.erase(line,op.radius,op.era);need(n,'No editable brush strokes under the eraser.');
    summary=title('Eraser')
   }else{
    need([...ink.surfaces,...ink.brushes].includes(op.tool),'Unknown terrain brush.');
    if(op.name!=null)need(short(op.name),'Use a shorter layer name.');
    if(op.smooth!=null)need(finite(op.smooth,0,1),'Invalid smoothing.');
    if(ink.brushes.includes(op.tool)){
     const {radius=m.brush.radius,size=m.brush.size,density=1}=op;
     need(finite(radius,.005,m.unit*300)&&finite(size,m.unit*.005,m.unit*20)&&finite(density,.05,5),'Invalid brush settings.');
     const length=line.reduce((sum,p,i)=>i?sum+ink.distance(p,line[i-1]):0,0);
     need((radius*radius+radius*length)*density/(size*size)<400000,'Try a smaller brush or shorter stroke.')
    }
    const terrain=config.terrain?.[s];
    if(has(op,'clip'))need(typeof op.clip==='boolean','Invalid mask setting.');
    if(ink.surfaces.includes(op.tool))Ground.validate(line);
    Ground.prepare(m,terrain,op);
    const target=m.layer(op.tool,false);
    need(target?.visible!==false&&target?.opacity!==0,'Show the target layer before drawing.');
    const style=terrain?.brushUnit&&ink.styles[op.tool]?.width?{width:ink.styles[op.tool].width*terrain.brushUnit}:undefined;
    const key=m.add(op.tool,line,{...op,style});
    if(ink.surfaces.includes(op.tool)){
     Ground.validate(m.byId(key).value.points);Ground.refresh(m,terrain)
    }
    summary={...title(ink.names[op.tool]),id:key}
   }
   change(s,line.length+' points from '+fmt(line[0])+' · all dates on this chart')
  }else if(op.type==='remove'){
   const tool=m.shapes[id]?.tool;
   need(ink.brushes.includes(tool)||ink.surfaces.includes(tool)||m.byId(id)?.type==='label','Choose an editable terrain shape or label.');
   m.remove(id);if(ink.surfaces.includes(tool))Ground.refresh(m,config.terrain?.[s]);
   summary=title(id);change(s,'Removed')
  }else if(op.type==='base'){
   const groups=config.terrain?.[s]?.groups||[];
   need(groups.length&&Array.isArray(op.hide)&&new Set(op.hide).size===op.hide.length&&op.hide.every(k=>groups.some(g=>g.id===k)),'Unknown background group.');
   m.editor.background=op.hide.slice().sort();summary=title('Background');
   change(s,op.hide.length?'Rebuild without '+op.hide.join(', '):'Restore all background groups')
  }else if(op.type==='layer'){
   const layer=[...m.layers,...m.world.groups||[]].find(l=>l.id===id);
   need(layer&&typeof op.visible==='boolean'&&finite(op.opacity,0,1),'Invalid layer change.');
   layer.visible=op.visible;layer.opacity=op.opacity;
   summary=title(layer.name||layer.id);change(s,op.visible?'Show at '+Math.round(100*op.opacity)+'%':'Hide layer')
  }else if(op.type==='label'){
   need(isKey(id)&&short(op.name)&&finite(op.size,6,128),'Enter a valid label.');
   const [x,y]=bounds(m,op.point);
   let label=m.world.labels.find(p=>p.id===id);
   if(!label){
    need(!m.ids.has(id)&&!has(m.world.redirects,id),'Choose a unique label ID.');
    m.world.labels.push(label={id,kind:'region',rank:2,italic:true})
   }
   Object.assign(label,{x,y,size:op.size,name:op.name});
   change(s,fmt(op.point)+' · '+op.size+' px');summary=title(op.name)
  }
  if(['add','pair','move'].includes(op.type)){
   for(const c of changes){
    const warnings=Ground.checks(maps[c.side],config.terrain?.[c.side],id);
    if(warnings.length){c.warning=warnings.join(' ');c.text+='\nCheck position · '+c.warning}
   }
  }
  return {state:{maps,links},summary}
 }
 function initial(config){
  need(isKey(config.id)&&short(config.revision,256)&&config.maps?.length===2,'Choose two registered maps and a base revision.');
  const maps=config.maps.map(m=>asDraft(copy(m))),links=new Set(config.links||[]);
  need(maps[0].world.id!==maps[1].world.id,'Each chart needs a different ID.');
  for(const id of links)need(isKey(id)&&maps.every(m=>location(m,id)),'Missing link target '+id+'.');
  return {maps,links}
 }
 class Project{
  constructor(config){
   this.config=config;this.state=initial(config);this.edits=[];this.report=[];this.future=[];this.history=[]
  }
  get maps(){return this.state.maps}
  get links(){return this.state.links}
  get revision(){return this.config.revision}
  point(side,id){return location(this.maps[side],id)}
  resolve(side,id,era){return variant(this.maps[side],id,era)}
  document(){return {format,project:this.config.id,revision:this.revision,edits:copy(this.edits)}}
  json(){return JSON.stringify(this.document(),null,2)}
  apply(edit){
   need(this.edits.length<5000,'Review this batch before continuing.');
   inspect(edit);const op=copy(edit);
   const {state,summary}=step(this.state,op,this.config,true);
   this.history.push(this.state);if(this.history.length>8)this.history.shift();
   this.state=state;this.edits.push(op);this.report.push(summary);this.future=[];
   return summary
  }
  undo(){
   if(!this.edits.length)return false;
   const last=this.edits.at(-1),later=[...this.future,last];
   if(this.history.length){
    this.state=this.history.pop();this.edits.pop();this.report.pop()
   }else this.load({...this.document(),edits:this.edits.slice(0,-1)},false);
   this.future=later;return true
  }
  redo(){
   if(!this.future.length)return false;
   const later=this.future.slice(0,-1);this.apply(this.future.at(-1));this.future=later;return true
  }
  load(input,verify=true){
   const doc=parse(typeof input==='string'?input:JSON.stringify(input));
   need(doc.project===this.config.id,'These edits belong to another project.');
   need(doc.revision===this.revision,'The base charts have changed. Review against the original revision before applying.');
   const next=new Project(this.config);
   for(const [i,edit] of doc.edits.entries()){
    try{
     const {state,summary}=step(next.state,edit,this.config,false);
     next.state=state;next.edits.push(edit);next.report.push(summary)
    }catch(error){throw Error('Edit '+(i+1)+' · '+error.message)}
   }
   if(verify)next.check();
   Object.assign(this,next);return this
  }
  check(){
   for(const map of this.maps)map.check();
   return tools.compile({title:this.config.title,maps:this.packs()})
  }
  packs(){return this.maps.map(m=>m.pack())}
 }
 Object.assign(Project,{format,parse,safeDrawing,isKey,visible,xy,variant,Network});
 return Project
})();
if(typeof module!=='undefined'&&module.exports)module.exports=AtlasProject;
