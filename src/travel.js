'use strict';
// A classic script: load roads.js first. Distances use the world's planar
// coordinates. Named links are always stable place IDs, never display labels.
const AtlasTravel=(()=>{
 const makeNetwork=typeof module!=='undefined'&&module.exports?require('./roads.js'):makeRoadNetwork;
 const names={direct:'Straight',draw:'Draw',road:'Road',sea:'Sea',river:'River'};
 const paceNames={foot:'On foot',horse:'Horse',wagon:'Wagon',army:'Army',ship:'Ship',boat:'River boat'};
 const profiles={foot:18,horse:35,wagon:12,army:15,ship:100,boat:40,up:9};
 const methods=mode=>mode==='sea'?['ship']:mode==='river'?['boat']:['foot','horse','wagon','army'];
 const gap=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
 const length=points=>points.slice(1).reduce((n,p,i)=>n+gap(points[i],p),0);
 const point=p=>[p.x,p.y];
 const check=(test,msg)=>{if(!test)throw new Error(msg)};
 const valid=p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite);
 const equal=(a,b)=>gap(a,b)<1e-7;
 const fmt=n=>n.toLocaleString('en-US',{maximumFractionDigits:n<10?2:n>=1000?0:1});
 const amount=(n,unit)=>n>0&&n<.01?'<0.01 '+unit:fmt(n)+' '+unit;
 function summary(t){
  if(t.distance===0&&(t.local||t.legs?.length&&t.legs.every(l=>l.local)))return 'Local transfer';
  const partial=t.excluded>.01;
  const timing=t.days===null||t.incomplete?'':' · '+amount(t.days,t.days===1?'day':'days');
  return (t.approximate?'≈ ':'')+amount(t.distance,t.unit)+timing+
   (partial?' · Mapped portion only · ≈ '+amount(t.excluded,t.unit)+' excluded':'')
 }
 const byId=list=>new Map(list.map(p=>[p.id,p]));
 const copy=o=>JSON.parse(JSON.stringify(o));
 function rate(n){check(Number.isFinite(n)&&n>0,'Enter a positive daily distance.');return n}

 // Reaches follow the current. A parent begins at a reviewed confluence
 // unless joinAt gives the meeting point along the parent.
 // Projection onto a line never creates a new connection between rivers.
 function waterways({reaches={},stops=[]}={}){
  const paths=new Map(),index=byId(stops);
  for(const [key,r] of Object.entries(reaches)){
   check(r.points.length>=2&&r.points.every(valid),'Invalid river geometry.');
   const s=[0];
   for(let i=1;i<r.points.length;i++)s.push(s[i-1]+gap(r.points[i-1],r.points[i]));
   check(s.at(-1)>0,'Empty river reach.');
   paths.set(key,{...r,s})
  }
  for(const [key,r] of paths){
   if(r.joinAt!=null){
    check(valid(r.joinAt)&&r.parent&&gap(r.points.at(-1),r.joinAt)<1e-6,'Detached river mouth.');
    r.confluence=project(r.parent,r.joinAt);
    check(r.confluence?.offset<1e-6,'Detached river confluence.')
   }
   const seen=new Set();
   for(let k=key;k;k=paths.get(k).parent){
    check(paths.has(k)&&!seen.has(k),'Invalid river confluence.');seen.add(k)
   }
  }
  function project(key,xy){
   const r=paths.get(key);
   if(!r)return null;
   let best=null;
   for(let i=1;i<r.points.length;i++){
    const [x,y]=r.points[i-1],dx=r.points[i][0]-x,dy=r.points[i][1]-y;
    if(!dx&&!dy)continue;
    const t=Math.max(0,Math.min(1,((xy[0]-x)*dx+(xy[1]-y)*dy)/(dx*dx+dy*dy)));
    const p=[x+dx*t,y+dy*t],offset=gap(p,xy);
    if(!best||offset<best.offset)best={key,point:p,s:r.s[i-1]+t*(r.s[i]-r.s[i-1]),offset}
   }
   return best
  }
  function locate(p){
   const q=index.get(p.id);
   return q?project(q.reach,q.point):p.reach?project(p.reach,p.point):null
  }
  function snap(xy,tolerance){
   let best=null;
   for(const key of paths.keys()){
    const hit=project(key,xy);
    if(hit.offset<=tolerance&&(!best||hit.offset<best.offset))best=hit
   }
   if(!best)return null;
   const marker=stops.find(q=>q.mark&&q.reach===best.key&&gap(q.point,best.point)<Math.min(3,tolerance));
   return marker?{id:marker.id}:{point:best.point,reach:best.key}
  }
  function trail(start){
   if(!start)return [];
   const chain=[start];let key=start.key;
   while(paths.get(key).parent){
    const r=paths.get(key);key=r.parent;
    chain.push(r.confluence||{key,s:0,point:paths.get(key).points[0]})
   }
   return chain
  }
  function route(a,b,era){
   const A=trail(locate(a)),B=trail(locate(b)),parts=[],notes=new Set();
   let u,v;
   while(A.length&&B.length&&A.at(-1).key===B.at(-1).key){u=A.pop();v=B.pop()}
   check(u,'No mapped river connects these stops.');
   function section(p,q){
    if(Math.abs(p.s-q.s)<1e-7)return;
    const r=paths.get(p.key),low=Math.min(p.s,q.s),high=Math.max(p.s,q.s),upstream=p.s>q.s;
    const mid=r.points.filter((_,i)=>r.s[i]>low+1e-8&&r.s[i]<high-1e-8);
    if(upstream)mid.reverse();
    parts.push({name:r.name||p.key,points:[p.point,...mid,q.point],upstream,units:high-low});
    if(r.note)notes.add(r.note);
    if(r.notesByEra?.[era])notes.add(r.notesByEra[era])
   }
   function end(p){const r=paths.get(p.key);return {key:p.key,s:r.s.at(-1),point:r.points.at(-1)}}
   A.forEach(p=>section(p,end(p)));section(u,v);B.reverse().forEach(p=>section(end(p),p));
   for(const s of [a,b])if(index.get(s.id)?.note)notes.add(index.get(s.id).note);
   check(parts.length||!a.id||!b.id,'These stops share a mapped river point. '+([...notes].join(' ')||'No distance is charted between them.'));
   return {parts,notes:[...notes]}
  }
  return {route,snap,index,paths,locate}
 }

 function create(world,options={}){
  const places=byId(world.places),rules=world.roadRules||{},water=waterways(world.rivers);
  check(places.size===world.places.length,'Duplicate location IDs.');
  const sea=world.sea||{},ports=byId(sea.ports||[]);
  const networks=new Map(),pins=world.places.map(p=>({...p,name:p.id}));
  for(const [key,dates] of Object.entries(rules.available||{})){
   check(Object.hasOwn(world.roads||{},key)&&Array.isArray(dates)&&dates.every(d=>world.eras?.includes(d)),'Unknown road or road date: '+key);
  }
  function network(date){
   const key=rules.available?date:'*';
   if(networks.has(key))return networks.get(key);
   const active=r=>!Object.hasOwn(rules.available||{},r)||rules.available[r].includes(date);
   const subset=o=>Object.fromEntries(Object.entries(o||{}).filter(([r])=>active(r)));
   const graph=makeNetwork(subset(world.roads),{...rules,sites:subset(rules.sites),
    connections:(rules.connections||[]).filter(j=>j.roads.every(active)),
    sharedEnds:(rules.sharedEnds||[]).filter(j=>j.roads.every(active)),
    junctions:(rules.junctions||[]).filter(pair=>pair.every(active)),
    namesBeforeJunction:(rules.namesBeforeJunction||[]).filter(j=>active(j.road)&&active(j.crossing)),
    local:rules.local?.roads.every(active)?rules.local:undefined},pins);
   networks.set(key,graph);return graph
  }
  for(const date of world.eras||[world.defaultEra])network(date);
  for(const q of water.index.values())if(q.mark&&!places.has(q.id)){
   places.set(q.id,{...q,x:q.point[0],y:q.point[1]})
  }
  const modes=['direct','draw'];
  if(Object.keys(world.roads||{}).length)modes.push('road');
  if(ports.size>1&&Object.keys(sea.paths||{}).length)modes.push('sea');
  if(water.paths.size)modes.push('river');
  const scale=world.milesPerUnit,measured=scale!=null;
  if(measured)rate(scale);
  const multiplier=scale??1,unit=measured?'mi':'map units';
  let era=String(options.era??world.defaultEra??''),mode=options.mode||'direct',entries=[],title='';
  const rates={...profiles,...world.travelRates},storageKey='atlas.journeys.v1.'+world.id;
  let land='foot';
  const checkEra=e=>check(!world.eras||world.eras.includes(e),'Unknown date.');
  const available=(p,date)=>p&&!p.outline&&(p.dates?.[date]?.route??p.route)!==false&&(!p.available||p.available.includes(date));
  const label=(p,date)=>p.dates?.[date]?.name||p.names?.[date]||p.name;
  function onSheet(p){
   check(valid(p),'Invalid waypoint.');
   if(world.bounds){
    const [x,y,w,h]=world.bounds;
    check(p[0]>=x&&p[0]<=x+w&&p[1]>=y&&p[1]<=y+h,'Choose a point inside the map.')
   }
   return p
  }
  checkEra(era);check(modes.includes(mode),'Unknown route type.');
  function road(p,date){
   const roads=network(date);
   if(p.id&&!water.index.get(p.id)?.road)return roads.sites.get(p.id);
   return roads.at({x:p.point[0],y:p.point[1]},1e-5)
  }
  function stop(s,date,i){
   if(s.id){
    const p=places.get(s.id);check(available(p,date),'A stop is unavailable on this date.');
    return {id:p.id,name:label(p,date),point:point(p)}
   }
   onSheet(s.point);
   if(s.reach)check(water.locate(s)?.offset<1e-5,'Point outside the river.');
   return {point:s.point.slice(),reach:s.reach,name:water.paths.get(s.reach)?.name||'Waypoint '+(i+1)}
  }
  function accessible(s,via,date=era){
   if(via==='road')check(road(s,date),'Choose a stop on a mapped road.');
   if(via==='river')check(water.locate(s),'Choose a stop on a mapped river.');
   if(via==='sea')check(ports.has(s.id),'Choose a listed port.')
  }
  function choices(){
   const list=[];
   for(const p of places.values()){
    if(!available(p,era))continue;
    if(mode==='road'&&!network(era).sites.has(p.id)&&!water.index.get(p.id)?.road)continue;
    if(mode==='river'&&!water.index.has(p.id))continue;
    if(mode==='sea'&&!ports.has(p.id))continue;
    if(entries.at(-1)?.id!==p.id)list.push({id:p.id,name:label(p,era)})
   }
   return list.sort((a,b)=>a.name.localeCompare(b.name,'en'))
  }
  function voyage(a,b){
   const A=ports.get(a.id),B=ports.get(b.id),notes=[A.note,B.note,'Plotted sailing estimate. Weather and port delays are excluded.'].filter(Boolean);
   const ids=sea.paths[a.id+'|'+b.id]||sea.paths[b.id+'|'+a.id]?.slice().reverse();
   check(Array.isArray(ids)&&ids.length,'No mapped sailing passage between these ports.');
   if((A.approach||a.id)===(B.approach||b.id))return {parts:[],local:true,notes:[...notes,'Shared anchorage. Local transfer excluded.']};
   const points=ids.map(i=>sea.nodes[i]);check(points.every(valid),'Invalid sailing path.');
   // Ports with a common anchorage share its approach, even if the
   // corresponding map symbols have been moved apart for clarity.
   const approach=(port,s)=>places.has(port.approach)?point(places.get(port.approach)):s.point;
   return {parts:[{name:'Sea',points,units:length(points)}],notes,start:approach(A,a),end:approach(B,b)}
  }
  function overland(a,b,date){
   const roads=network(date);
   const path=roads.route(road(a,date),road(b,date));check(path,'No mapped road connects these stops.');
   const parts=path.legs.map(l=>({name:l.road,points:l.points.map(point),units:l.units}));
   const notes=[];
   for(const id of path.gaps)if(id!==path.local?.name)notes.push('Transfer at '+(places.get(id)?.name||id)+' excluded.');
   let start=a.point,end=b.point;
   if(path.local){
    const local=path.local;
    notes.push(local.warning||local.note);
    // The local handoff itself is unmeasured. Use each road's own
    // registered approach instead of counting the space between icons.
    const sides=local.stops.map((id,i)=>{
     const site=roads.sites.get(id);
     return {id,pin:point(site.pin),access:point(site.access.find(q=>q.road===local.roads[i]))}
    });
    const endpoint=(s,pos)=>sides.find(side=>equal(side.access,pos)&&local.stops.includes(s.id))?.pin||s.point;
    if(parts.length){
     start=endpoint(a,parts[0].points[0]);end=endpoint(b,parts.at(-1).points.at(-1));
     for(let i=1;i<parts.length;i++){
      const left=sides.find(q=>equal(q.access,parts[i-1].points.at(-1)));
      const right=sides.find(q=>equal(q.access,parts[i].points[0]));
      if(left&&right&&left!==right)parts[i].handoff=gap(left.access,left.pin)+gap(right.access,right.pin)
     }
    }
   }
   for(const part of parts){
    const note=rules.notes?.[part.name];
    if(typeof note==='string'&&!notes.includes(note))notes.push(note)
   }
   for(const hint of rules.cautions||[]){
    const [left,top,right,bottom]=hint.bounds;
    if(hint.eras.includes(date)&&parts.some(p=>p.points.some(([x,y])=>x>=left&&x<=right&&y>=top&&y<=bottom)))notes.push(hint.note)
   }
   // A through route may contain a free transfer between nearby stops.
   // The transfer does not cancel mileage on either side of it.
   return {parts,notes,start,end,local:!!path.local&&!parts.length}
  }
  function geometry(a,b,e,date){
   const local=a.id&&b.id&&network(date).neighbours(a.id,b.id);
   if(e.mode==='draw'){
    check(Array.isArray(e.path)&&e.path.length>=2&&e.path.every(onSheet)&&equal(a.point,e.path[0])&&equal(b.point,e.path.at(-1)),'Invalid drawn course.');
    return {parts:[{name:'Drawn route',points:e.path,units:length(e.path)}],notes:['Drawn path only.']}
   }
   if(e.mode==='sea')return voyage(a,b);
   if(e.mode==='river')return water.route(a,b,date);
   if(local)return {parts:[],local:true,notes:[local.distance,local.note].filter(Boolean)};
   if(e.mode==='road')return overland(a,b,date);
   const override=measured&&a.id&&b.id&&world.directDistances?.find(q=>q.stops.includes(a.id)&&q.stops.includes(b.id));
   // Keep the visible line attached to the selectable markers. Insets and
   // deliberately separated symbols can carry independent measuring points.
   const anchor=s=>places.get(s.id)?.measurePoint??s.point;
   const A=anchor(a),B=anchor(b);
   const notes=[override?override.note:'Straight line only. Terrain, water and crossings are ignored.'];
   if(!override&&(A!==a.point||B!==b.point))notes.push('Distance uses the geographic position of a displaced map symbol.');
   return {parts:[{name:'Straight line',points:[a.point,b.point],units:override?override.miles/multiplier:gap(A,B)}],notes}
  }
  function totalDays(items){
   if(!measured)return null;
   const days=items.reduce((n,item)=>n+item.days,0);
   check(Number.isFinite(days),'Enter a larger daily distance.');
   return days
  }
  // Reuse measured sections when a reader edits a speed. A single river
  // leg can travel downstream and then upstream on a different reach.
  function timed(route,e){
   rate(e.rate);if(e.mode==='river')rate(e.up);
   const sections=route.sections.map(s=>({...s,days:measured?s.distance/(s.upstream?e.up:e.rate):null}));
   return {...route,sections,days:totalDays(sections),method:e.method,rate:e.rate,up:e.up}
  }
  function leg(a,b,e,date){
   check(modes.includes(e.mode)&&methods(e.mode).includes(e.method),'Invalid travel mode.');
   check(!a.id||a.id!==b.id,'Choose a different stop.');
   accessible(a,e.mode,date);accessible(b,e.mode,date);
   const {parts,notes,local=false,start=a.point,end=b.point}=geometry(a,b,e,date);
   let distance=0,excluded=0,last=start;
   const sections=[];
   for(const part of parts){
    const d=part.units*multiplier;
    distance+=d;
    excluded+=(part.handoff??gap(last,part.points[0]))*multiplier;last=part.points.at(-1);
    const prev=sections.at(-1);
    if(prev&&prev.name===part.name&&prev.upstream===part.upstream)prev.distance+=d;
    else sections.push({name:part.name,distance:d,upstream:part.upstream})
   }
   check(Number.isFinite(distance)&&(distance>0||local),'Choose two distinct points on this route.');
   if(parts.length)excluded+=gap(last,end)*multiplier;
   if(excluded>.01)notes.push('Approaches and gaps of about '+amount(excluded,unit)+' excluded.');
   const incomplete=excluded>.01&&excluded>=distance;
   if(incomplete)notes.push('The unmeasured gap is at least as long as the mapped route. Total travel time is unknown.');
   if(world.travelNote)notes.push(world.travelNote);
   return timed({mode:e.mode,lines:parts.map(p=>p.points),unit,distance,sections,local,excluded,incomplete,
    approximate:!!world.approximate,note:notes.filter(Boolean).join(' ')},e)
  }
  function compute(list,date){
   const stops=list.map((s,i)=>stop(s,date,i));
   const legs=list.slice(1).map((s,i)=>leg(stops[i],stops[i+1],s,date));
   return {valid:true,stops,legs,unit,distance:legs.reduce((n,l)=>n+l.distance,0),
    excluded:legs.reduce((n,l)=>n+l.excluded,0),incomplete:legs.some(l=>l.incomplete),
    days:totalDays(legs)}
  }
  let journey=compute([],era);
  const trip=()=>({...journey,title,era,approximate:!!world.approximate});
  function emit(reason){options.onChange?.(trip(),reason)}
  const currentMethod=()=>['river','sea'].includes(mode)?methods(mode)[0]:land;
  function settings(){
   const method=currentMethod();
   return {mode,method,rate:rates[method],...(mode==='river'?{up:rates.up}:{})}
  }
  function commit(list){
   const next=compute(list,era);entries=list;journey=next;emit();return true
  }
  function refresh(){
   try{journey=compute(entries,era)}
   catch(error){journey={...compute([],era),valid:false,error:error.message,stops:entries.map((s,i)=>{
    const p=places.get(s.id);return p?{id:p.id,name:label(p,era),point:point(p)}:stop(s,era,i)
   })}}
   emit()
  }
  function add(value,tolerance=0){
   let next;
   if(typeof value==='string')next={id:value};
   else{
    check(valid(value)&&tolerance>=0&&Number.isFinite(tolerance),'Invalid map position.');
    onSheet(value);
    if(mode==='river')next=water.snap(value,tolerance);
    else if(mode==='road'){
     const hit=network(era).at({x:value[0],y:value[1]},tolerance)?.access[0];
     if(hit)next={point:point(hit)}
    }else next={point:value.slice()}
   }
   check(next,'Tap a mapped route or choose a listed stop.');
   const s=stop(next,era,entries.length);accessible(s,mode);
   if(entries.length){
    Object.assign(next,settings());
    if(mode==='draw')next.path=[journey.stops.at(-1).point,s.point]
   }
   return commit([...entries,next])
  }
  function draw(points){
   check(Array.isArray(points)&&points.length>=2&&points.every(valid),'Draw a path on the map.');
   const path=points.map(p=>onSheet(p).slice()),next=entries.slice();
   if(!next.length)next.push({point:path[0]});
   else if(!equal(journey.stops.at(-1).point,path[0]))path.unshift(journey.stops.at(-1).point);
   next.push({point:path.at(-1),mode:'draw',method:land,rate:rates[land],path});
   return commit(next)
  }
  function setEra(value){
   const next=String(value);checkEra(next);
   if(era!==next){era=next;refresh()}
  }
  function setMode(value){
   check(modes.includes(value),'This world has no such travel mode.');
   mode=value;options.onMode?.(mode)
  }
  function setPace(method,value,up,{nextOnly=false}={}){
   check(methods(mode).includes(method),'Unknown pace.');
   rate(value);if(mode==='river')rate(up);
   // A speed belongs to a method. Walking on a road and walking a drawn
   // path share a speed. Preserve the other direction of a river journey.
   const daily=value!==rates[method],upriver=method==='boat'&&up!==rates.up;
   const revise=measured&&!nextOnly&&(daily||upriver)&&entries.some(e=>e.method===method);
   if(revise){
    check(journey.valid,journey.error);
    const change={};
    if(daily)change.rate=value;
    if(upriver)change.up=up;
    const list=entries.map(e=>e.method===method?{...e,...change}:e);
    // Validate the entire candidate before changing either the defaults or
    // the itinerary. Partial input must leave the last valid trip intact.
    const legs=journey.legs.map((l,i)=>l.method===method?timed(l,list[i+1]):l);
    journey={...journey,legs,days:totalDays(legs)};
    entries=list
   }
   rates[method]=value;
   if(method==='boat')rates.up=up;
   if(!['boat','ship'].includes(method))land=method;
   if(revise)emit('pace')
  }
  function record(name=title){
   check(journey.valid,'Resolve unavailable stops before saving.');
   return {schema:1,world:world.id,version:world.version,era,title:String(name).trim().slice(0,100),stops:copy(entries)}
  }
  function load(data){
   const r=typeof data==='string'?JSON.parse(data):data;
   check(r?.schema===1&&r.world===world.id&&r.version===world.version&&Array.isArray(r.stops),'Incompatible journey.');
   checkEra(r.era);
   const list=r.stops.map((s,i)=>{
    check(s&&typeof s==='object','Invalid stop.');
    const entry=s.id?{id:s.id}:{point:s.point,reach:s.reach};
    if(i){
     Object.assign(entry,{mode:s.mode,method:s.method,rate:s.rate});
     if(s.mode==='river')entry.up=s.up;
     if(s.mode==='draw')entry.path=s.path
    }
    return copy(entry)
   });
   const next=compute(list,r.era);
   const changed=era!==r.era;
   era=r.era;entries=list;journey=next;title=String(r.title||'').slice(0,100);
   // Old records may have several rates for one method. Resume the last
   // pace used for each one without normalising any earlier leg.
   for(const e of list.slice(1)){
    rates[e.method]=e.rate;
    if(e.method==='boat')rates.up=e.up;
    else if(e.method!=='ship')land=e.method
   }
   if(list.length>1)setMode(list.at(-1).mode);
   if(changed)options.onEra?.(era);
   emit();return true
  }
  function storage(){return options.storage||globalThis.localStorage}
  function library(){
   const value=JSON.parse(storage().getItem(storageKey)||'[]');
   check(Array.isArray(value)&&value.every(r=>typeof r?.title==='string'),'Invalid local journey library.');return value
  }
  function save(name,replace=false){
   const r=record(name);check(r.title&&entries.length>1,'Name a journey with at least two stops.');
   const list=library(),i=list.findIndex(q=>q.title===r.title);
   check(i<0||replace,'Choose a new journey name.');
   if(i<0)list.push(r);else list[i]=r;
   storage().setItem(storageKey,JSON.stringify(list));title=r.title;emit();return true
  }
  function open(name){return load(library().find(q=>q.title===name))}
  return {add,draw,setMode,setEra,setPace,record,load,save,open,choices,
   saved:()=>library().map(r=>r.title),get modes(){return modes.slice()},get pace(){return settings()},
   get defaults(){return {...rates}},get trip(){return trip()},get mode(){return mode},
   undo(){if(entries.length){entries.pop();refresh()}},
   clear(){title='';commit([])}
  }
 }
 function describe(leg){
  return leg.sections.map(s=>s.name+(s.upstream===undefined?'':s.upstream?' ↑':' ↓')+' '+amount(s.distance,leg.unit)).join(' → ')
 }
 function text(trip){
  check(trip.valid,'Resolve unavailable stops before exporting.');
  return [trip.title||'Journey',trip.era,summary(trip),'',...trip.stops.flatMap((s,i)=>{
   const l=trip.legs[i-1];
   return [String(i+1)+'. '+s.name,...(l?['   '+names[l.mode]+' · '+summary(l),
    ...(l.days===null?[]:['   '+paceNames[l.method]+' · '+l.rate+(l.up?' down / '+l.up+' up':'')+' '+l.unit+'/day']),
    '   '+describe(l),'   '+l.note]:[])]
  })].join('\n')
 }
 // A standalone printable itinerary sketch in the world's own XY space. No
 // geographic projection or third-party artwork is assumed by this export.
 function svg(trip){
  check(trip.valid&&trip.legs.length,'Add a route first.');
  const escape=s=>String(s).replace(/[&<>]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[c]));
  const lines=trip.legs.flatMap(l=>l.lines),all=[...trip.stops.map(s=>s.point),...lines.flat()];
  let x=Infinity,y=Infinity,r=-Infinity,b=-Infinity;
  for(const [a,d] of all){x=Math.min(x,a);y=Math.min(y,d);r=Math.max(r,a);b=Math.max(b,d)}
  const k=Math.min(700/Math.max(1,r-x),450/Math.max(1,b-y));
  const xy=p=>[(380+(p[0]-(r+x)/2)*k).toFixed(2),(315+(p[1]-(b+y)/2)*k).toFixed(2)];
  const height=580+trip.stops.length*51;
  function caption(y,words,size=16){
   // Keep the summary legible even with long titles and approach warnings.
   const fit=words.length*size*.57>700?' textLength="695" lengthAdjust="spacingAndGlyphs"':'';
   return '<text x="30" y="'+y+'" font-size="'+size+'"'+fit+'>'+escape(words)+'</text>'
  }
  return '<svg xmlns="http://www.w3.org/2000/svg" width="760" height="'+height+'" viewBox="0 0 760 '+height+'" font-family="serif" fill="#112c32">'+
   '<title>'+escape(trip.title||'Journey')+'</title><rect width="100%" height="100%" fill="white"/>'+
   caption(30,[trip.title||'Journey',trip.era].filter(Boolean).join(' · '),21)+caption(57,summary(trip))+
   lines.map(line=>'<polyline points="'+line.map(p=>xy(p).join(',')).join(' ')+'" fill="none" stroke="#286669" stroke-width="3"/>').join('')+
   trip.stops.map((s,i)=>{
    const [u,v]=xy(s.point),leg=trip.legs[i-1];
    return '<circle cx="'+u+'" cy="'+v+'" r="11"/><text x="'+u+'" y="'+(+v+5)+'" text-anchor="middle" fill="white">'+(i+1)+'</text>'+
     caption(575+i*51,(i+1)+'. '+s.name+(leg?' · '+names[leg.mode]:''),18)+(leg?caption(596+i*51,summary(leg)):'')
   }).join('')+'</svg>'
 }

 function mount(container,world,options={}){
  const root=document.createElement('section');root.className='at-travel';
  root.setAttribute('aria-label','Journey planner');
  root.innerHTML=`
  <div class="at-row"><label>Next leg<select data-key="mode"></select></label>
   <label data-key="methodRow">Travel by<select data-key="method"></select></label></div>
  <div class="at-row" data-key="pace"><label><span data-key="rateLabel"></span><input type="number" step="any" min="0.01" data-key="rate"></label>
   <label data-key="upRow">Upriver mi/day<input type="number" step="any" min="0.01" data-key="up"></label></div>
  <p data-key="hint"></p>
  <div class="at-row"><label><span data-key="stopLabel"></span><select data-key="stop"></select></label><button data-key="add">Add</button></div>
  <p data-key="notice" role="status"></p><output data-key="total"></output>
  <ol data-key="list"></ol>
  <div class="at-row"><button data-key="undo">Undo</button><button data-key="clear">Clear</button><button data-key="fit">Fit route</button></div>
  <details><summary>Save, open or export</summary>
   <label>Journey name<input data-key="name" maxlength="100"></label>
   <div class="at-row"><button data-key="save">Save on this device</button></div>
   <div class="at-row"><label>Saved journeys<select data-key="saved"></select></label><button data-key="open">Open</button></div>
   <label>Import journey<input type="file" accept=".json,application/json" data-key="import"></label>
   <div class="at-row"><button data-key="txt">Text</button><button data-key="json">JSON</button><button data-key="svg">SVG</button><button data-key="print">Print</button></div>
  </details>`;
  for(const button of root.querySelectorAll('button'))button.type='button';
  const el=Object.fromEntries([...root.querySelectorAll('[data-key]')].map(e=>[e.dataset.key,e]));
  const api=create(world,{...options,onChange:(trip,reason)=>{render(reason);options.onChange?.(trip)},onMode:mode=>{controls();options.onMode?.(mode)}});
  container.replaceChildren(root);
  function tryAction(fn){
   el.notice.textContent='';
   try{return fn()}catch(err){el.notice.textContent=err.message;return false}
  }
  function choices(){
   const items=api.choices(),names=new Set(),dupes=new Set();
   for(const p of items){if(names.has(p.name))dupes.add(p.name);names.add(p.name)}
   el.stop.replaceChildren(new Option('Choose a stop…',''),...items.map(p=>new Option(p.name+(dupes.has(p.name)?' · '+p.id:''),p.id)));
   el.add.disabled=true
  }
  function controls(){
   const {mode,method,rate,up}=api.pace,unscaled=api.trip.days===null;
   el.mode.value=mode;
   el.method.replaceChildren(...methods(mode).map(m=>new Option(paceNames[m],m)));
   el.method.value=method;
   el.methodRow.hidden=unscaled||methods(mode).length<2;
   el.rateLabel.textContent=mode==='river'?'Downriver mi/day':'Miles per day';
   el.rate.value=rate;el.up.value=up||'';el.upRow.hidden=mode!=='river';el.pace.hidden=unscaled;
   el.hint.textContent=({direct:'Choose stops or tap the map. Straight lines ignore terrain.',
    draw:'Trace a path on the map. Each stroke continues from the last stop.',
    sea:'Choose two ports with a plotted sailing path.',river:'Choose river stops or tap a marked reach.',
    road:'Choose road stops or tap a mapped road.'})[mode]+(unscaled?' No calibrated scale. Distances use map units.':
     ' Speed changes update all legs using this travel method.'+(world.travelNote?' '+world.travelNote:''));
   choices()
  }
  const rows=[];
  function showLeg(leg,i){
   const {head,body}=rows[i];
   head.textContent=names[leg.mode]+' · '+summary(leg);
   const pace=leg.days===null||leg.local?'':paceNames[leg.method]+' · '+leg.rate+(leg.up?' down / '+leg.up+' up':'')+' mi/day';
   body.textContent=[describe(leg),pace,leg.note].filter(Boolean).join('. ');
  }
  function render(reason){
   const t=api.trip;
   el.total.textContent=t.valid&&t.stops.length?summary(t):'';
   // Editing a number keeps expanded summaries and the pending next stop.
   if(reason==='pace'){t.legs.forEach(showLeg);return}
   rows.length=0;
   el.stopLabel.textContent=t.stops.length?'Next stop':'Start';
   el.list.replaceChildren(...t.stops.map((p,i)=>{
    const li=document.createElement('li'),leg=t.legs[i-1];li.textContent=p.name;
    if(leg){
     const details=document.createElement('details'),head=document.createElement('summary'),body=document.createElement('p');
     rows.push({head,body});showLeg(leg,i-1);
     details.append(head,body);li.append(details)
    }
    return li
   }));
   el.notice.textContent=t.valid?'':t.error+' Change the date, undo or clear.';
   el.undo.disabled=el.clear.disabled=!t.stops.length;
   el.fit.disabled=!t.stops.length||!t.valid;
   for(const k of ['save','txt','json','svg','print'])el[k].disabled=!t.legs.length||!t.valid;
   choices()
  }
  function library(){
   const titles=api.saved();
   el.saved.replaceChildren(...titles.map(t=>new Option(t,t)));
   if(titles.includes(api.trip.title))el.saved.value=api.trip.title;
   el.open.disabled=!titles.length
  }
  // Capture the engine methods before decorating the mounted API.
  const {add:addStop,draw:addStroke,setPace:applyPace}=api;
  function prepare(){if(api.trip.days!==null)applyPace(el.method.value,el.rate.valueAsNumber,el.up.valueAsNumber)}
  function setPace(...args){
   applyPace(...args);
   const {method,rate,up}=api.pace;
   el.method.value=method;el.rate.value=rate;el.up.value=up||''
  }
  const add=(...args)=>tryAction(()=>{prepare();return addStop(...args)});
  const draw=points=>tryAction(()=>{prepare();return addStroke(points)});
  el.mode.replaceChildren(...api.modes.map(m=>new Option(names[m],m)));
  el.mode.onchange=()=>tryAction(()=>api.setMode(el.mode.value));
  el.method.onchange=()=>{el.rate.value=api.defaults[el.method.value];tryAction(prepare)};
  el.rate.oninput=el.up.oninput=el.rate.onchange=el.up.onchange=()=>tryAction(prepare);
  el.stop.onchange=()=>{el.add.disabled=!el.stop.value};
  el.add.onclick=()=>{if(add(el.stop.value))options.onFit?.(api.trip)};
  el.undo.onclick=()=>tryAction(api.undo);el.clear.onclick=()=>tryAction(()=>{api.clear();el.name.value=''});
  el.fit.hidden=!options.onFit;el.fit.onclick=()=>options.onFit(api.trip);
  el.print.hidden=!options.onPrint;el.print.onclick=()=>options.onPrint({...api.trip,title:el.name.value.trim()});
  el.save.onclick=()=>tryAction(()=>{api.save(el.name.value);library();el.notice.textContent='Saved on this device.'});
  el.open.onclick=()=>tryAction(()=>{api.open(el.saved.value);el.name.value=api.trip.title;options.onFit?.(api.trip)});
  el.import.onchange=async()=>{
   const file=el.import.files?.[0];if(!file)return;
   try{
    if(file.size>5000000)throw Error('Choose a journey file under 5 MB.');
    const raw=await file.text();
    tryAction(()=>{api.load(raw);el.name.value=api.trip.title;options.onFit?.(api.trip)})
   }catch(e){el.notice.textContent=e.message}
   finally{el.import.value=''}
  };
  function download(ext,type,body){
   const a=document.createElement('a'),url=URL.createObjectURL(new Blob([body],{type}));
   a.href=url;a.download='journey.'+ext;a.click();setTimeout(()=>URL.revokeObjectURL(url),20000)
  }
  const exportTrip=()=>({...api.trip,title:el.name.value.trim()});
  el.txt.onclick=()=>download('txt','text/plain',text(exportTrip()));
  el.json.onclick=()=>download('json','application/json',JSON.stringify({...api.record(el.name.value),summary:summary(api.trip)},null,2));
  el.svg.onclick=()=>download('svg','image/svg+xml',svg(exportTrip()));
  render();controls();tryAction(library);
  function draft(){return {record:api.record(el.name.value),pace:api.pace}}
  function restoreDraft({record,pace},era){
   api.load({...record,era});
   api.setMode(pace.mode);api.setPace(pace.method,pace.rate,pace.up,{nextOnly:true});
   el.name.value=api.trip.title;controls();library()
  }
  return Object.assign(api,{add,draw,setPace,draft,restoreDraft,destroy:()=>root.remove()})
 }
 return Object.freeze({create,mount,text,svg})
})();
if(typeof module!=='undefined'&&module.exports)module.exports=AtlasTravel;
else globalThis.AtlasTravel=AtlasTravel;
