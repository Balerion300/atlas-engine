// The only routable geometry is the ink in the SVG Roads layer. A position on
// a line is described by the road name and distance from its first vertex.
function makeRoadNetwork(roads,config,places){
 const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
 const cross=(a,b)=>a.x*b.y-a.y*b.x;
 const vector=(a,b)=>({x:b.x-a.x,y:b.y-a.y});
 const same=(a,b)=>a.x===b.x&&a.y===b.y;
 const lines=new Map(),sites=new Map(),joins=[],renames=[];
 for(const [road,coords] of Object.entries(roads)){
  const line=[];
  for(const [x,y] of coords){
   const last=line.at(-1),p={road,x,y,s:0};
   if(last){const d=distance(last,p);if(!d)continue;p.s=last.s+d}
   line.push(p)
  }
  if(line.length<2)throw new Error('Empty road '+road);
  lines.set(road,line)
 }
 function along(a,b,t){
  return {road:a.road,s:a.s+t*(b.s-a.s),x:a.x+t*(b.x-a.x),y:a.y+t*(b.y-a.y)}
 }
 function project(p,road){
  const line=lines.get(road);
  let nearest=null;
  for(let i=1;i<line.length;i++){
   const a=line[i-1],b=line[i],d=vector(a,b);
   const t=Math.max(0,Math.min(1,((p.x-a.x)*d.x+(p.y-a.y)*d.y)/(d.x*d.x+d.y*d.y)));
   const q=along(a,b,t);q.offset=distance(p,q);
   if(!nearest||q.offset<nearest.offset)nearest=q
  }
  return nearest
 }
 for(const [road,names] of Object.entries(config.sites)){
  for(const name of names){
   const pin=places.find(q=>q.name===name&&!q.outline);
   if(!pin)throw new Error('Missing road reference '+name);
   const projection=project(pin,road);
   const limit=config.approachLimits?.[road]?.[name]??config.maxApproach??14;
   if(!Number.isFinite(limit)||limit<0||projection.offset>limit)throw new Error('Review road reference '+name+' on '+road);
   if(!sites.has(name))sites.set(name,{name,pin:{x:pin.x,y:pin.y},access:[]});
   sites.get(name).access.push(projection)
  }
 }
 // Only reviewed road pairs may interchange, at their actual segment intersection.
 for(const [first,second] of config.junctions){
  const l=lines.get(first),r=lines.get(second),hits=[];
  for(let i=1;i<l.length;i++)for(let j=1;j<r.length;j++){
   const a=l[i-1],b=l[i],c=r[j-1],d=r[j];
   const u=vector(a,b),v=vector(c,d),w=vector(a,c),den=cross(u,v);
   if(Math.abs(den)<1e-10)continue;
   // Cross products can round a real shared endpoint beyond 1. Use the
   // surveyed ends when identical, without accepting a nearby gap.
   const t=same(a,c)||same(a,d)?0:same(b,c)||same(b,d)?1:cross(w,v)/den;
   const f=same(c,a)||same(c,b)?0:same(d,a)||same(d,b)?1:cross(w,u)/den;
   if(t<0||t>1||f<0||f>1)continue;
   const left=along(a,b,t),right=along(c,d,f);
   if(!hits.some(pair=>distance(pair[0],left)<1e-7))hits.push([left,right])
  }
  if(hits.length!==1)throw new Error('Review crossing '+first+' / '+second);
  joins.push({pair:hits[0]});
 }
 // An explicitly inked node selects one crossing even when two roads
 // meet repeatedly or form a straight continuation at a shared endpoint.
 for(const {roads:pair,point} of config.connections||[]){
  if(!Array.isArray(pair)||pair.length!==2||pair[0]===pair[1]||!pair.every(k=>lines.has(k))||
     !Array.isArray(point)||point.length!==2||!point.every(Number.isFinite))
   throw Error('Invalid road connection');
  const projections=pair.map(k=>project({x:point[0],y:point[1]},k));
  if(projections.some(p=>p.offset>1e-6))throw Error('Detached road connection '+pair.join(' / '));
  joins.push({pair:projections})
 }
 for(const rule of config.namesBeforeJunction){
  const pair=joins.find(j=>j.pair.some(p=>p.road===rule.road)&&j.pair.some(p=>p.road===rule.crossing)).pair;
  renames.push({...rule,s:pair.find(p=>p.road===rule.road).s})
 }
 for(const {roads,indexes,site,maxGap} of config.sharedEnds){
  const pair=roads.map((k,i)=>lines.get(k).at(indexes[i]));
  if(distance(...pair)>maxGap||pair.some(p=>distance(p,sites.get(site).pin)>5))throw new Error('Review shared ends at '+site);
  // A transfer across the same printed town symbol has no mapped mileage.
  joins.push({pair,gap:distance(...pair)>1e-7?site:undefined})
 }
 // Two independently located road ends in one documented local junction.
 // The transfer is topological only. It never produces a line or measured miles.
 const local=config.local;
 if(local){
  const pair=local.stops.map((name,i)=>sites.get(name).access.find(p=>p.road===local.roads[i]));
  if(pair.some(p=>!p)||distance(...pair)>30)throw new Error('Review '+local.name);
  joins.push({pair,gap:local.name})
 }
 function neighbours(a,b){
  return local&&a!==b&&local.stops.includes(a)&&local.stops.includes(b)?local:null
 }
 function at(p,tolerance){
  let best=null;
  for(const road of lines.keys()){
   const q=project(p,road);
   if(q.offset<=tolerance&&(!best||q.offset<best.offset))best=q
  }
  return best?{name:roadName(best.road,best.s),access:[best]}:null
 }
 function roadName(road,s){return renames.find(r=>r.road===road&&s<r.s)?.name||road}
 function section(a,b){
  const lo=Math.min(a.s,b.s),hi=Math.max(a.s,b.s);
  const mid=lines.get(a.road).filter(p=>p.s>lo&&p.s<hi);
  if(a.s>b.s)mid.reverse();
  return {road:roadName(a.road,(a.s+b.s)/2),points:[a,...mid,b],units:hi-lo}
 }
 // Shortest path on a small graph of real junctions and the two selected stops.
 // Every edge retains its original bends when expanded into the route overlay.
 function route(start,end){
  if(!start||!end)return null;
  const nodes=[],group=new Map();
  function insert(p){
   const node={p,edges:[],cost:Infinity};nodes.push(node);
   if(!group.has(p.road))group.set(p.road,[]);
   group.get(p.road).push(node);return node
  }
  function link(a,b,weight,transfer=false){
   a.edges.push({to:b,weight,transfer});b.edges.push({to:a,weight,transfer})
  }
  for(const {pair,gap} of joins)link(insert(pair[0]),insert(pair[1]),0,gap||true);
  for(const p of start.access)insert(p).cost=0;
  const targets=end.access.map(insert);
  for(const list of group.values()){
   list.sort((a,b)=>a.p.s-b.p.s);
   for(let i=1;i<list.length;i++)link(list[i-1],list[i],list[i].p.s-list[i-1].p.s)
  }
  const pending=new Set(nodes);
  while(pending.size){
   let a=null;
   for(const node of pending)if(!a||node.cost<a.cost)a=node;
   if(!Number.isFinite(a.cost))return null;
   if(targets.includes(a)){
    const units=a.cost,legs=[],gaps=[],last=a.p;
    while(a.prev){
     const b=a.prev;
     if(typeof a.transfer==='string')gaps.unshift(a.transfer);
     if(!a.transfer&&a.p.s!==b.p.s)legs.unshift(section(b.p,a.p));
     a=b
    }
    return {units,legs,gaps,first:a.p,last,local:local&&gaps.includes(local.name)?local:null}
   }
   pending.delete(a);
   for(const {to,weight,transfer} of a.edges){
    if(a.cost+weight<to.cost){to.prev=a;to.transfer=transfer;to.cost=a.cost+weight}
   }
  }
  return null
 }
 return {sites,at,route,neighbours}
}
if(typeof module!=='undefined'&&module.exports)module.exports=makeRoadNetwork;
