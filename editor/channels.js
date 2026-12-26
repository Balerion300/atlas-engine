'use strict';
// A registered physical river layer can include both navigable reaches and
// uncharted tributaries. This editor owns only the latter's painted points.
const AtlasChannels=(()=>{
 const Draft=typeof module!=='undefined'&&module.exports?require('./model.js'):AtlasDraft;
 const need=(ok,text)=>{if(!ok)throw Error(text)};
 const valid=p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite);
 const equal=(a,b)=>a[0]===b[0]&&a[1]===b[1];
 const sameLine=(a,b)=>a.length===b.length&&(
  b.every((p,i)=>equal(a[i],p))||b.every((p,i)=>equal(a.at(-1-i),p)));
 const open=f=>!f.closed&&!f.holes?.length&&!f.d&&!f.path&&!f.roadKey&&
  (!f.style?.fill||['none','transparent'].includes(f.style.fill))&&
  Array.isArray(f.points)&&f.points.length>=2&&f.points.every(valid)&&!equal(f.points[0],f.points.at(-1));
 const endpoint=(points,i)=>i===0||i===points.length-1;
 const order=(a,b)=>a.point[0]-b.point[0];
 function lowerBound(entries,x){
  let lo=0,hi=entries.length;
  while(lo<hi){
   const i=(lo+hi)>>1;
   if(entries[i].point[0]<x)lo=i+1;else hi=i
  }
  return lo
 }
 // No proximity snap. Account only for floating point cancellation when
 // testing the collinearity of already surveyed coordinates.
 function interior(a,b,p){
  const u=b[0]-a[0],v=b[1]-a[1],x=p[0]-a[0],y=p[1]-a[1];
  const t=Math.abs(u)>Math.abs(v)?x/u:y/v;
  if(!(t>0&&t<1))return null;
  for(let i=0;i<2;i++){
   const error=Math.abs(a[i]+t*(b[i]-a[i])-p[i]);
   if(error>Number.EPSILON*4*Math.max(Math.abs(a[i]),Math.abs(b[i])))return null
  }
  return t
 }
 // Extra collinear survey samples or a reversed tracing still depict the
 // same waterway. Simplify only the comparison, never the displayed line.
 function corners(points){
  const result=[];
  for(const p of points){
   if(result.length&&equal(result.at(-1),p))continue;
   while(result.length>1&&interior(result.at(-2),p,result.at(-1))!==null)result.pop();
   result.push(p)
  }
  return result
 }
 function register(pack,layers){
  const {world:w,art}=pack;
  need(!layers||Array.isArray(layers)&&layers.every(id=>typeof id==='string'),'Choose registered river layers.');
  const enabled=new Set(layers||[]),rows=new Map(),vertices=new Map();
  if(!enabled.size)return rows;
  const protectedLines=Object.values(w.rivers?.reaches||{}).map(r=>r.points);
  const selected=[...w.layers||[],...art?.layers||[]].filter(l=>enabled.has(l.id));
  for(const layer of selected)for(const f of layer.features||[])
   if(open(f)&&f.reach!=null)protectedLines.push(f.points);
  const courses=protectedLines.map(corners);
  function vertex(point){
   const key=point[0]+','+point[1];
   if(!vertices.has(key))vertices.set(key,{point,handles:[],segments:[],tip:false,fixed:false});
   return vertices.get(key)
  }
  for(const layer of selected){
   let ordinal=0;
   for(const f of layer.features||[]){
    if(!open(f)||f.reach!=null)continue;
    // Reserve the source slot before testing for a matching course. Adding
    // a navigable overlay cannot renumber anonymous strokes further down.
    const key=layer.id+(f.id?'/id/'+f.id:'/index/'+ordinal++);
    const points=f.points,course=courses.length&&corners(points);
    if(courses.some(line=>sameLine(line,course)))continue;
    const name=f.name||f.id||(layer.name||layer.id)+' · channel '+ordinal;
    need(!rows.has(key),'Duplicate channel ID in '+layer.id+'.');
    const fixed=layer.locked||f.locked||pack.editor?.locked?.includes(layer.id);
    const row={key,name,layer,f,points,fixed,inside:[]};
    row.vertices=points.map((p,index)=>{
     const v=vertex(p);
     v.handles.push({row,index});
     if(endpoint(points,index))v.tip=true;
     if(fixed)v.fixed=true;
     return v
    });
    rows.set(key,row)
   }
  }
  function protect(v){v.fixed=true;v.protected=true}
  for(const line of protectedLines)for(const p of line)protect(vertex(p));
  for(const s of w.rivers?.stops||[])if(valid(s.point))protect(vertex(s.point));
  for(const c of w.placementChecks||[])if(c.feature&&c.distance===0){
   const pin=w.places.find(p=>p.id===c.from);
   if(pin)protect(vertex([pin.x,pin.y]))
  }
  // Also catch a tributary ending inside another segment. A crossing with
  // no shared endpoint or vertex never creates a connection.
  const sorted=[...vertices.values()].sort(order);
  function scan(points,row){
   for(let i=1;i<points.length;i++){
    const a=points[i-1],b=points[i],right=Math.max(a[0],b[0]);
    const low=Math.min(a[1],b[1]),high=Math.max(a[1],b[1]);
    for(let j=lowerBound(sorted,Math.min(a[0],b[0]));j<sorted.length;j++){
     const v=sorted[j],p=v.point;
     if(p[0]>right)break;
     if(p[1]<low||p[1]>high||row&&!v.tip&&!v.fixed)continue;
     const t=interior(a,b,p);if(t===null)continue;
     if(!row||row.fixed){protect(v);continue}
     if(!v.fixed&&!v.handles.some(h=>h.row!==row))continue;
     row.inside.push({vertex:v,at:i-1+t});
     v.segments.push(row)
    }
   }
  }
  for(const line of protectedLines)scan(line);
  for(const row of rows.values())scan(row.points,row);
  return rows
 }
 const joint=v=>v.protected||v.handles.length>1||v.segments.length>0;
 function list(pack,layers){
  return [...register(pack,layers).values()].map(({key,name,points,vertices,layer,f})=>{
   const locked=[],junctions=[];
   vertices.forEach((v,i)=>{
    if(v.fixed)locked.push(i);
    if(joint(v))junctions.push(i)
   });
   const available=pack.world.eras.filter(date=>(!layer.available||layer.available.includes(date))&&
    (!f.available||f.available.includes(date)));
   return {kind:'channel',key,name,points:points.map(p=>p.slice()),locked,junctions,available}
  })
 }
 function apply(pack,op,layers){
  need(op?.kind==='channel'&&['move','insert','remove'].includes(op.action),'Choose a river line edit.');
  const row=register(pack,layers).get(op.key);
  need(row,'No editable channel with this key in the registered layers.');
  const {action,index,point}=op,vertex=row.vertices[index];
  need(Number.isInteger(index)&&index>=0&&index<row.points.length,'Choose an existing vertex.');
  if(action!=='remove'){
   const [x,y,w,h]=pack.world.bounds;
   need(valid(point)&&point[0]>=x&&point[0]<=x+w&&point[1]>=y&&point[1]<=y+h,'Choose a point inside the map.')
  }
  const touched=new Map();
  function edit(r){
   need(!r.fixed,'Unlock the channel layer first.');
   if(!touched.has(r))touched.set(r,r.points.map((p,at)=>({point:p,at})));
   return touched.get(r)
  }
  if(action==='insert'){
   need(index>0,'Choose an interior segment.');
   const {t}=Draft.lineHit(point,row.points.slice(index-1,index+1));
   edit(row).push({point:point.slice(),at:index-1+Math.max(1e-8,Math.min(1-1e-8,t))})
  }else if(action==='remove'){
   need(!endpoint(row.points,index)&&!joint(vertex)&&!vertex.fixed,'Keep endpoints and registered junctions.');
   edit(row).splice(index,1)
  }else{
   need(!vertex.fixed,'Keep this point on the surveyed waterway.');
   for(const h of vertex.handles)edit(h.row)[h.index].point=point.slice();
   for(const parent of vertex.segments)edit(parent)
  }
  const replacements=new Map();
  for(const [r,nodes] of touched){
   // If a bend would detach an existing tip, give the receiving line a
   // vertex at that tip. Protected landings and active reaches stay fixed.
   nodes.sort((a,b)=>a.at-b.at);
   for(const {vertex:v,at} of r.inside){
    const p=action==='move'&&vertex===v?point:v.point;
    if(nodes.some((n,i)=>equal(p,n.point)||i&&interior(nodes[i-1].point,n.point,p)!==null))continue;
    nodes.push({at,point:p.slice()});
    nodes.sort((a,b)=>a.at-b.at)
   }
   const points=nodes.map(n=>n.point);
   need(points.every((p,i)=>!i||!equal(p,points[i-1])),'Use distinct successive points.');
   need(!equal(points[0],points.at(-1)),'Keep both ends of a channel distinct.');
   const next={...r.f,points};delete next.bounds;
   if(!replacements.has(r.layer))replacements.set(r.layer,new Map());
   replacements.get(r.layer).set(r.f,next)
  }
  const changes=[];
  for(const container of [pack.world,pack.art]){
   if(!container?.layers)continue;
   const layers=container.layers.map(layer=>{
    const edits=replacements.get(layer);if(!edits)return layer;
    const next={...layer,features:layer.features.map(f=>edits.get(f)||f)};
    delete next.bounds;return next
   });
   if(layers.some((l,i)=>l!==container.layers[i]))changes.push({container,layers})
  }
  if(pack.world.placementChecks?.length){
   const staged={world:{...pack.world},art:{...pack.art}};
   for(const c of changes)(c.container===pack.world?staged.world:staged.art).layers=c.layers;
   Draft.tools.compile({maps:[staged]})
  }
  for(const c of changes)c.container.layers=c.layers;
  return row.key
 }
 return Object.freeze({list,apply})
})();
if(typeof module!=='undefined'&&module.exports)module.exports=AtlasChannels;
