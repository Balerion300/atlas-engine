'use strict';
// A world defines positions and availability. An art pack only supplies keys.
// resolve() is intentionally independent of map units and rendering technology.
function combinePacks(world,art){
 const bad=reason=>{throw new TypeError(reason)};
 const key=s=>typeof s==='string'&&/^[a-z0-9][a-z0-9._-]*$/i.test(s);
 const check=(p,name)=>{
  if(p?.schema!==1||!key(p.id)||typeof p.version!=='string'||!/^\d+\.\d+\.\d+$/.test(p.version))bad('Invalid '+name+' header');
 };
 check(world,'world');check(art,'art');
 const email=world.correction?.email;
 if(email!==undefined){
  // Only a single plain mailbox, never display names, extra recipients or URI parameters.
  const [local,domain,...extra]=typeof email==='string'?email.split('@'):[];
  if(!domain||extra.length||email.length>254||local.length>64||!/^[a-z0-9_+-]+(\.[a-z0-9_+-]+)*$/i.test(local)||
     !domain.includes('.')||domain.split('.').some(s=>!/^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/i.test(s)))
   bad('Invalid world.correction.email. Use one plain email address.');
 }
 if(art.world!==world.id||art.worldVersion!==world.version)bad('Incompatible world and art versions');
 if(art.sheet!=null&&(typeof art.sheet!=='string'||!art.sheet.trim()||art.tiles))bad('Choose one base sheet image or a tile set');
 if(!Array.isArray(world.eras)||!world.eras.length||world.eras.some(e=>!key(e))||
    new Set(world.eras).size!==world.eras.length||!world.eras.includes(world.defaultEra))bad('Invalid eras');
 if(world.milesPerUnit!==null&&(!Number.isFinite(world.milesPerUnit)||world.milesPerUnit<=0))bad('Invalid scale');
 if(!Array.isArray(world.places)||!world.places.length)bad('Invalid places');
 const byId=new Map(),eras=new Set(world.eras);
 for(const p of world.places){
  if(!p||!key(p.id)||byId.has(p.id)||!Number.isFinite(p.x)||!Number.isFinite(p.y)||
     typeof p.name!=='string'||!p.name.trim()||typeof p.kind!=='string'||!p.kind)bad('Invalid or duplicate place '+p?.id);
  if(p.available&&(!Array.isArray(p.available)||p.available.some(e=>!eras.has(e))))bad('Unknown era for '+p.id);
  if(p.measurePoint&&(!Array.isArray(p.measurePoint)||p.measurePoint.length!==2||!p.measurePoint.every(Number.isFinite)))bad('Invalid measure point for '+p.id);
  byId.set(p.id,Object.freeze({...p,available:Object.freeze([...(p.available||eras)])}))
 }
 const defaults=new Map(Object.entries(art.defaults||{})),overrides=new Map();
 for(const token of defaults.values())if(!key(token))bad('Invalid default symbol');
 for(const [id,pictures] of Object.entries(art.byPlace||{})){
  if(!byId.has(id))bad('Unknown place '+id);
  const variants=new Map(Object.entries(pictures));
  for(const [era,value] of variants){
   if(!eras.has(era)&&era!=='*')bad('Unknown art era '+era);
   if(!key(value))bad('Invalid symbol '+id);
  }
  overrides.set(id,variants)
 }
 // The art pack can interleave ornament with registered map layers. Omission
 // or replacement of a skin must not remove any registered geography.
 const layers=[...world.layers||[],...art.layers||[]];
 const layerIds=new Set(layers.map(l=>l.id));
 if(layerIds.size!==layers.length||layers.some(l=>!key(l.id)))bad('Invalid or duplicate layer');
 const order=art.layerOrder||[...layerIds];
 if(order.length!==layerIds.size||new Set(order).size!==order.length||order.some(k=>!layerIds.has(k)))bad('Invalid layer order');
 const fields=order.map(id=>{
  const layer=layers.find(l=>l.id===id);
  const style=art.layerStyles?.[id];
  const field=style?{...layer,style:{...layer.style,...style}}:layer;
  const bands=field.style?.casings;
  if(bands!=null){
   if(!Array.isArray(bands))bad('Expected a casings array for '+id);
   let last=Infinity;
   for(const band of bands){
    if(typeof band?.stroke!=='string'||!band.stroke.trim()||
       !Number.isFinite(band.padding)||band.padding<=0||band.padding>=last)
     bad('Use a stroke and decreasing positive casing padding for '+id);
    last=band.padding;
   }
  }
  return field
 });
 const defaultEra=world.defaultEra,scale=world.milesPerUnit;
 function resolve(id,era=defaultEra){
  if(!eras.has(era))bad('Unknown era '+era);
  const p=byId.get(id);
  if(!p||!p.available.includes(era))return null;
  const variants=overrides.get(id);
  const symbol=variants?.get(era)||variants?.get('*')||defaults.get(p.kind)||'dot';
  return {...p,symbol}
 }
 return Object.freeze({resolve,ids:Object.freeze([...byId.keys()]),layers:Object.freeze(fields),miles(units){
   if(scale===null)bad('No calibrated scale');
   if(!Number.isFinite(units)||units<0)bad('Invalid distance');
   return units*scale
 }})
}
if(typeof module!=='undefined'&&module.exports)module.exports=combinePacks;
