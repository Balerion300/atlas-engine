'use strict';
const AtlasDraft=(()=>{
 const node=typeof module!=='undefined'&&module.exports;
 const ink=node?require('./ink.js'):AtlasInk,stamps=node?require('./stamps.js'):AtlasStamps;
 const tools=node?{compile:require('../src/build.cjs').compileData,travel:require('../src/travel.js'),geo:require('../src/geojson.cjs'),renderer:require('../src/renderer.js'),
  sample:require('../examples/glass-coast/build.cjs'),combinePacks:require('../src/packs.js')} : AtlasKit;
 const {brushes,surfaces,distance,round}=ink;
 const clone=structuredClone;
 const need=(ok,message)=>{if(!ok)throw Error(message)};
 const same=(a,b)=>a&&b&&distance(a,b)<1e-6;
 const xy=p=>[p.x,p.y];
 const safe=n=>typeof n==='string'&&!Object.hasOwn(Object.prototype,n)&&/^[a-z0-9][a-z0-9._-]*$/i.test(n);
 const slug=name=>String(name).normalize('NFD').toLowerCase().replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')||'drawing';
 function unique(id,used){
  for(let i=1;;i++){
   const k=i===1?id:id+'-'+i;
   if(safe(k)&&!used(k))return k
  }
 }
 const reserved=['__proto__','constructor','prototype'];
 const record=o=>o&&typeof o==='object'&&!Array.isArray(o);
 const finite=(value,min,max)=>Number.isFinite(value)&&value>=min&&value<=max;
 const credit='Glass Coast illustrations and terrain adapted from Atlas Engine and Atlas Symbol Editor © 2026 Atlas Engine contributors · CC BY 4.0';
 const creditLinks=[['Atlas Engine','https://github.com/Balerion300/atlas-engine'],
   ['Symbol Editor','https://github.com/Balerion300/atlas-symbol-editor'],['CC BY 4.0','https://creativecommons.org/licenses/by/4.0/']];
 const isLine=tool=>['road','river','sea'].includes(tool);
 const tag=([,,id])=>id;
 function lineHit(p,line,closed=false){
  let best;
  for(let i=1;i<line.length+(closed?1:0);i++){
   const [x,y]=line[i-1],[u,v]=line[i%line.length],a=u-x,b=v-y;
   const t=Math.max(0,Math.min(1,((p[0]-x)*a+(p[1]-y)*b)/(a*a+b*b||1)));
   const point=[x+a*t,y+b*t],gap=distance(p,point);
   if(!best||gap<best.gap)best={i,point,gap,t}
  }
  return best
 }
 function boundsOf(line){
  let x=Infinity,y=Infinity,u=-Infinity,v=-Infinity;
  for(const [a,b] of line){x=Math.min(x,a);y=Math.min(y,b);u=Math.max(u,a);v=Math.max(v,b)}
  return [x,y,u-x,v-y]
 }
 function checkData(obj,depth=0){
  need(depth<120,'Project nesting is too deep.');
  if(typeof obj==='number')need(Number.isFinite(obj),'A number is outside the supported range.');
  if(!obj||typeof obj!=='object')return;
  for(const [k,v] of Object.entries(obj)){
   need(!reserved.includes(k),'Reserved field in map data.');
   if(['fill','stroke','color','halo','font','font-family'].includes(k)&&typeof v==='string')
    need(!/url\s*\(|[;\\<>]/i.test(v),'Use simple colours and fonts.');
   if(k==='dash')need(Array.isArray(v)&&v.every(n=>finite(n,0,1e6)),'Invalid dash pattern.');
   if(k==='scaleRange')need(Array.isArray(v)&&v.length===2&&v.every(n=>finite(n,.01,24)),'Invalid scale range.');
   if(k==='viewBox')need(Array.isArray(v)&&v.length===4&&v.every(Number.isFinite)&&v[2]>0&&v[3]>0,'Invalid viewBox.');
   checkData(v,depth+1)
  }
 }
 function validate(doc){
  const {world:w,art:a,editor:e}=doc;
  need(record(w)&&record(a),'Choose a map project containing world and art.');
  checkData(doc);
  need(typeof w.name==='string'&&w.name.trim()&&Array.isArray(w.places)&&
   [w.layers,w.labels,w.groups,a.layers].every(x=>x==null||Array.isArray(x)),'Invalid project fields.');
  need(!a.sheet&&!a.tiles,'This editor opens self-contained vector projects. Use Reference for a local background.');
  for(const [key,s] of Object.entries(a.symbols||{})){
   need(s&&typeof s==='object'&&!s.url&&!s.svg&&
    (Array.isArray(s)?s.every(p=>typeof p==='string'):s.d||s.paths?.length||s.drawing),
    'Use paths or Symbol Editor drawings for '+key+'. Linked media and raw SVG need the file builder.');
   if(s.paths)need(Array.isArray(s.paths),'Expected an array of symbol paths.');
  }
  for(const [k,v] of Object.entries(a.theme||{})){
   if(typeof v==='string')need(!/url\s*\(|[;\\<>]/i.test(v),'Unsafe paint '+k+'.')
  }
  need(Array.isArray(w.bounds)&&w.bounds.length===4&&w.bounds.every(n=>Number.isFinite(n)&&Math.abs(n)<=1e8)&&
   w.bounds[2]>=1&&w.bounds[3]>=1,'Use finite map dimensions of at least one unit.');
  const ids=new Set(),features=new Map();
  for(const l of [...w.layers||[],...a.layers||[]]){
   need(!l.geojson,'Resolve external GeoJSON files with the file builder first.');
   need(Array.isArray(l.features||[])&&safe(l.id),'Invalid layer.');
   for(const f of l.features||[]){
    if(f.id){need(safe(f.id)&&!ids.has(f.id),'Invalid or duplicate feature ID.');ids.add(f.id);features.set(f.id,{l,f})}
    need(typeof (f.d??f.path)==='string'||f.points?.length>=2||f.r>0,'Missing feature geometry.');
    if(f.points)need(f.points.every(p=>Number.isFinite(p[0]??p.x)&&Number.isFinite(p[1]??p.y)),'Invalid geometry.');
    if(f.holes)need(Array.isArray(f.holes)&&f.holes.every(r=>Array.isArray(r)&&r.length>=3&&r.every(p=>Number.isFinite(p[0]??p.x)&&Number.isFinite(p[1]??p.y))),'Invalid polygon hole.')
   }
  }
  for(const p of [...w.places||[],...w.labels||[],...w.notes||[]]){
   need(safe(p.id)&&!ids.has(p.id),'Invalid or duplicate ID.');ids.add(p.id);
   if(!w.notes?.includes(p))need(Number.isFinite(p.x)&&Number.isFinite(p.y),'Invalid position for '+p.id);
   for(const v of [p,...Object.values(p.dates||{})]){
    need(!v.icon||typeof v.icon==='string','Use a symbol ID.');
    if(v.name!=null)need(typeof v.name==='string'&&v.name.length<=1000,'Use a shorter map name.')
   }
  }
  if(e){
   need(e.schema===1&&record(e.shapes)&&record(e.marks)&&Array.isArray(e.locked)&&
    Number.isSafeInteger(e.next)&&[e.targets,e.roles,e.surveys].every(x=>x==null||record(x))&&
    (e.owned==null||Array.isArray(e.owned)),'Unknown editor project format.');
   for(const [id,s] of Object.entries(e.shapes)){
    need(features.has(id)&&Object.hasOwn(ink.names,s.tool)&&Array.isArray(s.nodes)&&s.nodes.length>=min(s.tool)&&
     s.nodes.every(p=>Array.isArray(p)&&Number.isFinite(p[0])&&Number.isFinite(p[1])&&(!p[2]||typeof p[2]==='string')),
     'Invalid drawing controls for '+id+'.');
    const {l,f}=features.get(id),at=l.features.indexOf(f);
    need(Number.isInteger(s.count)&&s.count>0&&at+s.count<=l.features.length&&
     l.features.slice(at+1,at+s.count).every(part=>!part.id&&part.artGroup===id),'Invalid drawing group.');
    if(brushes.includes(s.tool)){
     need(s.radius>0&&s.size>0&&s.density>0,'Invalid terrain settings.');
     if(s.cuts)need(Array.isArray(s.cuts)&&s.cuts.every(c=>c.radius>0&&Array.isArray(c.points)&&
      c.points.every(p=>Array.isArray(p)&&p.every(Number.isFinite))),'Invalid eraser stroke.')
    }else need(s.count===1&&Array.isArray(f.points)&&!f.d&&!f.path&&!f.holes?.length,'Expected a line or an area.');
    if(isLine(s.tool))need(typeof s.key==='string'&&s.key.trim()&&!reserved.includes(s.key),'Invalid route key.');
    if(s.tool==='sea')need(s.ports?.length===2&&s.ports.every(k=>w.places.some(p=>p.id===k)),'Invalid sailing ports.')
   }
  }
  tools.compile({title:w.name,maps:[doc]});
  tools.travel.create(w)
 }
 const min=tool=>brushes.includes(tool)?1:surfaces.includes(tool)?3:2;
 function stampFor(spec){
  const {drawing,viewBox,size}=spec;
  return {drawing:clone(drawing),viewBox:viewBox.slice(),size}
 }
 function layerInfo(tool){
  return ink.layers[brushes.includes(tool)?'wood':tool]
 }
 function order(tool){return ['land','area','wood','lake','river','road','sea'].indexOf(brushes.includes(tool)?'wood':tool)}
 function newWorld({name='Untitled map',width=930,height=680,scale=null,paper=false,id}={}){
  need(name.trim()&&[width,height].every(n=>Number.isFinite(n)&&n>=100&&n<=25000),'Use a name and a sheet between 100 and 25,000 units on each side.');
  need(scale===null||Number.isFinite(scale)&&scale>0,'Use a positive scale or leave it blank.');
  const bounds=[0,0,width,height],key=id||unique(slug(name),()=>false);
  return {world:{schema:1,id:key,version:'1.0.0',name:name.trim(),bounds,milesPerUnit:scale,eras:['survey'],defaultEra:'survey',
   eraNames:{survey:'Survey'},credits:[credit],links:clone(creditLinks),imprint:credit,places:[],labels:[],
   layers:[ink.paper(bounds,paper),ink.compass(bounds)]},
   art:{schema:1,id:key+'-ink',version:'1.0.0',world:key,worldVersion:'1.0.0',theme:{...ink.theme},symbols:{}}}
 }
 class Draft{
  static blank(options){return new Draft(newWorld(options))}
  static open(text){
   need(typeof text==='string'&&new TextEncoder().encode(text).length<=5e7,'Choose a JSON project up to 50 MB.');
   const doc=JSON.parse(text.replace(/^\uFEFF/,''));
   validate(doc);
   return new Draft(doc)
  }
  constructor({world,art,editor}){
   this.world=world;this.art=art;
   this.editor=editor||{schema:1,next:1,shapes:{},locked:[],marks:{}};
   this.editor.targets??={};this.editor.roles??={};this.editor.owned??=[];
   world.layers??=[];world.labels??=[];art.symbols??={};art.theme??={};
   for(const layer of [...world.layers,...art.layers||[]])layer.features??=[];
   for(const [k,v] of Object.entries(ink.theme)){
    if(!['fitMarks','clipSheet'].includes(k)&&!(k in tools.renderer.defaults)&&!(k in art.theme))art.theme[k]=v
   }
   if(!editor)this.adopt()
  }
  pack(){return {world:this.world,art:this.art,editor:this.editor}}
  json(){return JSON.stringify(this.pack())}
  get era(){return this.world.defaultEra}
  get shapes(){return this.editor.shapes}
  get layers(){
   const list=[...this.world.layers,...this.art.layers||[]];
   return this.art.layerOrder?.map(id=>list.find(l=>l.id===id))||list
  }
  get unit(){const [,,w,h]=this.world.bounds;return Math.min(w/930,h/680)}
  get brush(){return {radius:round(31*this.unit),density:1,size:this.unit}}
  get ids(){
   const w=this.world;
   return new Set([...w.places,...w.labels,...w.notes||[],...this.layers.flatMap(l=>l.features||[])].map(p=>p.id))
  }
  id(name){const ids=this.ids;return unique(slug(name),id=>ids.has(id)||Object.hasOwn(this.world.redirects||{},id))}
  byId(id){
   if(!id)return;
   for(const [type,items] of [['place',this.world.places],['label',this.world.labels]]){
    const value=items.find(p=>p.id===id);
    if(value)return {type,value}
   }
   for(const layer of this.layers){
    const index=layer.features?.findIndex(f=>f.id===id);
    if(index>=0)return {type:'feature',value:layer.features[index],layer,index,shape:this.shapes[id]}
   }
  }
  role(tool){return brushes.includes(tool)?'wood':tool}
  roleOf(id){
   return this.editor.roles[id]||Object.keys(ink.layers).find(k=>ink.layers[k][0]===id)
  }
  layerChoices(tool){
   const role=this.role(tool);
   return [...this.layers,...this.world.groups||[]].filter(l=>this.roleOf(l.id)===role)
  }
  createLayer(name,tool){
   const role=this.role(tool);
   need(name.trim()&&[...Object.keys(ink.layers),'place','label'].includes(role),'Name the new layer.');
   const id=unique('layer-'+slug(name),k=>[...this.layers,...this.world.groups||[]].some(l=>l.id===k));
   const layer={id,name:name.trim(),adjustable:true};
   if(role==='place'||role==='label')(this.world.groups??=[]).push(layer);
   else{
    const ref=this.layer(role,true,true);
    layer.style=clone(ref.style||{});layer.features=[];
    this.world.layers.splice(this.world.layers.indexOf(ref)+1,0,layer);
    if(this.art.layerOrder)this.art.layerOrder.splice(this.art.layerOrder.indexOf(ref.id)+1,0,id)
   }
   this.editor.roles[id]=role;this.editor.targets[role]=id;return id
  }
  importSurvey(name,collection,frame){
   need(name.trim(),'Name the imported layer.');
   const w=this.world;
   const id=unique('survey-'+slug(name),k=>[...this.layers,...w.groups||[]].some(l=>l.id===k));
   const features=tools.geo.fromGeoJSON(collection,{...frame,bounds:w.bounds,prefix:id+'-'});
   need(features.length,'Choose a survey with at least one feature.');
   const existing=this.ids;
   for(const f of features)need(!f.id||!existing.has(f.id),'Choose another layer name to avoid duplicate map IDs.');
   const layer={id,name:name.trim(),features,adjustable:true,style:{stroke:'$ink',width:this.unit*1.6}};
   const index=w.layers.findIndex(l=>l.id==='frame');
   w.layers.splice(index<0?w.layers.length:index,0,layer);
   if(this.art.layerOrder){
    const stack=this.art.layerOrder,at=stack.indexOf('frame');
    stack.splice(at<0?stack.length:at,0,id)
   }
   // A survey is evidence, never automatic permission to travel along
   // the imported traces. Retain its own coordinate frame for exchange.
   (this.editor.surveys??={})[id]=clone(frame);
   return id
  }
  exportSurvey(id){
   const layer=this.layers.find(l=>l.id===id);
   need(layer,'Choose a vector layer.');
   const frame=this.editor.surveys?.[id]||{coordinates:'local'};
   return tools.geo.toGeoJSON(layer.features,{...frame,bounds:this.world.bounds})
  }
  removeLayer(key){
   const w=this.world,groups=w.groups||[];
   need(this.editor.roles[key]||this.editor.surveys?.[key],'Only remove a user-created layer.');
   const layer=this.layers.find(l=>l.id===key)||groups.find(l=>l.id===key);
   need(!this.editor.locked.includes(key),'Unlock this layer first.');
   need((!layer.features?.length||this.editor.surveys?.[key])&&
     ![...w.places,...w.labels].some(p=>p.layer===key),'Move or delete its items before removing the layer.');
   w.layers=w.layers.filter(l=>l.id!==key);
   if(w.groups)w.groups=w.groups.filter(l=>l.id!==key);
   if(this.art.layerOrder)this.art.layerOrder=this.art.layerOrder.filter(k=>k!==key);
   for(const [role,id] of Object.entries(this.editor.targets))if(id===key)delete this.editor.targets[role];
   delete this.editor.roles[key];
   if(this.editor.surveys)delete this.editor.surveys[key]
  }
  setLayer(id,key){
   const {type,value,shape,layer,index}=this.byId(id);
   need(this.editable(id)&&!this.editor.locked.includes(key),'Unlock both layers first.');
   const target=this.layerChoices(shape?.tool||type).find(l=>l.id===key);
   if(type!=='feature'){
    if(!key){delete value.layer;return}
    need(target,'Choose a matching layer.');value.layer=key
   }else{
    need(target,'Choose a matching layer.');
    if(target===layer)return;
    target.features.push(...layer.features.splice(index,shape.count))
   }
   target.visible=true
  }
  attachLayer(item,type){
   const key=this.editor.targets[type];
   if(key)this.setLayer(item.id,key)
  }
  prune(){
   // A drawing that has been replaced or deleted should not survive
   // in the reader merely because the artist tried it on the map.
   const a=this.art,symbols=a.symbols;
   if(!this.editor.owned.length)return;
   const refs=new Set([...Object.values(a.defaults||{}),...Object.values(a.byPlace||{}).flatMap(Object.values),
    ...Object.values(symbols).map(s=>s.detail?.symbol),...this.layers.flatMap(l=>l.legend?.map(e=>e.symbol)||[])]);
   for(const p of [...this.world.places,...this.world.labels]){
    for(const entry of [p,...Object.values(p.dates||{})]){
     refs.add(entry.icon);refs.add(entry.shield)
    }
   }
   this.editor.owned=this.editor.owned.filter(key=>{
    if(refs.has(key))return true;
    delete symbols[key];return false
   })
  }
  layer(tool,create=true,base=false){
   const [key,name,style]=layerInfo(tool),layers=this.layers;
   const target=!base&&this.editor.targets[this.role(tool)];
   let existing=layers.find(l=>l.id===target)||layers.find(l=>l.id===key);
   if(!existing&&create){
    existing={id:key,name,features:[],adjustable:true,...style?{style:clone(style)}:{}};
    for(const band of existing.style?.casings||[])band.padding*=this.unit;
    const before=layers.find(l=>l.id==='frame'||this.roleOf(l.id)&&order(this.roleOf(l.id))>order(tool));
    const at=this.world.layers.indexOf(before);
    this.world.layers.splice(at<0?this.world.layers.length:at,0,existing);
    if(this.art.layerOrder)this.art.layerOrder.splice(before?layers.indexOf(before):layers.length,0,key)
   }
   return existing
  }
  visible(l,era=this.era){return l&&l.visible!==false&&(!l.available||l.available.includes(era))}
  editable(id){
   const item=this.byId(id);
   return !!item&&!this.editor.locked.includes(item.layer?.id||item.type)&&!this.editor.locked.includes(item.value.layer)&&
    (item.type!=='feature'||!!item.shape)
  }
  reorder(id,delta){
   const order=this.layers.map(l=>l.id),i=order.indexOf(id);
   if(i<0||!order[i+delta])return;
   [order[i],order[i+delta]]=[order[i+delta],order[i]];this.art.layerOrder=order
  }
  // Existing projects with independent travel data keep their curated
  // rules. Adopt simple matching paths and exact stops, never nearby ink.
  adopt(){
   const w=this.world,rules=w.roadRules||{},e=this.editor;
   const byPoints=(lines,ps)=>Object.keys(lines||{}).find(k=>JSON.stringify(lines[k]?.points||lines[k])===JSON.stringify(ps));
   const simpleRoads=!Object.keys(rules).some(k=>!['sites','available','connections'].includes(k));
   for(const l of this.layers)for(const f of l.features||[]){
    if(f.d||f.path||f.holes?.length||!f.points?.every(Array.isArray))continue;
    const key=byPoints(w.roads,f.points),reach=byPoints(w.rivers?.reaches,f.points);
    if(key||reach){
     const river=w.rivers?.reaches?.[reach];
     // A second thematic copy of the same line is evidence, not a road.
     if(Object.values(e.shapes).some(s=>s.tool===(key?'road':'river')&&s.key===(key||reach)))continue;
     if(key&&!simpleRoads||river?.parent||river&&Object.values(w.rivers.reaches).some(r=>r.parent===reach))continue;
     const nodes=f.points.map(p=>p.slice(0,2));
     const stops=key?(rules.sites?.[key]||[]).map(id=>w.places.find(p=>p.id===id)):
      (w.rivers.stops||[]).filter(s=>s.reach===reach);
     if(!stops.every(p=>p&&nodes.some(q=>same(q,p.point||xy(p)))))continue;
     for(const p of stops){
      const q=nodes.find(q=>same(q,p.point||xy(p)));
      q[2]=w.places.some(x=>x.id===p.id)?p.id:'@stop-'+p.id;
      if(reach)e.marks[p.id]={...p}
     }
     f.id||=this.id(key||reach);f.name||=key||river.name||reach;
     e.shapes[f.id]={tool:key?'road':'river',key:key||reach,nodes,smooth:0,count:1,route:true};
     continue
    }
    if(f.id&&f.closed&&f.points.length>=3&&!f.available)e.shapes[f.id]={tool:'area',nodes:f.points.map(p=>p.slice(0,2)),count:1,smooth:0}
   }
   for(const c of rules.connections||[]){
    const pair=c.roads.map(k=>Object.values(e.shapes).find(s=>s.tool==='road'&&s.key===k)?.nodes.find(n=>same(n,c.point)));
    if(pair.every(Boolean)){
     const token=tag(pair[0])||tag(pair[1])||'@join-'+e.next++;
     pair.forEach(n=>n[2]=token)
    }
   }
  }

  nextName(base){
   const names=new Set([...this.world.places,...this.world.labels,...this.layers.flatMap(l=>l.features||[])].map(p=>p.name));
   if(!names.has(base))return base;
   for(let i=2;;i++)if(!names.has(base+' '+i))return base+' '+i
  }
  addPlace(kind,p,{name,spec,snap}={}){
   const symbol=spec||stamps[kind];
   name=name?.trim()||this.nextName(!stamps[kind]&&symbol?.name?symbol.name:'New '+(symbol?.name||'place').toLowerCase());
   const id=this.id(name);
   const item={id,name,kind,x:p[0],y:p[1],rank:2};
   this.world.places.push(item);
   if(symbol)this.assign(item,symbol);
   this.attachLayer(item,'place');
   if(snap?.feature)this.connect(snap,id);
   this.sync();return id
  }
  assign(item,spec){
   const table=this.art.symbols;
   item.kind=spec.kind||item.kind;
   // A selected shelf item can outlast the place that supplied it after
   // deletion or undo. Reuse an ID only if it still denotes that picture.
   const source=stampFor(spec),content=JSON.stringify(source);
   const linked=spec.key&&table[spec.key]?.drawing&&
    JSON.stringify(stampFor(table[spec.key]))===content;
   const existing=linked?spec.key:Object.keys(table).find(k=>JSON.stringify(table[k])===content);
   const key=existing||unique('stamp-'+slug(spec.name),k=>Object.hasOwn(table,k));
   if(!existing){table[key]=source;this.editor.owned.push(key)}
   item.icon=key;item.iconSize=spec.size??68;
   delete item.anchor;this.prune()
  }
  addLabel(p,name){
   name=name?.trim()||this.nextName('New label');
   const id=this.id(name);
   this.world.labels.push({id,name,kind:'region',x:p[0],y:p[1],size:21,tracking:1,italic:true,rank:2});
   this.attachLayer(this.world.labels.at(-1),'label');return id
  }
  add(tool,points,options={}){
   need(Object.hasOwn(ink.names,tool),'Choose a drawing tool.');
   const nodes=points.map(p=>p.slice(0,3));
   need(nodes.length>=min(tool)&&(!isLine(tool)||nodes.some(n=>!same(n,nodes[0]))),'Add more distinct points.');
   if(surfaces.includes(tool))need(new Set(nodes.map(n=>n.slice(0,2).join(','))).size>2,'Choose three corners.');
   const e=this.editor,layer=this.layer(tool);
   need(!e.locked.includes(layer.id),'Unlock '+layer.name+' before drawing.');
   need(!layer.available||layer.available.includes(this.era),'This layer is unavailable on the opening date.');
   layer.visible=true;
   if(layer.opacity===0)layer.opacity=1;
   const name=options.name?.trim()||this.nextName(ink.names[tool]),id=this.id(name);
   const shape={tool,nodes,count:1,smooth:options.smooth??(['river','lake','land'].includes(tool)?.86:0)};
   if(brushes.includes(tool)){
    const {size,radius,density}=this.brush;
    Object.assign(shape,{seed:options.seed??e.next++,size:options.size??size,radius:options.radius??radius,
     density:options.density??density,single:!!options.single});
    if(options.tint)shape.tint=options.tint
    if(options.cuts)shape.cuts=clone(options.cuts)
   }
   if(isLine(tool)){
    shape.route=options.route??true;
    shape.key=tool==='road'?name:id;
    if(tool==='road')need(!Object.hasOwn(this.world.roads||{},name)&&!reserved.includes(name),'Choose a different road name.');
    if(tool==='sea'){
     const sites=this.world.places.map(p=>p.id);
     const [a,b]=options.ports||[tag(nodes[0]),tag(nodes.at(-1))];
     need(a!==b&&sites.includes(a)&&sites.includes(b),'Start and end a sea lane at two different places.');
     const paths=this.world.sea?.paths||{};
     need(!Object.hasOwn(paths,a+'|'+b)&&!Object.hasOwn(paths,b+'|'+a),'These ports already have a sea lane.');
     shape.ports=[a,b]
    }
   }
   const style=clone(ink.styles[tool]||{});
   if(style.width!=null)style.width=round(style.width*this.unit);
   if(style.dash)style.dash=style.dash.map(n=>round(n*this.unit));
   const feature={id,kind:tool,...(brushes.includes(tool)?{}:{name,style:{...style,...options.style}})};
   e.shapes[id]=shape;
   layer.features.push(feature);
   this.refresh(id);
   if(isLine(tool))this.sync();
   return id
  }
  refresh(id){
   const {value,layer,index,shape}=this.byId(id);
   const geometry=ink.geometry(shape);
   if(brushes.includes(shape.tool))for(const part of geometry)part.artGroup=id;
   const [first,...rest]=geometry;
   need(first,'This would clear the whole stroke. Use Delete to remove it.');
   const original={...value};
   delete original.d;delete original.points;delete original.bounds;
   layer.features.splice(index,shape.count,{...original,...first},...rest);
   shape.count=1+rest.length
  }
  erase(points,radius,era=this.era){
   const [x,y,w,h]=boundsOf(points);let count=0;
   for(const [id,s] of Object.entries(this.shapes)){
    if(!brushes.includes(s.tool)||!this.editable(id))continue;
    const {value,layer,index}=this.byId(id);
    if(!this.visible(layer,era)||!this.visible(value,era)||layer.opacity===0)continue;
    const [a,b,c,d]=boundsOf(s.nodes),r=radius+s.radius+s.size*28;
    if(x+w+r<a||y+h+r<b||x-r>a+c||y-r>b+d)continue;
    const cut={points:clone(points),radius},cuts=[...s.cuts||[],cut];
    const changed=ink.paint(s.tool,s.nodes,{...s,cuts});
    if(changed.length===s.count&&changed.every((f,i)=>f.d===layer.features[index+i].d))continue;
    if(changed.length){s.cuts=cuts;this.refresh(id)}
    else this.remove(id);
    count++
   }
   return count
  }
  // Existing rules for unrelated roads, landings and reaches stay intact.
  sync(){
   const w=this.world,e=this.editor,rows=Object.entries(e.shapes).filter(([,s])=>isLine(s.tool))
    .map(([id,s])=>({id,s,f:this.byId(id).value}));
   const places=new Set(w.places.map(p=>p.id)),seen=new Map(),roads=new Set(),rivers=new Set();
   const channels=new Map(),stops=new Map();
   for(const {s} of rows){
    if(s.tool==='road')roads.add(s.key);
    if(s.tool==='river')rivers.add(s.key)
   }
   if(roads.size){
    const rules=w.roadRules??={};rules.sites??={};w.roads??={};
    const connections=(rules.connections||[]).filter(c=>!c.roads.every(k=>roads.has(k)));
    for(const {f,s} of rows.filter(r=>r.s.tool==='road')){
     delete w.roads[s.key];delete rules.sites[s.key];if(rules.available)delete rules.available[s.key];
     if(!s.route)continue;
     w.roads[s.key]=f.points;
     rules.sites[s.key]=[...new Set(s.nodes.map(tag).filter(k=>places.has(k)))];
     if(f.available)(rules.available??={})[s.key]=f.available.slice();
     for(const n of s.nodes){
      const token=tag(n);if(!token)continue;
      if(!seen.has(token))seen.set(token,new Set());
      const at=seen.get(token);
      if(at.has(s.key))continue;
      for(const other of at)connections.push({roads:[other,s.key],point:n.slice(0,2)});
      at.add(s.key)
     }
    }
    if(connections.length||rules.connections)rules.connections=connections
   }
   if(rivers.size){
    const water=w.rivers??={};water.reaches??={};
    for(const {f,s} of rows.filter(r=>r.s.tool==='river')){
     const prior=water.reaches[s.key]||{};
     delete water.reaches[s.key];if(!s.route)continue;
     const r=water.reaches[s.key]={...prior,name:f.name,points:f.points};delete r.parent;delete r.joinAt;
     for(const [i,n] of s.nodes.entries()){
      const token=tag(n);if(!token)continue;
      if(i<s.nodes.length-1){
       if(!channels.has(token))channels.set(token,[]);
       channels.get(token).push(s.key)
      }
      const id=token.startsWith('@stop-')?token.slice(6):token;
      if(places.has(id)||e.marks[id])stops.set(id,{...e.marks[id],id,reach:s.key,point:n.slice(0,2)})
     }
    }
    for(const {s} of rows.filter(r=>r.s.tool==='river'&&r.s.route)){
     const n=s.nodes.at(-1),to=(channels.get(tag(n))||[]).filter(k=>k!==s.key);
     need(to.length<=1,'Choose a single downstream channel at this junction.');
     if(to.length)Object.assign(water.reaches[s.key],{parent:to[0],joinAt:n.slice(0,2)})
    }
    water.stops=[...(water.stops||[]).filter(p=>!rivers.has(p.reach)&&!stops.has(p.id)),...stops.values()]
   }
   const sea=rows.filter(r=>r.s.tool==='sea');
   if(sea.length){
    const graph=w.sea??={paths:{},nodes:[],ports:[]};
    for(const {s,f} of sea){
     const key=s.ports.join('|');
     for(const id of s.ports)if(!graph.ports.some(p=>p.id===id))graph.ports.push({id});
     graph.paths[key]=f.points.map(p=>graph.nodes.push(p)-1)
    }
    this.compactSea()
   }
  }
  compactSea(){
   const sea=this.world.sea,nodes=[],map=new Map();
   for(const [key,indices] of Object.entries(sea.paths)){
    sea.paths[key]=indices.map(i=>{
     if(!map.has(i))map.set(i,nodes.push(sea.nodes[i])-1);
     return map.get(i)
    })
   }
   sea.nodes=nodes
  }
  check(){
   const w=this.world;
   tools.compile({title:w.name,maps:[this.pack()]});
   for(const era of w.eras){
    const planner=tools.travel.create(w,{era});
    if(planner.modes.includes('road')){planner.setMode('road');planner.choices()}
   }
  }
  rename(id,name){
   name=name.trim();need(name,'Enter a name.');
   const {shape:s,value:f}=this.byId(id);
   if(f.name===name)return;
   if(s?.tool==='road'){
    need(!reserved.includes(name)&&!Object.hasOwn(this.world.roads||{},name),'Choose a unique road name.');
    this.dropRoute(s);s.key=name
   }
   f.name=name;
   if(s&&isLine(s.tool))this.sync()
  }
  dropRoute(s){
   const w=this.world;
   if(s.tool==='road'){
    const rules=w.roadRules||{};
    if(w.roads)delete w.roads[s.key];
    for(const obj of [rules.sites,rules.available])if(obj)delete obj[s.key];
    if(rules.connections)rules.connections=rules.connections.filter(c=>!c.roads.includes(s.key))
   }
   if(s.tool==='river'&&w.rivers){
    delete w.rivers.reaches[s.key];w.rivers.stops=w.rivers.stops.filter(p=>p.reach!==s.key)
   }
   if(s.tool==='sea'&&w.sea){
    delete w.sea.paths[s.ports.join('|')];this.compactSea();
    const used=new Set(Object.keys(w.sea.paths).flatMap(k=>k.split('|')));
    w.sea.ports=w.sea.ports.filter(q=>!s.ports.includes(q.id)||used.has(q.id))
   }
  }

  // Only an explicit snap creates a transferable junction. A visual
  // crossing or even identical coordinates in an unrelated stroke do not.
  snap(tool,p,limit,{omit,node,era=this.era}={}){
   let best;
   const hit=(item,weight=0)=>{
    if(item.gap<=limit&&(!best||item.gap+weight<best.score))best={...item,score:item.gap+weight}
   };
   if(isLine(tool))for(const place of this.world.places){
    if(place.id===omit||place.available&&!place.available.includes(era))continue;
    hit({point:xy(place),place:place.id,label:place.name,gap:distance(p,xy(place))},-limit*.65)
   }
   if(tool==='sea')return best;
   for(const [id,s] of Object.entries(this.shapes)){
    if(id===omit||!['road','river'].includes(s.tool)||tool!=='place'&&tool!==s.tool)continue;
    const {value:f,layer}=this.byId(id);
    if(!this.visible(layer,era)||!this.visible(f,era)||this.editor.locked.includes(layer.id))continue;
    for(const n of s.nodes){
     if(node&&node===tag(n))continue;
     hit({point:n.slice(0,2),feature:id,label:f.name,gap:distance(n,p)},-limit*.36)
    }
    const nearest=lineHit(p,f.points);
    if(nearest)hit({...nearest,feature:id,label:f.name})
   }
   return best
  }
  connect(snap,place){
   if(snap.place)return snap.place;
   const {feature:id,point:p}=snap,s=this.shapes[id];
   need(s&&this.editable(id),'Unlock the line before connecting.');
   let n=s.nodes.find(q=>same(q,p));
   if(!n){
    const hit=lineHit(p,s.nodes);
    n=p.slice();s.nodes.splice(hit.i,0,n)
   }
   if(place&&tag(n)&&tag(n)!==place){
    need(tag(n).startsWith('@join-'),'That stop already has a place. Switch off snapping to place another.');
    const was=tag(n);
    for(const shape of Object.values(this.shapes))for(const q of shape.nodes)if(tag(q)===was)q[2]=place
   }
   n[2]=place||tag(n)||'@join-'+this.editor.next++;
   this.refresh(id);return tag(n)
  }
  draw(tool,knots,options){
   const nodes=knots.map(({point,snap})=>snap?[...point,this.connect(snap)]:point.slice());
   return this.add(tool,nodes,options)
  }
  // Propagate one movement to the geographical pin and every attached
  // handle. All representations of the route are rebuilt in one edit.
  move(id,p,index,snap){
   const {type,value,shape}=this.byId(id);
   need(this.editable(id),'Unlock the item to move it.');
   const touched=new Set();
   let token;
   if(type==='feature'){
    const n=shape.nodes[index];
    need(n,'Select a control point.');token=tag(n);
    n[0]=p[0];n[1]=p[1];touched.add(id);
    if(snap&&!token)n[2]=this.connect(snap)
   }else{
    value.x=p[0];value.y=p[1];delete value.bounds;
    if(type==='place'){
     token=id;
     if(snap?.feature)this.connect(snap,id)
    }
   }
   if(token){
    const pin=this.world.places.find(q=>q.id===token);
    if(pin){
     need(this.editable(token),'Unlock the attached place first.');
     pin.x=p[0];pin.y=p[1];delete pin.bounds
    }
    for(const [key,s] of Object.entries(this.shapes)){
     for(const q of s.nodes)if(tag(q)===token){
      need(this.editable(key),'Unlock the connected route first.');
      q[0]=p[0];q[1]=p[1];touched.add(key)
     }
    }
   }
   for(const key of touched)this.refresh(key);
   if(token||shape&&isLine(shape.tool))this.sync()
  }
  translate(id,delta){
   const {shape:s}=this.byId(id);
   need(this.editable(id)&&s&&!s.nodes.some(tag),'Move individual handles on a connected route.');
   s.nodes=s.nodes.map(n=>[n[0]+delta[0],n[1]+delta[1]]);
   for(const c of s.cuts||[])c.points=c.points.map(p=>[p[0]+delta[0],p[1]+delta[1]]);
   this.refresh(id);if(isLine(s.tool))this.sync()
  }
  vertex(id,index,action,p){
   const s=this.shapes[id];
   need(s&&this.editable(id),'Unlock this line first.');
   if(action==='add')s.nodes.splice(index,0,p.slice());
   else{
    need(s.nodes[index],'Select a handle.');
    need(s.tool!=='sea'||index!==0&&index!==s.nodes.length-1,'Sea lanes need both landings.');
    if(action==='detach')s.nodes[index].length=2;
    else{need(s.nodes.length>min(s.tool),'This shape needs at least '+min(s.tool)+' points.');s.nodes.splice(index,1)}
   }
   this.refresh(id);if(isLine(s.tool))this.sync()
  }
  remove(id){
   const {value,type,shape:s,layer,index}=this.byId(id),w=this.world,a=this.art;
   need(this.editable(id),'Unlock the item to delete it.');
   if(type==='feature'){
    this.dropRoute(s);layer.features.splice(index,s.count);delete this.shapes[id]
   }else{
    if(type==='place'){
     need(!w.sea?.ports.some(p=>p.id===id||p.approach===id),'Remove the connected sea lane first.');
     const temp='@join-'+this.editor.next++;
     for(const q of Object.values(this.shapes))for(const n of q.nodes)if(tag(n)===id)n[2]=temp;
     for(const table of [a.byPlace,a.shields,a.sizes,this.editor.marks])if(table)delete table[id]
    }
    const list=type==='place'?w.places:w.labels;
    list.splice(list.indexOf(value),1)
   }
   for(const p of [...w.places,...w.labels,...w.notes||[],...this.layers.flatMap(l=>l.features||[])]){
    for(const r of [p,...Object.values(p.dates||{})])if(r.related)r.related=r.related.filter(l=>l[1]!==id)
   }
   for(const [from,to] of Object.entries(w.redirects||{}))if(to===id)delete w.redirects[from];
   if(w.highlights)w.highlights=w.highlights.filter(pair=>pair[1]!==id);
   this.prune();this.sync()
  }
  duplicate(id,delta=[20,18]){
   const {value,type,shape:s}=this.byId(id);
   const name=this.nextName(value.name||ink.names[s?.tool]);
   if(type==='feature'){
    need(s&&s.tool!=='sea','Use the sea lane tool for new ports.');
    const shifted=n=>[n[0]+delta[0],n[1]+delta[1]];
    const cuts=s.cuts?.map(c=>({...c,points:c.points.map(shifted)}));
    return this.add(s.tool,s.nodes.map(shifted),{...s,name,cuts,style:value.style})
   }
   const copy={...clone(value),name,id:this.id(name),x:value.x+delta[0],y:value.y+delta[1]};delete copy.bounds;
   (type==='place'?this.world.places:this.world.labels).push(copy);
   if(this.art.byPlace?.[id])this.art.byPlace[copy.id]=clone(this.art.byPlace[id]);
   return copy.id
  }
  static sample(){
   const p=tools.sample(),w=p.world,a=p.art;
   // This is a new drawing based on the published sample. Do not retain
   // the original survey's fixed-distance assertions or tutorial directions.
   delete w.placementChecks;
   w.about=['The Ridge road winds between four settlements. Try following it from Reedhaven to Saltbell, then sail back along the coast.'];
   w.credits.push(credit);w.links.push(creditLinks[1]);
   a.theme={...a.theme,...ink.theme};
   for(const [i,key] of ['port','tower','castle','village'].entries()){
    const item=w.places[i],stamp=stamps[key];
    a.symbols[key]=stampFor(stamp);item.icon=key;item.iconSize=stamp.size;delete item.offset
   }
   const layer=id=>w.layers.find(l=>l.id===id);
   const coast=layer('coast'),parts=coast.features[3].d.split('Z').filter(t=>t.trim());
   const shapes=parts.map(t=>[...t.matchAll(/-?\d+(?:\.\d+)?/g)].map(m=>+m[0]));
   // Expand M0 0 H930 V680 H532 before the absolute L commands.
   shapes[0].splice(0,5,0,0,930,0,930,680,532,680);
   coast.features=[];coast.name='Coast & islands';coast.style=clone(ink.layers.land[2]);
   w.layers.unshift(ink.paper(w.bounds));
   w.layers[w.layers.indexOf(layer('frame'))]=ink.compass(w.bounds);
   const relief=layer('woodcut');relief.features=[];relief.name='Woodland & relief';
   const stream=layer('streams');stream.features.length=1;
   stream.style={...stream.style,stroke:'$river'};
   const roads=layer('roads');roads.style=clone(ink.styles.road);
   const passage=layer('passages').features[0];
   Object.assign(passage,{id:'coastal-passage',name:'Coastal passage',kind:'sea'});
   const demo=new Draft(p);
   demo.shapes[passage.id]={tool:'sea',nodes:passage.points.map(n=>n.slice()),smooth:0,count:1,route:true,
    ports:['reedhaven','saltbell'],key:passage.id};
   for(const [i,list] of shapes.entries()){
    const nodes=[];for(let j=0;j<list.length;j+=2)nodes.push([list[j],list[j+1]]);
    demo.add('land',nodes,{name:i?'Island '+i:'Mainland',smooth:0})
   }
   const forest=(nodes,radius,seed)=>demo.add('wood',nodes,{radius,seed});
   demo.add('hill',[[205,146],[333,175],[490,145],[524,119]],{radius:27,seed:9});
   demo.add('hill',[[675,81],[800,119]],{radius:31,seed:39});
   demo.add('mountain',[[281,138],[353,129],[404,124],[503,138]],{radius:31,seed:32,size:1.04});
   demo.add('mountain',[[680,98],[757,99]],{radius:30,seed:18});
   demo.add('mountain',[[761,588],[820,547]],{radius:40,seed:15,size:1.16});
   forest([[147,193],[208,170],[293,188]],27,6);
   forest([[487,291],[562,331],[622,301]],30,167);
   forest([[761,149],[821,203],[854,149]],47,883);
   forest([[860,310],[871,404]],31,141);
   forest([[856,471],[898,558]],24,25);
   forest([[66,229],[93,292]],32,22);
   demo.add('marsh',[[382,394],[410,415]],{radius:16,seed:34});
   demo.add('field',[[144,311],[123,342]],{radius:29,seed:79});
   demo.add('field',[[621,214],[597,244]],{radius:25,seed:61});
   const confluence=demo.shapes.brook.nodes.find(q=>q[0]===453.75)||demo.shapes.brook.nodes[30];
   const branch=demo.add('river',[[546,218],[522,233],[489,234],confluence.slice()],{name:'East fork',style:{width:2.6},route:false});
   const key='@join-'+demo.editor.next++;
   confluence[2]=key;demo.shapes[branch].nodes.at(-1)[2]=key;
   demo.sync();return demo
  }
 }
 Object.assign(Draft,{ink,stamps,isLine,slug,lineHit,min,boundsOf,validate,tools});
 return Draft
})();
if(typeof module!=='undefined'&&module.exports)module.exports=AtlasDraft;
