'use strict';
// A placement advisory reads geography only. Coastlines and waterways never
// pull the estimated coordinates toward an apparently "better" position.
const AtlasBanks=(()=>{
 const node=typeof module!=='undefined'&&module.exports;
 const Ground=node?require('./ground.js'):AtlasGround;
 const Draft=node?require('./model.js'):AtlasDraft;
 const {lineHit,ink}=Draft;
 const dated=(v,e)=>!v.available||v.available.includes(e);
 const turn=([a,b],[x,y],[u,v])=>(x-a)*(v-b)-(y-b)*(u-a);
 const crosses=(p,q,a,b)=>turn(p,q,a)*turn(p,q,b)<0&&turn(a,b,p)*turn(a,b,q)<0;
 const inside=Ground.inside;
 // Support straight, closed SVG rings as well as native polygons. Do not
 // make assumptions about curves, relative commands or transformed water.
 function lake(f){
  if(f.points&&f.closed)return [f.points];
  if(!f.d||!/^\s*M[MLZ0-9eE+,\s.-]+Z\s*$/.test(f.d))return false;
  const rings=f.d.trim().split('M').slice(1);
  if(rings.length>1&&f.style?.fillRule!=='evenodd')return false;
  const polygons=[];
  for(const path of rings){
   if(!path.trim().endsWith('Z'))return false;
   const nums=path.trim().slice(0,-1).trim().split(/[ ,L\s]+/).map(Number);
   if(nums.length<6||nums.length%2||!nums.every(Number.isFinite))return false;
   const ring=[];for(let i=0;i<nums.length;i+=2)ring.push([nums[i],nums[i+1]]);
   polygons.push(ring)
  }
  return polygons
 }
 function geography(project,i,era){
  const m=project.maps[i],ids=project.config.channels?.[i]||[];
  const mask=Ground.rings(m,project.config.terrain?.[i],era);
  const land=mask.land,lakes=mask.lakes.map(r=>[r]),lines=[];
  for(const l of m.layers){
   if(!ids.includes(l.id)||!dated(l,era))continue;
   for(const f of l.features){
    if(!dated(f,era)||f.transform)continue;
    if(f.closed||f.d){const rings=lake(f);if(rings)lakes.push(rings);continue}
    if(f.points)lines.push({key:f.reach||f.id,points:f.points,width:f.style?.width??l.style?.width??0})
   }
  }
  for(const [key,r] of Object.entries(m.world.rivers?.reaches||{}))
   if(dated(r,era)&&r.points)lines.push({key,points:r.points,width:0});
  return {land,lakes,lines}
 }
 function water(geo,p,original){
  const lakeHit=geo.lakes.some(rings=>rings.reduce((odd,ring)=>odd!==inside(p,ring),false));
  let closest=null,crossing=false;
  function channel(key,points,width){
   if(!points||points.length<2)return;
   const hit=lineHit(p,points);
   if(hit&&(!closest||hit.gap<closest.gap)){
    const [x,y]=points[hit.i-1],[u,v]=points[hit.i];
    closest={...hit,key,width,dx:u-x,dy:v-y,side:turn([x,y],[u,v],p)}
   }
   if(original&&!crossing)for(let k=1;k<points.length;k++){
    if(crosses(original,p,points[k-1],points[k])){crossing=true;break}
   }
  }
  for(const {key,points,width} of geo.lines)channel(key,points,width);
  return {closest,lakeHit,crossing}
 }
 function review(project,from,era,source,prediction,point=prediction.point,plates){
  const to=1-from,target=project.maps[to],notes=[];
  const note=(code,text)=>notes.push({code,text});
  if(!point)return notes;
  const same=prediction.point&&ink.distance(point,prediction.point)<1e-7;
  if(same&&prediction.outside)note('edge','Beyond the outline of the shared landmarks. Check the estimate carefully.');
  if(same&&prediction.coincident)note('coincident','Another shared place is pinned here. Check whether they share this location.');
  const chart=i=>plates?.[i]||geography(project,i,era),geo=chart(to);
  const land=!geo.land.length||geo.land.some(r=>inside(point,r));
  const {closest:q,lakeHit,crossing}=water(geo,point,same?null:prediction.point);
  if(lakeHit)note('lake','This pin is inside a mapped lake. Check the island or shore.');
  else if(!land)note('water','Outside the mapped dry land. Check for open water or a small island.');
  if(crossing)note('crossing','You moved the pin across a mapped channel. Check the bank.');
  if(!q||crossing)return notes;
  const [,,w,h]=target.world.bounds,diagonal=Math.hypot(w,h);
  const zone=Math.max(q.width*.5||0,diagonal*.0005,Math.min(diagonal*.015,prediction.typical||0));
  if(q.gap>zone)return notes;
  if(q.gap<=Math.max(.00001,q.width*.5||0)){
   note('river','The pin touches a mapped channel. Check for a crossing, bank or island.');return notes
  }
  const {a,b}=prediction;
  if(a!=null&&b!=null){
   const {closest:r}=water(chart(from),source);
   if(r&&r.gap*Math.hypot(a,b)<=zone*2){
    // Compare sides in matching directions, including oppositely traced
    // lines. Anonymous channels only justify a qualified warning.
    const u=a*r.dx-b*r.dy,v=b*r.dx+a*r.dy;
    const dot=u*q.dx+v*q.dy;
    if(Math.abs(dot)>.75*Math.hypot(u,v)*Math.hypot(q.dx,q.dy)&&r.side*q.side*dot<0){
     note('bank',q.key&&r.key===q.key?'The two pins appear to be on opposite banks. Check the river.':
      'Nearby channels suggest a possible bank change. Compare both river courses.');
     return notes
    }
   }
  }
  note('near','A mapped river runs close to this position. Check which bank the site belongs on.');
  return notes
 }
 return {review,geography}
})();
if(typeof module!=='undefined'&&module.exports)module.exports=AtlasBanks;
