'use strict';
// A batch is planned against one immutable survey. This adapter API does
// not write source files, add stops to networks or accept an edit ledger.
const Project=require('../editor/project.js');
const {isDeepStrictEqual}=require('node:util');
const G=require('../editor/registration.js');
const B=require('../editor/banks.js');
const check=(ok,message)=>{if(!ok)throw Error(message)};
const copy=structuredClone;
const norm=s=>s.normalize('NFKC').toLowerCase().replace(/[\p{P}\p{Z}\s]/gu,'');
const names=p=>[p.name,...p.aliases||[]].filter(s=>typeof s==='string').map(norm).filter(Boolean);
const within=(p,[x,y,w,h])=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite)&&
 p[0]>=x&&p[1]>=y&&p[0]<=x+w&&p[1]<=y+h;
const xy=p=>[p.x,p.y];

function scan(project,from,era,{ids,kinds,tolerance=15,spacing=8}={}){
 check(from===0||from===1,'Select a source chart.');
 check(project.maps.every(m=>m.world.eras.includes(era)),'Choose a date on both charts.');
 if(ids!=null)check(Array.isArray(ids)&&ids.every(Project.isKey),'Use a list of source IDs.');
 if(kinds!=null)check(Array.isArray(kinds)&&kinds.every(k=>typeof k==='string'&&k.trim()),'Use a list of site types.');
 check([tolerance,spacing].every(v=>Number.isFinite(v)&&v>=0),'Use nonnegative distances.');
 const [source,target]=[project.maps[from],project.maps[1-from]];
 const anchors=G.survey(project,from,era);
 const plates=project.maps.map((_,i)=>B.geography(project,i,era));
 const unit=target.world.milesPerUnit?'mi':'units',scale=target.world.milesPerUnit||1;
 const wanted=ids?new Set(ids):null,types=kinds?new Set(kinds):null;
 if(wanted)check(wanted.size===ids.length,'Duplicate source ID.');
 const known=target.world.places.map(p=>G.site(p,era)).filter(Boolean);
 const labels=new Map(),batch=new Map();
 for(const p of [...known,...target.world.notes||[]])for(const key of names(p))labels.set(key,p);
 const rows=[];
 for(const raw of source.world.places){
  const {id}=raw,p=G.site(raw,era);
  if(!p||wanted&&!wanted.has(id)||types&&!types.has(p.kind))continue;
  if(project.links.has(id))continue;
  const fromPoint=xy(p),notes=[];
  const match=names(p).map(n=>labels.get(n)).find(Boolean);
  const conflict=target.ids.has(id)||Object.hasOwn(target.world.redirects||{},id)||
    target.world.notes?.some(q=>q.id===id);
  if(conflict||match){
   rows.push({id,name:p.name,kind:p.kind,from:fromPoint,blocked:true,notes:[{code:'identity',
    text:conflict?'The destination already uses this ID.':'Check a possible match with '+match.name+' ('+match.id+').'}]});
   continue
  }
  for(const key of new Set(names(p))){
   if(!batch.has(key))batch.set(key,[]);
   batch.get(key).push(id)
  }
  const prediction=G.predict(anchors,fromPoint,{bounds:target.world.bounds});
  if(!prediction.point)notes.push({code:'manual',text:prediction.reason});
  else{
   notes.push(...B.review(project,from,era,fromPoint,prediction,prediction.point,plates));
   if(prediction.typical==null)notes.push({code:'sparse',text:'Too few nearby checks to estimate a typical miss.'});
   else if(prediction.typical*scale>tolerance)notes.push({code:'scatter',
    text:'Nearby tests have a median miss of '+(prediction.typical*scale).toFixed(1)+' '+unit+'.'})
  }
  rows.push({id,name:p.name,kind:p.kind,from:fromPoint,point:prediction.point??null,prediction,notes})
 }
 const byId=new Map(rows.map(r=>[r.id,r]));
 if(wanted)for(const id of wanted)check(byId.has(id),'Missing, linked or unavailable source site '+id+'.');
 for(const group of batch.values())if(group.length>1)for(const id of group){
  const row=byId.get(id);
  if(!row.blocked)row.notes.unshift({code:'identity',text:'Check shared names or aliases for '+group.join(', ')+'.'});
  row.blocked=true
 }
 const others=[...known.map(p=>({id:p.id,name:p.name,point:xy(p)})),...rows.filter(q=>q.point)];
 for(const row of rows)if(row.point){
  const close=others.filter(r=>r.id!==row.id&&G.distance(r.point,row.point)*scale<=spacing);
  if(close.length)row.notes.push({code:'close',text:'Compare nearby pins for '+close.map(r=>r.name).join(', ')+'.'})
 }
 return {era,from,controls:anchors.length,unit,rows}
}

// Trusted pack builders explicitly select and position every imported
// record. An existing image key must denote the very same drawing.
function carry(project,from,era,decisions,options={}){
 check(Array.isArray(decisions)&&decisions.every(d=>d&&Project.isKey(d.id)),'Use a list of site decisions.');
 const plan=scan(project,from,era,{...options,ids:decisions.map(d=>d.id)});
 const byId=new Map(plan.rows.map(r=>[r.id,r]));
 const maps=copy(project.packs()),links=[...project.links],src=maps[from],dst=maps[1-from];
 const {world,art}=dst;
 const used=new Set();
 function picture(key){
  if(!key||key==='dot'||used.has(key))return;
  check(Project.isKey(key)&&Object.hasOwn(src.art.symbols,key),'Missing source symbol '+key+'.');
  const spec=src.art.symbols[key],table=art.symbols??={};
  if(Object.hasOwn(table,key))check(isDeepStrictEqual(spec,table[key]),'Conflicting artwork for '+key+'.');
  else table[key]=copy(spec);
  used.add(key);
  picture(spec.detail?.symbol)
 }
 const installed=[];
 for(const d of decisions){
  const {id,point,reason,review}=d,r=byId.get(id);
  check(!r.blocked,'Resolve the identity of '+id+' before transfer.');
  check(within(point,world.bounds),'Give an explicit destination within the chart for '+id+'.');
  check(typeof reason==='string'&&reason.trim(),'Record the placement evidence for '+id+'.');
  check(review==null||typeof review==='string'&&review.trim(),'Use a clear review instruction for '+id+'.');
  const original=project.resolve(from,id,era);
  const site={id,name:original.name,kind:original.kind,x:point[0],y:point[1],available:[era],rank:original.rank??3,
   controlPoint:false,confidence:reason,target:{title:'Open in '+src.world.name,
    link:'?map='+encodeURIComponent(src.world.id)+'&era='+encodeURIComponent(era)+'&place='+encodeURIComponent(id)}};
  if(review)site.placementReview=review;
  for(const key of ['aliases','holder','status','description','note','region','anchor','italic','route'])
   if(original[key]!==undefined)site[key]=copy(original[key]);
  const refs=[...original.links||[],...original.sources||[]];
  const seen=new Set();
  site.links=copy(refs.filter(([,url])=>!seen.has(url)&&seen.add(url)));
  const {icon,shield}=original;
  picture(icon);picture(shield);
  if(icon)(art.byPlace??={})[id]={[world.eras.length===1?'*':era]:icon};
  if(shield&&shield!=='dot')(art.shields??={})[id]={[era]:shield};
  world.places.push(site);links.push(id);
  installed.push({site,original,row:r})
 }
 const valid=new Set(world.places.filter(p=>G.site(p,era)).map(p=>p.id));
 for(const {site,original} of installed)for(const key of ['relations','related']){
  const refs=original[key]?.filter(([,id])=>valid.has(id)&&site.id!==id);
  if(refs?.length)site[key]=copy(refs)
 }
 return {maps,links,plan,installed}
}
module.exports={scan,carry};
