'use strict';
// A holding-out test of the same predictor used by the linked editor.
// Display scales are never parameters of the transform.
const AtlasAccuracy=(()=>{
 const node=typeof module!=='undefined'&&module.exports;
 const G=node?require('./registration.js'):AtlasRegistration;
 const B=node?require('./banks.js'):AtlasBanks;
 const V=node?require('./accuracy-view.js'):AtlasAccuracyView;
 function dates(project){
  const [a,b]=project.maps.map(m=>m.world.eras);
  return a.filter(e=>b.includes(e))
 }
 function percentile(values,fraction){
  if(!values.length)return null;
  const a=values.slice().sort((x,y)=>x-y),t=fraction*(a.length-1),i=Math.floor(t);
  return a[i]+(a[Math.ceil(t)]-a[i])*(t-i)
 }
 function summary(rows){
  const ok=rows.filter(r=>r.miss!=null),errors=ok.map(r=>r.miss);
  const average=x=>x.length?x.reduce((s,n)=>s+n,0)/x.length:null;
  return {total:rows.length,n:ok.length,median:G.median(errors),mean:average(errors),p90:percentile(errors,.9),
   global:G.median(ok.map(r=>r.baseline).filter(Number.isFinite)),max:percentile(errors,1),
   rms:ok.length?Math.sqrt(average(errors.map(e=>e*e))):null,
   within:[1,5,10,15,20,25].map(d=>[d,errors.filter(e=>e<=d).length])}
 }
 function run(project,era,plates,side,gap){
  const [src,dest]=[side,1-side].map(i=>project.maps[i].world);
  const sourceScale=src.milesPerUnit||1,scale=dest.milesPerUnit||1;
  const distance=d=>d==null?null:scale*d;
  const survey=G.survey(project,side,era);
  const test=G.audit(survey,{bounds:dest.bounds,exclude:gap/sourceScale});
  const rows=test.map(({id,name,from,to,training,prediction:p,error,baseline})=>{
   const notes=B.review(project,side,era,from,p,p.point,plates);
   return {id,name,from,to,training,count:p.count,point:p.point,reason:p.reason,
    nearest:p.nearest?.map(r=>({id:r.id,name:r.name,distance:r.distance*sourceScale})),
    miss:distance(error),baseline:distance(baseline),typical:distance(p.typical),checks:p.checks,notes}
  });
  return {side,gap,summary:summary(rows),rows}
 }
 function measure(project,{era=dates(project)[0],gap=25}={}){
  if(!dates(project).includes(era))throw Error('Choose a date on both maps.');
  if(!(gap>0&&Number.isFinite(gap)))throw Error('Use a positive gap for the second test.');
  const plates=project.maps.map((_,i)=>B.geography(project,i,era));
  const charts=project.maps.map(({world:w},i)=>({
   name:w.name,date:w.eraNames?.[era]||era,scale:w.milesPerUnit||null,unit:w.milesPerUnit?'mi':'units',
   bounds:w.bounds,land:plates[i].land,lakes:plates[i].lakes,lines:plates[i].lines.map(l=>l.points)
  }));
  const runs=[];
  for(const side of [0,1])for(const excluded of [0,gap])runs.push(run(project,era,plates,side,excluded));
  return {title:project.config.title,era,charts,runs}
 }
 function text(data){
  return data.runs.map(({side,gap,summary:s})=>{
   const a=data.charts[side],b=data.charts[1-side];
   const dist=x=>x==null?'–':x.toFixed(2)+' '+b.unit;
   return a.name+' → '+b.name+' · '+data.era+(gap?' · exclude neighbours within '+gap+' '+a.unit:'')+
    '\n  '+s.n+'/'+s.total+' estimated · median '+dist(s.median)+' · 90th percentile '+dist(s.p90)+
    ' · worst '+dist(s.max)+' · global median '+dist(s.global)
  }).join('\n')
 }
 return {dates,measure,summary,text,html:V.html}
})();
if(typeof module!=='undefined'&&module.exports)module.exports=AtlasAccuracy;
