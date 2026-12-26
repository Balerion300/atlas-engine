'use strict';
// Preserve an adapter's original land and water plates. New relief lives
// between new land and new lakes, independently of the order of drawing.
const AtlasGround=(()=>{
 const Draft=typeof module!=='undefined'&&module.exports?require('./model.js'):AtlasDraft;
 const names={land:'New land',area:'New overlays',wood:'Painted relief',free:'Unclipped relief',lake:'New lakes'};
 const order=Object.keys(names);
 const areaOf=pts=>pts.reduce((a,[x,y],i)=>{const [u,v]=pts[(i+1)%pts.length];return a+x*v-y*u},0);
 const polygon=p=>p?.length>=3&&p.every(q=>Array.isArray(q)&&q.length>=2&&q.slice(0,2).every(Number.isFinite));
 function inside([x,y],ring){
  let inRing=false;
  for(let i=0,j=ring.length-1;i<ring.length;j=i++){
   const [u,v]=ring[i],[a,b]=ring[j];
   if((v>y)!==(b>y)&&x<(a-u)*(y-v)/(b-v)+u)inRing=!inRing
  }
  return inRing
 }
 const layer=(map,id)=>map.layers.find(l=>l.id===id);
 function rings(m,t,era){
  const dated=f=>!era||!f?.available||f.available.includes(era);
  const shapes=id=>{
   const l=layer(m,id);
   if(!l||!dated(l))return [];
   return l.features.filter(q=>q.closed&&q.points&&dated(q)&&(!era||!q.transform)).map(q=>q.points)
  };
  const land=[...(t?.land||[]),...shapes(t?.landLayer),...shapes(m.editor.ground?.land)];
  const lakes=[...(t?.lakes||[]),...shapes(m.editor.ground?.lake)];
  return {land,lakes}
 }
 function contains(m,t,point){
  const {land,lakes}=rings(m,t);
  return !land.length||land.some(p=>inside(point,p))&&!lakes.some(p=>inside(point,p))
 }
 function touches(m,t,points,radius){
  const {land,lakes}=rings(m,t);
  const bounds=Draft.boundsOf(points);
  function nearby(ring){
   const [x,y,w,h]=Draft.boundsOf(ring),[u,v,a,b]=bounds;
   return x<=u+a&&x+w>=u&&y<=v+b&&y+h>=v
  }
  const islands=land.filter(nearby),water=lakes.filter(nearby);
  if(!islands.length)return false;
  const dry=p=>islands.some(r=>inside(p,r))&&!water.some(r=>inside(p,r));
  if(points.some(dry))return true;
  for(let i=1;i<points.length;i++){
   const a=points[i-1],b=points[i],n=Math.min(300,Math.ceil(Draft.ink.distance(a,b)/Math.max(.001,radius*.5)));
   for(let j=1;j<n;j++)if(dry([a[0]+(b[0]-a[0])*j/n,a[1]+(b[1]-a[1])*j/n]))return true
  }
  return false
 }
 function trace(ring,positive){
  if(!polygon(ring))throw Error('Land masks need polygon rings.');
  const pts=(areaOf(ring)>0)===positive?ring:ring.slice().reverse();
  return 'M'+pts.map(q=>q[0]+','+q[1]).join('L')+'Z'
 }
 function mask(m,t){
  if(!t?.land&&!t?.landLayer)return null;
  const {land,lakes}=rings(m,t);
  if(!land.length)return null;
  // All islands share a winding direction. Overlapping positive rings
  // therefore stay painted. Inland water winds in the opposite direction.
  return land.map(p=>trace(p,true)).join('')+lakes.map(p=>trace(p,false)).join('')
 }
 function refresh(m,t){
  const l=layer(m,m.editor.ground?.wood);
  if(!l)return;
  const clip=mask(m,t);
  if(clip){l.clipPath=clip;l.clipRule='nonzero'}
  else{delete l.clipPath;delete l.clipRule}
 }
 function prepare(m,t,op){
  if(!t?.insertBefore)return;
  const role=m.role(op.tool),id=role==='wood'&&op.clip===false?'free':role;
  const group=m.editor.ground??={};
  if(!group[id]){
   const used=new Set([...m.layers,...m.world.groups||[]].map(l=>l.id));
   let key='drawn-'+id,index=1;
   while(used.has(key))key='drawn-'+id+'-'+(++index);
   const item={id:key,name:names[id],features:[],adjustable:true};
   const ids=m.layers.map(l=>l.id).filter(k=>!Object.values(group).includes(k));
   const insert=ids.indexOf(t.insertBefore);
   if(insert<0)throw Error('Missing layer for the terrain stack.');
   m.world.layers.push(item);m.editor.roles[key]=role;
   group[id]=key;
   ids.splice(insert,0,...order.map(k=>group[k]).filter(Boolean));
   m.art.layerOrder=ids
  }
  const key=group[id],item=layer(m,key);
  if(item.visible===false||item.opacity===0)throw Error('Show '+item.name+' in Layers before painting.');
  m.editor.targets[role]=key;
  if(id==='wood'){
   if(!item.clipPath)refresh(m,t);
   if(item.clipPath&&!touches(m,t,op.points,op.radius??m.brush.radius))
    throw Error('This stroke is in water. Choose land or switch off the shoreline mask.')
  }
 }
 function checks(m,t,id){
  const p=m.world.places.find(p=>p.id===id);if(!p||!t)return [];
  const notes=[];
  if(!contains(m,t,[p.x,p.y]))notes.push('This pin falls outside the mapped dry land. Check the coast or island.');
  for(const entry of t.distances||[]){
   const {from,to,miles,tolerance=0}=entry;
   if(from!==id&&to!==id)continue;
   const q=m.world.places.find(q=>q.id===(id===from?to:from));
   if(!q||!(m.world.milesPerUnit>0))continue;
   const d=Math.hypot(p.x-q.x,p.y-q.y)*m.world.milesPerUnit;
   if(Math.abs(d-miles)>tolerance+1e-6)notes.push(q.name+' is '+Draft.ink.round(d)+' miles away. Survey target '+miles+' ± '+tolerance+' miles.')
  }
  for(const rule of t.north||[]){
   if(rule.id!==id)continue;
   const coords=t.land?.[rule.index]||layer(m,t.landLayer)?.features.find(q=>q.id===rule.feature)?.points;
   if(!coords?.length)continue;
   let edge=-Infinity;
   for(const [j,[x,y]] of coords.entries()){
    const [u,v]=coords[(j+1)%coords.length];
    if((x>p.x)===(u>p.x))continue;
    const hit=y+(v-y)*(p.x-x)/(u-x);if(hit<p.y)edge=Math.max(edge,hit)
   }
   const d=(p.y-edge)*m.world.milesPerUnit;
   if(!Number.isFinite(d)||Math.abs(d-rule.miles)>rule.tolerance)
    notes.push((Number.isFinite(d)?'The coast is '+Draft.ink.round(d)+' miles due north. ':'No shore due north. ')+'Survey target '+rule.miles+' miles.')
  }
  return notes
 }
 function validate(points){
  if(!polygon(points)||Math.abs(areaOf(points))<1e-8)throw Error('Choose at least three corners enclosing an area.');
  const side=([a,b],[c,d],[x,y])=>Math.sign((c-a)*(y-b)-(d-b)*(x-a));
  const n=points.length;
  const segments=points.map((a,i)=>{
   const b=points[(i+1)%n];
   if(a[0]===b[0]&&a[1]===b[1])throw Error('Choose distinct corners. The last corner closes automatically.');
   return {i,a,b,min:Math.min(a[0],b[0]),max:Math.max(a[0],b[0]),top:Math.min(a[1],b[1]),bottom:Math.max(a[1],b[1])}
  }).sort((a,b)=>a.min-b.min);
  for(let i=0;i<n;i++){
   const p=segments[i];
   for(let j=i+1;j<n&&segments[j].min<=p.max;j++){
    const q=segments[j],d=Math.abs(p.i-q.i);
    if(d===1||d===n-1||q.top>p.bottom||p.top>q.bottom)continue;
    if(side(p.a,p.b,q.a)*side(p.a,p.b,q.b)<=0&&side(q.a,q.b,p.a)*side(q.a,q.b,p.b)<=0)
     throw Error('This outline crosses itself. Move a corner or undo the last point.')
   }
  }
 }
 return {checks,inside,rings,contains,mask,prepare,refresh,validate}
})();
if(typeof module!=='undefined'&&module.exports)module.exports=AtlasGround;
