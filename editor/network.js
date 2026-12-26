'use strict';
// A registered route can span several ink strokes and share only some of
// its bends with another chart. Edit world coordinates, never screen marks.
const AtlasNetwork=(()=>{
 const Draft=typeof module!=='undefined'&&module.exports?require('./model.js'):AtlasDraft;
 const {ink,lineHit,slug,tools}=Draft,{distance}=ink;
 const EPS=1e-6,ROUND=.01000001; // Only for places explicitly listed on a road.
 const same=(a,b)=>a&&b&&distance(a,b)<EPS;
 const pair=p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite);
 const xy=p=>[p.x,p.y];
 const copy=p=>p.slice(0,2);
 const need=(ok,message)=>{if(!ok)throw Error(message)};
 const has=(o,k)=>Object.hasOwn(o||{},k);
 const safe=k=>typeof k==='string'&&k.length>0&&k.length<=200&&k===k.trim()&&
  !has(Object.prototype,k)&&k!=='prototype'&&!/[\u0000-\u001f]/.test(k);
 const checkKind=k=>need(k==='road'||k==='river','Choose a road or river.');
 const lines=(w,kind)=>kind==='road'?w.roads||{}:w.rivers?.reaches||{};
 const layers=pack=>[...pack.world.layers||[],...pack.art?.layers||[]];
 const pointsOf=(w,kind,k)=>kind==='road'?w.roads[k]:w.rivers.reaches[k].points;
 const getPlace=(w,id)=>w.places.find(p=>p.id===id&&!p.outline);
 const active=(p,date)=>!p.outline&&(!p.available||p.available.includes(date))&&(p.dates?.[date]?.route??p.route)!==false;
 const dates=(w,kind,k)=>(kind==='road'?w.roadRules?.available?.[k]:null)||w.eras;
 const fractions=(p,q,t)=>[p[0]+t*(q[0]-p[0]),p[1]+t*(q[1]-p[1])];
 const scaled=(p,q,base,k)=>base.map((v,i)=>v+(p[i]-q[i])*k);
 const position=(p,line)=>{
  const hit=lineHit(p,line);
  return {...hit,at:hit.i-1+hit.t}
 };
 // Checking a long road against the vertices of another is common in the
 // inspector. Reject disjoint segment boxes before doing any projection.
 function onLine(p,line){
  const [x,y]=p;
  for(let i=1;i<line.length;i++){
   const a=line[i-1],b=line[i];
   if(x<Math.min(a[0],b[0])-EPS||x>Math.max(a[0],b[0])+EPS||
      y<Math.min(a[1],b[1])-EPS||y>Math.max(a[1],b[1])+EPS)continue;
   if(lineHit(p,[a,b]).gap<EPS)return true
  }
  return false
 }
 function onMap(w,p){
  if(!pair(p))return false;
  const [x,y,a,b]=w.bounds;
  return p[0]>=x&&p[0]<=x+a&&p[1]>=y&&p[1]<=y+b
 }
 function validPoint(w,p){
  need(onMap(w,p),'Choose a point inside the map.');
  return copy(p)
 }
 function route(w,kind,key){
  checkKind(kind);
  need(safe(key)&&has(lines(w,kind),key),'Unknown '+kind+' '+key+'.');
  return pointsOf(w,kind,key)
 }
 function nearest(points,p,max){
  let index=-1;
  for(let i=0;i<points.length;i++){
   const d=distance(points[i],p);
   if(d<max){max=d;index=i}
  }
  return index
 }
 // The planner elides consecutive duplicate survey points before indexing
 // shared ends. Preserve the convention, including negative indices.
 function dense(points){
  const indices=[];
  for(let i=0;i<points.length;i++)if(!i||distance(points[i-1],points[i]))indices.push(i);
  return indices
 }
 function rowFor(w,kind,key){
  const points=pointsOf(w,kind,key),name=kind==='road'?key:w.rivers.reaches[key].name||key;
  return {kind,key,name,points,available:dates(w,kind,key),locks:new Set(),joins:new Set(),anchors:[],approaches:[]}
 }
 function anchor(row,point,details={}){
  const i=nearest(row.points,point,EPS);
  const a={...details,point,index:i};
  row.anchors.push(a);
  if(i>=0&&a.fixed)row.locks.add(i);
  if(i>=0&&a.other)row.joins.add(i);
  return a
 }
 function connection(rows,a,b,p,ref,field,q=p){
  for(const [key,other,point,peer] of [[a,b,p,q],[b,a,q,p]])
   anchor(rows.get(key),point,{other,peer,ref,field,token:'join:'+other})
 }
 // Some surveyors trace a branch just past its declared crossing. When a
 // real intersection falls in the first 5% of both adjoining segments,
 // translate the two handles together, retaining their original difference.
 // Neither a visual near miss nor an undeclared crossing can qualify.
 function shortOverrun(left,right){
  for(const [p,end] of [[left[0],left[1]],[left.at(-1),left.at(-2)]]){
   const j=nearest(right,p,Infinity),q=right[j];
   if(!q||same(p,q))continue;
   const dx=end[0]-p[0],dy=end[1]-p[1],x=q[0]-p[0],y=q[1]-p[1];
   for(const tip of [right[j-1],right[j+1]]){
    if(!tip)continue;
    const u=tip[0]-q[0],v=tip[1]-q[1],den=dx*v-dy*u;
    if(Math.abs(den)<1e-10)continue;
    const t=(x*v-y*u)/den,s=(x*dy-y*dx)/den;
    if(t>0&&t<=.05&&s>0&&s<=.05)return [p,q]
   }
  }
 }
 // Named road access alone is not a junction. Only declared crossings
 // exchange traffic. Mid-segment crossings continue to be solved by roads.js.
 function topology(w,kind,oldPin){
  const rows=new Map(Object.keys(lines(w,kind)).map(k=>[k,rowFor(w,kind,k)]));
  const places=new Map(w.places.map(p=>[p.id,xy(p)]));
  if(oldPin)places.set(oldPin.id,oldPin.point);
  if(kind==='road'){
   const rules=w.roadRules||{};
   for(const [key,row] of rows){
    for(const id of rules.sites?.[key]||[]){
     const p=places.get(id);if(!p)continue;
     const i=nearest(row.points,p,ROUND),q=i<0?position(p,row.points):null;
     if(i>=0||q.gap<ROUND)anchor(row,i>=0?row.points[i]:q.point,{site:id,token:'site:'+id,fixed:true});
     else row.approaches.push({token:'site:'+id,point:q.point,index:-1})
    }
    for(const s of w.rivers?.stops||[])if(s.road&&onLine(s.point,row.points))
     anchor(row,s.point,{token:'crossing:'+s.id,fixed:true})
   }
   for(const {roads,indexes,site} of rules.sharedEnds||[])roads.forEach((key,j)=>{
    const row=rows.get(key),index=dense(row.points).at(indexes[j]);
    anchor(row,row.points[index],{site,fixed:true,token:'handoff:'+roads[1-j]});
    row.joins.add(index)
   });
   for(const c of rules.connections||[])connection(rows,...c.roads,c.point,c,'point');
   for(const [a,b] of rules.junctions||[]){
    const left=rows.get(a).points,right=rows.get(b).points,seen=[];
    for(const [line,other] of [[left,right],[right,left]])for(const p of line)
     if(!seen.some(q=>same(q,p))&&onLine(p,other)){
      seen.push(p);connection(rows,a,b,p)
     }
    if(!seen.length){
     const ends=shortOverrun(left,right)||shortOverrun(right,left)?.reverse();
     if(ends)connection(rows,a,b,ends[0],null,null,ends[1])
    }
   }
  }else{
   for(const s of w.rivers?.stops||[]){
    const row=rows.get(s.reach);
    if(row)anchor(row,position(s.point,row.points).point,{fixed:true,token:'site:'+s.id})
   }
   for(const [key,row] of rows){
    const r=w.rivers.reaches[key];if(!r.parent)continue;
    const parent=rows.get(r.parent),p=row.points.at(-1),q=r.joinAt||parent.points[0];
    if(same(p,q))connection(rows,key,r.parent,p,r.joinAt?r:null,'joinAt');
    else{ // A reviewed transfer can have a real unmeasured gap.
     anchor(row,p,{fixed:true});anchor(parent,q,{fixed:true})
    }
   }
  }
  // One fixed end fixes the other handles on that exact junction too.
  let changed=true;
  while(changed){
   changed=false;
   for(const row of rows.values())for(const a of row.anchors)if(a.other&&a.index>=0&&!row.locks.has(a.index)){
    const b=rows.get(a.other);
    if(b.anchors.some(q=>same(q.point,a.peer)&&(q.fixed||b.locks.has(q.index)))){
     row.locks.add(a.index);changed=true
    }
   }
  }
  return rows
 }
 function list({world:w}){
  const out=[];
  for(const kind of ['road','river'])for(const row of topology(w,kind).values()){
   const {key,name,points,available,locks,joins}=row;
   out.push({kind,key,name,points:points.map(copy),available:[...available],locked:[...locks].sort((a,b)=>a-b),
    junctions:[...joins].sort((a,b)=>a-b)})
  }
  return out
 }
 function snap({world:w},kind,p,tolerance,{era=w.defaultEra,places=true,omit}={}){
  checkKind(kind);
  need(pair(p)&&Number.isFinite(tolerance)&&tolerance>=0&&w.eras.includes(era),'Invalid snapping request.');
  let best=null,score=Infinity;
  function offer(point,label,link){
   const d=distance(point,p),cost=d-(link.place?tolerance*.65:0);
   if(d<=tolerance&&cost<score-EPS){
    best={point:copy(point),label,distance:d,...link};score=cost
   }
  }
  if(places)for(const site of w.places){
   if(!active(site,era)||site.id===omit)continue;
   const name=site.dates?.[era]?.name||site.names?.[era]||site.name;
   const stop=kind==='river'&&w.rivers?.stops?.find(s=>s.id===site.id);
   if(stop){
    if(stop.reach!==omit)offer(stop.point,name,{key:stop.reach})
   }else offer(xy(site),name,{place:site.id})
  }
  for(const key of Object.keys(lines(w,kind))){
   if(key===omit||!dates(w,kind,key).includes(era))continue;
   const {name,points}=rowFor(w,kind,key);
   offer(position(p,points).point,name,{key})
  }
  return best
 }

 // Stage only route state and changed layers. In particular, never clone a
 // tile pyramid or a symbol library to move a single bend.
 function edit(pack,run){
  const world={...pack.world},art={...pack.art};
  if(world.roads)world.roads={...world.roads};
  if(world.roadRules)world.roadRules=structuredClone(world.roadRules);
  if(world.rivers)world.rivers=structuredClone(world.rivers);
  const staged={world,art},result=run(staged);
  tools.travel.create(world); // also validates handoffs and access in every era
  if(world.placementChecks?.length)tools.compile({maps:[staged]});
  Object.assign(pack.world,world);
  if(pack.art)Object.assign(pack.art,art);
  return result
 }
 function updateLayer(pack,layer,features){
  const container=pack.world.layers?.includes(layer)?pack.world:pack.art;
  const next={...layer,features};delete next.bounds;
  container.layers=container.layers.map(l=>l===layer?next:l)
 }
 function direction(f,ps){
  if(f.d||f.path||f.closed||f.points?.length!==ps.length)return 0;
  if(f.points.every((p,i)=>same(p,ps[i])))return 1;
  if(f.points.every((p,i)=>same(p,ps.at(-1-i))))return -1;
  return 0
 }
 function matches(pack,row){
  const groups=[];
  for(const layer of layers(pack)){
   const strokes=new Map();
   let named=layer.id===ink.layers[row.kind][0];
   for(const f of layer.features||[]){
    const sign=direction(f,row.points);if(!sign)continue;
    const owner=row.kind==='road'?f.roadKey:f.reach;
    if(owner&&owner!==row.key)continue;
    if(!owner&&row.kind==='road'&&f.name!==row.name&&has(pack.world.roads,f.name))continue;
    if(owner||f.name===row.name||String(f.kind||'').toLowerCase().includes(row.kind))named=true;
    strokes.set(f,sign)
   }
   if(strokes.size)groups.push({layer,strokes,named})
  }
  // An unrelated topical overlay can trace the same course. If there are
  // no named strokes, adopt only the first matching layer, like Draft.adopt.
  const typed=groups.filter(g=>g.named);
  return typed.length?typed:groups.slice(0,1)
 }
 function inkRoute(pack,row,points,moves=[],name){
  for(const {layer,strokes} of matches(pack,row)){
   const features=layer.features.map(f=>{
    if(strokes.has(f)){
     const next={...f};
     if(points){
      next.points=strokes.get(f)>0?points:points.slice().reverse();
      delete next.bounds
     }
     if(name&&f.name)next.name=name;
     if(name&&f.roadKey===row.key)next.roadKey=name;
     return next
    }
    // A non-navigable tributary may end on this reach. Only a coincident
    // endpoint in the channel layer follows it. Never bridge a surveyed gap.
    if(row.kind!=='river'||!moves.length||f.reach||f.closed||!f.points?.length||
      Object.values(pack.world.rivers.reaches).some(r=>direction(f,r.points)))return f;
    let next;
    for(const i of [0,f.points.length-1]){
     const move=moves.find(m=>same(m.from,f.points[i]));if(!move)continue;
     next??={...f,points:f.points.slice()};next.points[i]=copy(move.to);
     delete next.bounds
    }
    return next||f
   });
   updateLayer(pack,layer,features)
  }
 }
 function updateIndexes(w,key,original,nodes){
  const prior=dense(original),after=dense(nodes.map(n=>n.point));
  for(const s of w.roadRules?.sharedEnds||[]){
   const j=s.roads.indexOf(key);if(j<0)continue;
   const old=s.indexes[j],at=prior.at(old);
   const i=after.findIndex(k=>nodes[k].at===at);
   need(i>=0,'Keep the shared road end at '+s.site+'.');
   s.indexes[j]=old<0?i-after.length:i
  }
 }
 // Track original indices until all edits are known. A split can precede
 // another split or a sharedEnds index on the very same road.
 function plan(pack,kind,oldPin){
  const w=pack.world,rows=topology(w,kind,oldPin),work=new Map();
  function pending(row){
   if(!work.has(row))work.set(row,{nodes:row.points.map((point,at)=>({point,at})),moves:[]});
   return work.get(row)
  }
  function split(row,p){
   const q=position(p,row.points);
   if(nearest(row.points,q.point,EPS)<0){
    const {nodes}=pending(row);
    if(!nodes.some(n=>same(n.point,q.point)))nodes.push({point:q.point,at:q.at})
   }
   return q.point
  }
  function move(row,from,to,index,site){
   const {nodes,moves}=pending(row);
   if(moves.some(m=>same(m.from,from)))return;
   const refs=row.anchors.filter(a=>same(a.point,from));
   need(!refs.some(a=>a.fixed&&(!site||a.site!==site)),'Keep the registered stop or move its place instead.');
   moves.push({from,to});
   if(index>=0)nodes[index].point=to;
   else nodes.push({at:position(from,row.points).at,point:to});
   for(const a of refs)if(a.other){
    if(a.ref)a.ref[a.field]=copy(to);
    const other=rows.get(a.other);
    const next=same(from,a.peer)?to:scaled(to,from,a.peer,1);
    move(other,a.peer,validPoint(w,next),nearest(other.points,a.peer,EPS),site)
   }
  }
  function bend({key,point,index,action}){
   const row=rows.get(key),{points}=row;
   need(Number.isInteger(index)&&index>=0&&index<points.length,'Choose an existing vertex.');
   const {nodes}=pending(row);
   if(action==='insert'){
    need(index>0,'Choose an interior segment.');
    const q=validPoint(w,point),hit=position(q,points.slice(index-1,index+1));
    nodes.push({at:index-1+Math.min(.99999999,Math.max(.00000001,hit.t)),point:q})
   }else if(action==='remove'){
    need(index&&index<points.length-1,'Keep both endpoints.');
    need(!row.locks.has(index)&&!row.joins.has(index),'Keep the registered stop or junction.');
    nodes.splice(index,1)
   }else{
    need(action==='move','Unknown route action.');
    move(row,points[index],validPoint(w,point),index)
   }
  }
  function commit(){
   for(const [row,{nodes,moves}] of work){
    const {key,points}=row;
    // Keep an on-line landing or crossing on the ink, even if it originally
    // lay part way along the segment whose neighbour has just been dragged.
    const preserve=row.anchors.filter(a=>a.index<0).map(a=>a.point);
    if(kind==='river')for(const {layer,strokes} of matches(pack,row))for(const f of layer.features){
     if(!f.points?.length||f.closed||f.reach||strokes.has(f))continue;
     for(const p of [f.points[0],f.points.at(-1)])if(pair(p)&&onLine(p,points))preserve.push(p)
    }
    nodes.sort((a,b)=>a.at-b.at);
    const proposed=nodes.map(n=>n.point);
    for(const p of preserve){
     if(moves.some(m=>same(m.from,p))||nodes.some(n=>same(n.point,p))||onLine(p,proposed))continue;
     nodes.push({at:position(p,points).at,point:copy(p)})
    }
    nodes.sort((a,b)=>a.at-b.at);
    const next=nodes.map(n=>n.point);
    for(let i=1;i<next.length;i++){
     if(!same(next[i-1],next[i]))continue;
     const a=nodes[i-1].at,b=nodes[i].at;
     need(Number.isInteger(a)&&b===a+1&&same(points[a],points[b]),'Use distinct bends or remove a vertex.')
    }
    inkRoute(pack,row,next,moves);
    if(kind==='road'){
     updateIndexes(w,key,points,nodes);
     w.roads[key]=next
    }else w.rivers.reaches[key].points=next
   }
   return [...work.keys()].map(r=>r.key)
  }
  return {rows,move,split,bend,commit}
 }
 function movePlace(pack,id,from,to){
  return edit(pack,doc=>{
   const w=doc.world,site=getPlace(w,id);
   need(site&&pair(from)&&same(xy(site),validPoint(w,to)),'Update the place pin before its routes.');
   if(from[0]===to[0]&&from[1]===to[1])return [];
   const change=plan(doc,'road',{id,point:from});
   for(const row of change.rows.values())for(const a of row.anchors)
    if(a.site===id&&distance(a.point,from)<ROUND)change.move(row,a.point,copy(to),a.index,id);
   const roads=change.commit();
   for(const stop of w.rivers?.stops||[])if(stop.id===id)stop.offset=distance(stop.point,to)*(w.milesPerUnit??1);
   if(w.sea?.ports){
    const ports=w.sea.ports.map(port=>{
     if(port.id!==id)return port;
     const next={...port};
     if(port.x!=null&&port.y!=null&&distance(xy(port),from)<ROUND)[next.x,next.y]=to;
     // Sea offsets use chart units. Keep the offshore node, common
     // anchorage and all precomputed passages independent of the pin.
     if(pair(port.approachPoint))next.offset=distance(port.approachPoint,to);
     return next
    });
    w.sea={...w.sea,ports}
   }
   return roads
  })
 }

 function newInk(pack,row){
  const {world:w,art}=pack,{kind,key,name,points,available}=row;
  const [base,title,options]=ink.layers[kind],water=kind==='river';
  const id=water?base:'drawn-roads';
  let layer=w.layers?.find(l=>l.id===id);
  if(!layer){
   need(!art.layers?.some(l=>l.id===id)&&!w.groups?.some(g=>g.id===id),'Choose a different layer ID for '+id+'.');
   layer={id,name:water?title:'Drawn roads',style:structuredClone(options||{}),features:[]};
   const add=(items,value)=>{
    const i=items.findIndex(v=>(v.id||v)==='frame');
    const order=items.slice();order.splice(i<0?items.length:i,0,value);
    return order
   };
   w.layers=add(w.layers||[],layer);
   if(art.layerOrder)art.layerOrder=add(art.layerOrder,id)
  }
  need(!layer.available||available.every(date=>layer.available.includes(date)),'The drawing layer is unavailable on this date.');
  const used=new Set([...w.places,...w.labels||[],...w.notes||[],...layers(pack).flatMap(l=>l.features||[])].map(f=>f.id));
  const root='drawn-'+kind+'-'+slug(key);
  let fid=root;for(let i=2;used.has(fid)||has(w.redirects,fid);i++)fid=root+'-'+i;
  const style=structuredClone(ink.styles[kind]);
  if(layer.style?.stroke)delete style.stroke;
  else if(!art.theme?.[kind])style.stroke=ink.theme[kind];
  const feature={id:fid,name,kind,points,style,selectable:true,...(water?{reach:key}:{roadKey:key})};
  if(available.length!==w.eras.length)feature.available=available.slice();
  updateLayer(pack,layer,[...layer.features,feature])
 }
 function pinFor(w,id,available){
  const p=getPlace(w,id);
  need(p&&available.some(e=>active(p,e)),'Choose a place available to travellers on this route.');
  return p
 }
 function stopLimit({world:w},kind,key,id){
  checkKind(kind);
  const rules=kind==='road'?w.roadRules:w.rivers;
  const limit=rules?.approachLimits?.[key]?.[id]??rules?.maxApproach??14;
  need(Number.isFinite(limit)&&limit>=0,'Use a nonnegative approach limit in map units.');
  return limit
 }
 function addStop(doc,{kind,key,place}){
  const w=doc.world,points=route(w,kind,key);
  const pin=pinFor(w,place,dates(w,kind,key)),p=xy(pin),q=position(p,points);
  if(kind==='river'){
   const prior=w.rivers.stops?.find(s=>s.id===place);
   if(prior){
    need(prior.reach===key,'This place already has a landing on another reach.');
    return key
   }
   const limit=stopLimit(doc,kind,key,place);
   need(q.gap<=limit,'Choose a pin within '+limit+' map units of the river.')
  }else if(w.roadRules?.sites?.[key]?.includes(place))return key;
  const change=plan(doc,kind);
  if(q.gap<EPS)change.split(change.rows.get(key),p);
  change.commit();
  if(kind==='road'){
   const rules=w.roadRules??={};rules.sites??={};
   const sites=rules.sites[key]??=[];
   sites.push(place)
  }else{
   const stops=w.rivers.stops??=[];
   const stop={id:place,name:pin.name,reach:key,point:q.point,offset:q.gap*(w.milesPerUnit??1)};
   if(q.gap>=EPS){
    stop.confidence='Approximate · projected landing';
    stop.note='Landing projected onto the channel. Boat travel excludes the shore approach.'
   }
   stops.push(stop)
  }
  return key
 }
 function newKey(op){
  return op.key??(op.kind==='road'?op.name:slug(op.name))
 }
 function checkLinks(op){
  need(Array.isArray(op.points)&&op.points.length>=2&&op.points.length<=50000&&op.points.every(pair),
   'Draw a route with two or more points.');
  need(op.links==null||Array.isArray(op.links)&&op.links.length<=op.points.length*2,'Invalid route links.');
  for(const l of op.links||[])need(l&&Number.isInteger(l.index)&&l.index>=0&&l.index<op.points.length&&
   (safe(l.place)&&l.key==null||safe(l.key)&&l.place==null),'Invalid route link.')
 }
 function add(doc,op){
  const w=doc.world,{kind,name}=op,road=kind==='road',key=newKey(op),available=op.available??w.eras;
  checkLinks(op);
  need(safe(name)&&safe(key)&&!has(lines(w,kind),key),'Choose a unique route name.');
  need(!road||name===key,'Use the road name as its route key.');
  need(Array.isArray(available)&&available.length&&new Set(available).size===available.length&&
   available.every(e=>w.eras.includes(e)),'Choose dates on this map.');
  need(road||available.length===w.eras.length,'Navigable rivers apply to every date.');
  const points=op.points.map(p=>validPoint(w,p)),change=plan(doc,kind),sites=new Map(),junctions=[],bound=new Map();
  function connect(index,p){
   need(!bound.has(index)||same(bound.get(index),p),'Conflicting snaps at one vertex.');
   bound.set(index,p);points[index]=copy(p)
  }
  function join(index,target){
   const row=change.rows.get(target);
   need(row&&row.available.some(e=>available.includes(e)),'Choose a branch on a route with a matching date.');
   need(road||index===points.length-1,'A tributary must end on its downstream channel.');
   const q=position(points[index],row.points);
   need(q.gap<ROUND,'Snap the branch onto the chosen route.');
   const hit=change.split(row,q.point);connect(index,hit);
   if(!junctions.some(j=>j.target===target&&same(j.point,hit)))junctions.push({target,point:hit})
  }
  for(const {index,place,key:target} of op.links||[]){
   if(place!=null){
    const pin=pinFor(w,place,available),p=xy(pin);
    need(distance(p,points[index])<ROUND,'Snap the vertex onto the chosen place.');
    need(!sites.has(place)||sites.get(place)===index,'A route cannot visit the same place twice.');
    connect(index,p);
    if(road){
     // A route drawn to an existing named road node joins there. Merely
     // passing through an unlinked crossing never creates an interchange.
     for(const row of change.rows.values())if(row.available.some(e=>available.includes(e))&&
      row.anchors.some(a=>a.site===place&&same(a.point,p)))join(index,row.key)
    }else{
     const stop=w.rivers?.stops?.find(s=>s.id===place);
     if(stop){
      need(same(stop.point,p),'Use the existing landing, which is separate from this place.');
      join(index,stop.reach);continue
     }
    }
    sites.set(place,index)
   }
   if(target!=null)join(index,target)
  }
  need(road||junctions.length<=1,'Choose one downstream channel.');
  need(points.every((p,i)=>!i||!same(p,points[i-1])),'Use distinct successive points.');
  change.commit();
  if(road){
   w.roads??={};w.roads[key]=points;
   const rules=w.roadRules??={};rules.sites??={};rules.sites[key]=[...sites.keys()];
   if(available.length!==w.eras.length){rules.available??={};rules.available[key]=available.slice()}
   if(junctions.length){
    rules.connections??=[];
    for(const j of junctions)rules.connections.push({roads:[j.target,key],point:copy(j.point)})
   }
  }else{
   const rivers=w.rivers??={};rivers.reaches??={};rivers.stops??=[];
   const r=rivers.reaches[key]={name,points};
   if(junctions.length){r.parent=junctions[0].target;r.joinAt=copy(junctions[0].point)}
   for(const [id,index] of sites)rivers.stops.push({id,name:getPlace(w,id).name,reach:key,point:copy(points[index]),offset:0})
  }
  newInk(doc,{kind,key,name,points,available});return key
 }
 function rename(doc,{kind,key,name}){
  const w=doc.world;
  need(safe(name),'Choose a valid route name.');
  if(kind==='road')need(name===key||!has(w.roads,name),'Choose a unique road name.');
  inkRoute(doc,rowFor(w,kind,key),null,[],name);
  if(kind==='river'){w.rivers.reaches[key].name=name;return key}
  const renamed=s=>s===key?name:s;
  const rekey=o=>Object.fromEntries(Object.entries(o).map(([k,v])=>[renamed(k),v]));
  w.roads=rekey(w.roads);
  const rules=w.roadRules||{};
  for(const field of ['sites','available','notes','approachLimits'])if(rules[field])rules[field]=rekey(rules[field]);
  for(const entry of [...rules.connections||[],...rules.sharedEnds||[],...(rules.local?[rules.local]:[])])
   entry.roads=entry.roads.map(renamed);
  if(rules.junctions)rules.junctions=rules.junctions.map(pair=>pair.map(renamed));
  for(const j of rules.namesBeforeJunction||[]){
   j.road=renamed(j.road);j.crossing=renamed(j.crossing);j.name=renamed(j.name)
  }
  return name
 }
 function apply(pack,op){
  need(op&&typeof op==='object','Choose a network edit.');
  const {kind,key,action}=op;checkKind(kind);
  return edit(pack,doc=>{
   if(action==='add')return add(doc,op);
   route(doc.world,kind,key);
   if(action==='stop')return addStop(doc,op);
   if(action==='rename')return rename(doc,op);
   const change=plan(doc,kind);
   change.bend(op);change.commit();
   return key
  })
 }

 // Relate two independent surveys by distance along a route. Common named
 // stops and junctions partition the run so an extra bend upstream does
 // not displace a downstream edit. Distances below are chart units.
 function path(row){
  const {points}=row,s=[0],tags=new Map();
  for(let i=1;i<points.length;i++)s.push(s[i-1]+distance(points[i-1],points[i]));
  function along(i,t){return s[i-1]+t*(s[i]-s[i-1])}
  function locate(p){
   const {i,t}=position(p,points);return along(i,t)
  }
  for(const a of [...row.anchors,...row.approaches])if(a.token){
   const at=a.index<0?locate(a.point):s[a.index];
   if(!tags.has(a.token)||tags.get(a.token)===at)tags.set(a.token,at);
   else tags.set(a.token,null) // a road pair can meet more than once
  }
  function at(u){
   let i=1;while(i<s.length-1&&s[i]<u)i++;
   const t=Math.max(0,Math.min(1,(u-s[i-1])/(s[i]-s[i-1]||1)));
   return {point:fractions(points[i-1],points[i],t),i,t}
  }
  return {s,tags,along,locate,at,length:s.at(-1)}
 }
 function mapping(a,b){
  const A=path(a),B=path(b),marks=[];
  for(const [tag,x] of A.tags){
   const y=B.tags.get(tag);if(x!=null&&y!=null)marks.push([x,y])
  }
  marks.sort((l,r)=>l[0]-r[0]);
  const reversed=marks.length>1?marks.at(-1)[1]<marks[0][1]:
   marks.length===1&&((marks[0][0]<EPS&&B.length-marks[0][1]<EPS)||(A.length-marks[0][0]<EPS&&marks[0][1]<EPS));
  const controls=[[0,reversed?B.length:0]];
  for(const [x,y] of marks){
   if(x<EPS||A.length-x<EPS||y<EPS||B.length-y<EPS)continue;
   const [u,v]=controls.at(-1);
   if(x-u<EPS||Math.abs(y-v)<EPS)continue;
   if((y<v)!==reversed)return null;
   controls.push([x,y])
  }
  controls.push([A.length,reversed?0:B.length]);
  function toTarget(x){
   let j=1;while(j<controls.length-1&&controls[j][0]<x)j++;
   const [lo,u]=controls[j-1],[hi,v]=controls[j];
   return B.at(u+(x-lo)*(v-u)/(hi-lo))
  }
  return {A,B,toTarget,reversed}
 }
 function transferAdd(dst,op,sourceRows,targetRows,scale){
  checkLinks(op);
  const {kind,links=[],points}=op,anchors=new Map();
  if(has(lines(dst,kind),newKey(op)))return null;
  const available=op.available?.filter(e=>dst.eras.includes(e));
  if(available&&!available.length)return null;
  for(const {index,place,key} of links){
   let p;
   if(place){
    const pin=getPlace(dst,place);
    if(!pin||!(available||dst.eras).some(e=>active(pin,e)))return null;
    p=xy(pin)
   }
   if(key){
    const a=sourceRows.get(key),b=targetRows.get(key);
    if(!a||!b)return null;
    const m=mapping(a,b);if(!m)return null;
    const q=m.toTarget(m.A.locate(points[index])).point;
    if(p&&!same(p,q))return null;
    p=q
   }
   if(anchors.has(index)&&!same(anchors.get(index),p))return null;
   anchors.set(index,p)
  }
  if(!anchors.size)return null;
  const order=[...anchors.keys()].sort((a,b)=>a-b),s=[0];
  for(let i=1;i<points.length;i++)s.push(s[i-1]+distance(points[i-1],points[i]));
  let j=0;
  const next=points.map((p,i)=>{
   while(j<order.length&&order[j]<i)j++;
   if(anchors.has(i))return copy(anchors.get(i));
   const a=order[j-1]??order[0],b=order[j]??order.at(-1);
   const from=j=>scaled(p,points[j],anchors.get(j),scale);
   if(a===b)return from(a);
   return fractions(from(a),from(b),(s[i]-s[a])/(s[b]-s[a]||1))
  });
  if(!next.every(p=>onMap(dst,p)))return null;
  return {...structuredClone(op),points:next,...(available?{available}:{})}
 }
 function transfer({world:src},{world:dst},op){
  const {kind,key,action,index}=op;checkKind(kind);
  const sourceRows=topology(src,kind),targetRows=topology(dst,kind);
  const scale=src.milesPerUnit/dst.milesPerUnit;
  if(['add','insert','move'].includes(action)&&!(Number.isFinite(scale)&&scale>0))return null;
  if(action==='add')return transferAdd(dst,op,sourceRows,targetRows,scale);
  const a=sourceRows.get(key),b=targetRows.get(key);
  if(!a||!b)return null;
  if(action==='rename')return kind==='road'&&op.name!==key&&targetRows.has(op.name)?null:structuredClone(op);
  if(action==='stop'){
   const site=getPlace(dst,op.place);
   if(!site||!b.available.some(e=>active(site,e)))return null;
   const prior=kind==='river'&&dst.rivers.stops?.find(s=>s.id===site.id);
   if(prior)return prior.reach===key?structuredClone(op):null;
   const limit=stopLimit({world:dst},kind,key,site.id);
   return position(xy(site),b.points).gap<=limit?structuredClone(op):null
  }
  if((action==='move'||action==='insert')&&!onMap(src,op.point))return null;
  const m=mapping(a,b);
  if(!m||!Number.isInteger(index)||index<0||index>=a.points.length)return null;
  const target={kind,key,action};
  if(action==='insert'){
   if(!index||!pair(op.point))return null;
   const q=position(op.point,a.points.slice(index-1,index+1));
   const hit=m.toTarget(m.A.along(index,q.t));
   target.index=hit.i;
   target.point=scaled(op.point,q.point,hit.point,scale);
   if(same(target.point,b.points[hit.i-1])||same(target.point,b.points[hit.i]))return null
  }else{
   if(!['move','remove'].includes(action)||a.locks.has(index))return null;
   const {i,t,point}=m.toTarget(m.A.s[index]);
   const j=t<=.5?i-1:i;
   const endpoint=(r,n)=>n===0||n===r.points.length-1;
   const equivalent=endpoint(a,index)===endpoint(b,j)&&
    (a.points.length===b.points.length&&j===(m.reversed?b.points.length-1-index:index)||Math.min(t,1-t)<.25);
   const linked=a.joins.has(index);
   if(linked){
    const peers=(row,n)=>row.anchors.filter(q=>q.other&&q.index===n).map(q=>q.other);
    const others=peers(b,j);
    if(!equivalent||!peers(a,index).every(k=>others.includes(k))||!b.joins.has(j))return null
   }
   if(equivalent&&!b.locks.has(j)&&linked===b.joins.has(j)){
    target.index=j;
    if(action==='move')target.point=scaled(op.point,a.points[index],b.points[j],scale);
    else if(!j||j===b.points.length-1||linked)return null
   }else{
    // Do not delete the nearest survey vertex or dislodge a different
    // junction merely because the overview used fewer samples.
    if(action!=='move'||linked||Math.min(t,1-t)<EPS||equivalent&&b.locks.has(j))return null;
    target.action='insert';target.index=i;target.point=scaled(op.point,a.points[index],point,scale)
   }
  }
  return target.point&&!onMap(dst,target.point)?null:target
 }
 return Object.freeze({list,snap,stopLimit,apply,movePlace,transfer})
})();
if(typeof module!=='undefined'&&module.exports)module.exports=AtlasNetwork;
