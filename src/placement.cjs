'use strict';
// Optional survey checks. Always measure the registered pin in world space,
// independently of the chosen art, journey stops and screen layout.
const fields=new Set(['from','to','feature','unit','distance','tolerance']);
const valid=n=>Number.isFinite(n)&&n>=0;

function lineGap(p,line,fail){
 const {points,closed,holes=[]}=line;
 if(line.d!=null||line.path!=null||!Array.isArray(holes))fail('Expected a points feature for '+line.id);
 let best=Infinity;
 function ring(vertices,close){
  if(!Array.isArray(vertices)||vertices.length<2)fail('Expected two or more points in '+line.id);
  const xy=Array.from(vertices,v=>{
   const pair=Array.isArray(v)?v:[v?.x,v?.y];
   if(pair.length!==2||!Number.isFinite(pair[0])||!Number.isFinite(pair[1]))fail('Invalid point in '+line.id);
   return pair;
  });
  if(close)xy.push(xy[0]);
  let usable=false;
  for(let i=1;i<xy.length;i++){
   const [x,y]=xy[i-1],[u,v]=xy[i],dx=u-x,dy=v-y;
   if(dx===0&&dy===0)continue;
   usable=true;
   // Outside the segment, use the nearer endpoint. Inside it, the cross
   // product keeps collinear integer pins at exactly zero separation.
   const a=p.x-x,b=p.y-y,along=a*dx+b*dy;
   const gap=along<=0?Math.hypot(a,b):along>=dx*dx+dy*dy?Math.hypot(p.x-u,p.y-v):
    Math.abs(a*dy-b*dx)/Math.hypot(dx,dy);
   best=Math.min(best,gap);
  }
  if(!usable)fail('Expected distinct points in '+line.id);
 }
 ring(points,closed||holes.length);
 for(const hole of holes)ring(hole,true);
 return best;
}

function validatePlacement(world){
 const checks=world.placementChecks;
 if(checks===undefined)return;
 if(!Array.isArray(checks))throw Error('world.placementChecks must be an array');
 if(!checks.length)return;
 const places=new Map(),features=new Map();
 function index(map,item){
  if(item.id)map.set(item.id,map.has(item.id)?null:item);
 }
 for(const p of world.places)index(places,p);
 for(const layer of world.layers||[])for(const f of layer.features||[])index(features,f);
 for(const [i,check] of checks.entries()){
  const fail=reason=>{throw Error('world.placementChecks['+i+'] '+reason)};
  if(!check||typeof check!=='object'||Array.isArray(check))fail('Expected a placement check');
  for(const field of Object.keys(check))if(!fields.has(field))fail('Unknown field '+field);
  const {from,to,feature,unit,distance,tolerance=0}=check;
  const pair=Object.hasOwn(check,'to');
  if(pair===Object.hasOwn(check,'feature'))fail('Supply either to or feature');
  if(unit!=='units'&&unit!=='miles')fail('Set unit to units or miles');
  if(!valid(distance)||!valid(tolerance))fail('Expected a finite nonnegative distance and tolerance');
  const scale=unit==='miles'?world.milesPerUnit:1;
  if(!Number.isFinite(scale)||scale<=0)fail('Miles require a positive milesPerUnit');
  function get(map,id){
   const item=map.get(id),kind=map===places?'place':'feature';
   if(typeof id!=='string'||!id.trim())fail('Expected a '+kind+' ID');
   if(!item)fail('Unknown or ambiguous '+kind+' '+id);
   if(map===places&&(!Number.isFinite(item.x)||!Number.isFinite(item.y)))fail('Invalid pin '+id);
   return item;
  }
  const p=get(places,from);
  const q=pair?get(places,to):null;
  const actual=scale*(q?Math.hypot(p.x-q.x,p.y-q.y):lineGap(p,get(features,feature),fail));
  if(!Number.isFinite(actual))fail('Cannot measure '+from+' to '+(to??feature));
  const rounding=Number.EPSILON*4*Math.max(actual,distance,tolerance);
  if(Math.abs(actual-distance)>tolerance+rounding)
   fail(from+' to '+(to??feature)+' measured '+actual+', expected '+distance+' ± '+tolerance+' '+unit);
 }
}
module.exports={validatePlacement};
