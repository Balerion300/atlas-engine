'use strict';
// A local moving least-squares similarity. Only accepted point pairs
// participate. No camera, illustration offset, nominal chart scale or
// road geometry is needed to locate a point in the second coordinate frame.
const AtlasRegistration=(()=>{
 const finite=p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite);
 const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
 const key=p=>p[0]+','+p[1];
 function site(p,era){
  if(!p||p.available&&!p.available.includes(era))return null;
  const r={...p,...p.dates?.[era]};
  return finite([r.x,r.y])?r:null
 }
 function survey(project,from,era,omit){
  const pair=[from,1-from].map(i=>project.maps[i].world);
  if(!pair.every(w=>w.eras.includes(era)))return [];
  const [a,b]=pair.map(w=>new Map(w.places.map(p=>[p.id,p])));
  const anchors=[];
  for(const id of project.links){
   if(id===omit)continue;
   const p=site(a.get(id),era),q=site(b.get(id),era);
   // A counterpart can share its identity and edits without becoming
   // independent evidence. Exclude derived pins in both directions.
   if(p&&q&&p.controlPoint!==false&&q.controlPoint!==false)
    anchors.push({id,name:p.name,from:[p.x,p.y],to:[q.x,q.y]})
  }
  return anchors
 }
 // Co-located labels cannot cast multiple votes. Conflicting registrations
 // at one source pin are unusable even if one of them is much closer.
 function distinct(rows){
  const unique=new Map();
  for(const r of rows){
   if(!finite(r?.from)||!finite(r.to))continue;
   const k=key(r.from);
   if(!unique.has(k))unique.set(k,r);
   else if(unique.get(k)&&distance(unique.get(k).to,r.to)>1e-8)unique.set(k,null)
  }
  return unique
 }
 function extent(rows,side){
  let xmin=Infinity,ymin=Infinity,xmax=-Infinity,ymax=-Infinity;
  for(const r of rows){
   const [x,y]=r[side];
   xmin=Math.min(xmin,x);xmax=Math.max(xmax,x);
   ymin=Math.min(ymin,y);ymax=Math.max(ymax,y)
  }
  return Math.hypot(xmax-xmin,ymax-ymin)
 }
 function spans(rows,side,range){
  if(!(range>0))return false;
  const [x,y]=rows[0][side];
  const far=rows.reduce((s,r)=>distance(rows[0][side],r[side])>distance(rows[0][side],s[side])?r:s);
  const a=far[side][0]-x,b=far[side][1]-y;
  return rows.some(r=>Math.abs(a*(r[side][1]-y)-b*(r[side][0]-x))>range*range*1e-6)
 }
 function outside(rows,q){
  if(rows.some(r=>!r.d))return false;
  const angles=rows.map(({from:[x,y]})=>Math.atan2(y-q[1],x-q[0])).sort((a,b)=>a-b);
  return angles.some((a,i)=>a-(i?angles[i-1]:angles.at(-1)-Math.PI*2)>Math.PI+1e-10)
 }
 function fit(rows,q,local=true){
  // Normalise distances by the closest control. This keeps weights in
  // [0,1] and makes the calculation independent of the chosen map units.
  const first=rows[0].d,weighted=local&&first>0;
  let sx=0,sy=0,tx=0,ty=0,total=0;
  const w=rows.map(({from,to,d})=>{
   const weight=weighted?(first/d)**2.5:1;
   total+=weight;sx+=weight*(from[0]-q[0]);sy+=weight*(from[1]-q[1]);
   tx+=weight*to[0];ty+=weight*to[1];return weight
  });
  sx/=total;sy/=total;tx/=total;ty/=total;
  let dot=0,cross=0,den=0,other=0;
  for(let i=0;i<rows.length;i++){
   const {from,to}=rows[i],x=from[0]-q[0]-sx,y=from[1]-q[1]-sy;
   const u=to[0]-tx,v=to[1]-ty;
   den+=w[i]*(x*x+y*y);other+=w[i]*(u*u+v*v);
   dot+=w[i]*(u*x+v*y);cross+=w[i]*(v*x-u*y)
  }
  const a=dot/den,b=cross/den;
  const point=local&&first===0?rows[0].to.slice():[tx-a*sx+b*sy,ty-b*sx-a*sy];
  if(!finite(point)||!(den>0&&other>0)||!(dot*dot+cross*cross>1e-12*den*other))return null;
  return {point,a,b}
 }
 function median(values){
  if(!values.length)return null;
  const nums=values.slice().sort((a,b)=>a-b),mid=nums.length>>1;
  return (nums[mid]+nums[(nums.length-1)>>1])/2
 }
 function predict(anchors,q,{bounds,diagnostics=true}={}){
  if(!finite(q))return {reason:'Choose a point on the source chart.'};
  const unique=distinct(anchors);
  const rows=[...unique.values()].filter(Boolean).map(r=>({...r,d:distance(q,r.from)})).sort((a,b)=>a.d-b.d||String(a.id).localeCompare(String(b.id)));
  const count=rows.length,span=extent(rows,'from');
  const fail=reason=>({count,reason});
  if(unique.get(key(q))===null)return fail('Shared sites at this point disagree on the other chart.');
  if(count<3)return fail('An estimate needs at least three distinct shared points on this date.');
  if(!spans(rows,'from',span)||!spans(rows,'to',extent(rows,'to')))return fail('The shared points are too closely aligned to locate this site.');
  if(rows[0].d>span)return fail('The site lies too far beyond the shared landmarks.');
  const result=fit(rows,q);
  if(!result)return fail('The surveys cannot be aligned at this point.');
  if(bounds)for(let i=0;i<2;i++){
   const lo=bounds[i],hi=lo+bounds[i+2],x=result.point[i];
   const tolerance=32*Number.EPSILON*Math.max(1,Math.abs(lo),Math.abs(hi));
   if(x<lo-tolerance||x>hi+tolerance)return fail('The estimate falls outside the other chart.');
   result.point[i]=Math.max(lo,Math.min(x,hi))
  }
  const neighbours=rows.slice(0,8),misses=[];
  if(diagnostics&&count>=4){
   // Repeat nearby tests with a gap at least as large as this site's.
   // A village next to its fort would otherwise be an easy test even
   // when the next landmark is a long way from the proposed town.
   for(const r of neighbours){
    const test=predict(rows.filter(t=>r!==t&&distance(r.from,t.from)>=rows[0].d),r.from,{diagnostics:false});
    if(test.point)misses.push(distance(test.point,r.to))
   }
  }
  return {...result,count,coincident:rows[0].d===0,outside:outside(rows,q),
   nearest:neighbours.slice(0,3).map(r=>({id:r.id,name:r.name,distance:r.d})),
   checks:misses.length,typical:misses.length>=3?median(misses):null}
 }
 // No target coordinates are supplied to predict(). The optional exclusion
 // distance is measured entirely on the source chart, in its own units.
 function audit(anchors,{exclude=0,bounds}={}){
  if(!Number.isFinite(exclude)||exclude<0)throw Error('Use a nonnegative exclusion radius.');
  return anchors.map(({id,name,from,to})=>{
   const training=anchors.filter(r=>r.id!==id&&distance(r.from,from)>=exclude);
   const fitLocal=predict(training,from,{bounds});
   const sample=[...distinct(training).values()].filter(Boolean).map(r=>({...r,d:distance(r.from,from)}));
   const global=sample.length>=3?fit(sample,from,false):null;
   return {id,name,from,to,training:training.length,prediction:fitLocal,
    error:fitLocal.point?distance(fitLocal.point,to):null,baseline:global?distance(global.point,to):null}
  })
 }
 return {site,survey,predict,audit,distance,median}
})();
if(typeof module!=='undefined'&&module.exports)module.exports=AtlasRegistration;
