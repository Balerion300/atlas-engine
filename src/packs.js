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
 // A physical map may contain only terrain, without an invented settlement.
 if(!Array.isArray(world.places))bad('Invalid places');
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
 const text=v=>typeof v==='string'&&v.trim();
 const fraction=v=>Number.isFinite(v)&&v>=0&&v<=1;
 const record=v=>v&&typeof v==='object'&&!Array.isArray(v);
 function dates(item,owner){
  if(item.available!=null&&(!Array.isArray(item.available)||item.available.some(e=>!eras.has(e))))
   bad('Unknown era for '+owner)
 }
 function checkLegend(layer){
  const {id,legend}=layer;
  dates(layer,id);
  if(layer.category!=null&&!text(layer.category))bad('Expected a category name for '+id);
  if(layer.adjustable!=null&&typeof layer.adjustable!=='boolean')bad('Expected adjustable to be a boolean for '+id);
  if(layer.opacity!=null&&!fraction(layer.opacity))bad('Expected opacity between 0 and 1 for '+id);
  if(legend==null)return;
  if(!Array.isArray(legend))bad('Expected a legend array for '+id);
  for(const entry of legend){
   if(!text(entry?.label)||!['line','area','point','symbol'].includes(entry.type))bad('Invalid legend entry for '+id);
   dates(entry,'legend of '+id);
   if(entry.type==='symbol'&&(!key(entry.symbol)||!Object.hasOwn(art.symbols||{},entry.symbol)))
    bad('Unknown legend symbol '+entry.symbol+' for '+id);
   const style=entry.style;
   if(style!=null&&(!record(style)||['fill','stroke'].some(k=>style[k]!=null&&!text(style[k]))||
     style.opacity!=null&&!fraction(style.opacity)||style.width!=null&&(!Number.isFinite(style.width)||style.width<0)||
     style.dash!=null&&(!Array.isArray(style.dash)||style.dash.some(n=>!Number.isFinite(n)||n<0))))
    bad('Invalid legend style for '+id)
  }
 }
 const order=art.layerOrder||[...layerIds];
 if(order.length!==layerIds.size||new Set(order).size!==order.length||order.some(k=>!layerIds.has(k)))bad('Invalid layer order');
 const fields=order.map(id=>{
  const layer=layers.find(l=>l.id===id);
  const style=art.layerStyles?.[id];
  const field=style?{...layer,style:{...layer.style,...style}}:layer;
  checkLegend(field);
  if(field.clipPath!=null&&(!text(field.clipPath)||!/^\s*[Mm][MmLlHhVvCcSsQqTtAaZz0-9eE,\s.+-]+$/.test(field.clipPath)||!/[0-9]/.test(field.clipPath)))
   bad('Expected SVG path data for clipPath on '+id);
  if(field.clipRule!=null&&(!field.clipPath||!['nonzero','evenodd'].includes(field.clipRule)))
   bad('Use nonzero or evenodd with a clipPath on '+id);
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
 const groups=world.groups||[],controls=new Map(fields.map(g=>[g.id,g]));
 for(const g of groups){
  if(!key(g?.id)||controls.has(g.id))bad('Invalid or duplicate layer group '+g?.id);
  controls.set(g.id,g);checkLegend(g)
 }
 const presets=world.layerPresets??[],presetIds=new Set();
 if(!Array.isArray(presets))bad('Expected world.layerPresets to be an array');
 function checkOverrides(values,type,defaults){
  if(values==null)return;
  if(!record(values))bad('Invalid layer '+type);
  for(const [id,value] of Object.entries(values)){
   const layer=controls.get(id);
   if(defaults&&Object.hasOwn(defaults,id)&&value===defaults[id])continue;
   if(!layer||layer.control===false)bad('Unknown or fixed layer '+id);
   if(type==='opacity'?!layer.adjustable||!fraction(value):typeof value!=='boolean')bad('Invalid layer '+type+' for '+id)
  }
 }
 for(const p of presets){
  if(!key(p?.id)||!text(p.name)||presetIds.has(p.id))bad('Invalid or duplicate layer preset '+p?.id);
  presetIds.add(p.id);dates(p,'layer preset '+p.id);
  const seen=new Set();
  for(const ids of [p.show??[],p.hide??[]]){
   if(!Array.isArray(ids))bad('Expected layer IDs for '+p.id);
   for(const id of ids){
    if(!controls.has(id)||controls.get(id).control===false||seen.has(id))bad('Unknown, fixed or repeated layer '+id+' in '+p.id);
    seen.add(id)
   }
  }
  checkOverrides(p.opacity,'opacity')
 }
 const defaultEra=world.defaultEra,scale=world.milesPerUnit;
 // Resolve every layer, even dormant ones, so a change of date can restore
 // its previous settings. The reader and editor export use the same order.
 function layerState({era=defaultEra,layerPreset,visibility,opacity}={}){
  if(!eras.has(era))bad('Unknown era '+era);
  const p=presets.find(p=>p.id===layerPreset);
  if(layerPreset!=null&&(!p||p.available&&!p.available.includes(era)))bad('Unknown or unavailable layer preset '+layerPreset);
  const shown=Object.fromEntries([...controls].map(([id,l])=>[id,l.visible!==false]));
  const alpha=Object.fromEntries([...controls].filter(([,l])=>l.adjustable||l.opacity!=null).map(([id,l])=>[id,l.opacity??1]));
  checkOverrides(visibility,'visibility',shown);checkOverrides(opacity,'opacity',alpha);
  for(const id of p?.show||[])shown[id]=true;
  for(const id of p?.hide||[])shown[id]=false;
  return {era,visibility:{...shown,...visibility},opacity:{...alpha,...p?.opacity,...opacity}}
 }
 function resolve(id,era=defaultEra){
  if(!eras.has(era))bad('Unknown era '+era);
  const p=byId.get(id);
  if(!p||!p.available.includes(era))return null;
  const variants=overrides.get(id);
  const symbol=variants?.get(era)||variants?.get('*')||defaults.get(p.kind)||'dot';
  return {...p,symbol}
 }
 return Object.freeze({resolve,layerState,ids:Object.freeze([...byId.keys()]),layers:Object.freeze(fields),miles(units){
   if(scale===null)bad('No calibrated scale');
   if(!Number.isFinite(units)||units<0)bad('Invalid distance');
   return units*scale
 }})
}
// A 36 × 22 swatch in both the interactive key and the editable page margin.
combinePacks.legendSample=function(layer,entry){
 const style={...layer.style,...entry.style};
 const shape=entry.type==='line'?{points:[[4,11],[32,11]]}:
  entry.type==='point'?{x:18,y:11,r:6}:
  {points:[[4,4],[32,4],[32,18],[4,18]],closed:true};
 return {...shape,style}
};
if(typeof module!=='undefined'&&module.exports)module.exports=combinePacks;
