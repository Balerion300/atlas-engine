'use strict'
// Explicit coordinate frames. A fictional page and a longitude/latitude
// dataset can share a geometry format without sharing a coordinate system.
const need=(ok,message)=>{if(!ok)throw new TypeError(message)}
const record=v=>v!==null&&typeof v==='object'&&!Array.isArray(v)
const finite=Number.isFinite
const array=(a,n)=>Array.isArray(a)&&a.length===n&&a.every(finite)
const key=k=>typeof k==='string'&&/^[a-z0-9][a-z0-9._-]*$/i.test(k)
const same=(a,b)=>a[0]===b[0]&&a[1]===b[1]
const checkPoint=p=>{need(array(p,2),'Expected two finite coordinates per position');return p}
const geographic=([x,y])=>{
 need(Math.abs(x)<=180&&Math.abs(y)<=90,'Longitude or latitude out of range')
 return [x,y]
}
function frame({coordinates,bbox,bounds}={}){
 if(coordinates==='local'&&bbox===undefined)return {local:true,read:p=>checkPoint(p).slice(),write:p=>checkPoint(p).slice()}
 need((coordinates===undefined||coordinates==='geographic')&&array(bbox,4),
  'Choose coordinates: "local" or a geographic bbox [west, south, east, north]')
 need(array(bounds,4)&&bounds[2]>0&&bounds[3]>0,'Expected map bounds [left, top, width, height]')
 const [left,top,w,h]=bounds,[west,south,east,north]=bbox
 geographic([west,south]);geographic([east,north])
 need(east>west&&north>south,'Expected an increasing geographic bbox. Split at the antimeridian first.')
 return {
  local:false,
  read(p){
   const [x,y]=geographic(checkPoint(p))
   return checkPoint([left+(x-west)/(east-west)*w,top+(north-y)/(north-south)*h])
  },
  write(p){
   const [x,y]=checkPoint(p)
   return geographic(checkPoint([west+(x-left)/w*(east-west),north-(y-top)/h*(north-south)]))
  }
 }
}
function checkedStyle(style){
 need(record(style),'Expected a style object')
 const out={}
 for(const k of ['fill','stroke'])if(style[k]!==undefined){
  const v=style[k]
  need(typeof v==='string'&&/^(?:#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})|\$[a-z][\w-]*|[a-z]+)$/i.test(v),'Invalid '+k+' paint')
  out[k]=v
 }
 if(style.opacity!==undefined){
  need(finite(style.opacity)&&style.opacity>=0&&style.opacity<=1,'Opacity must be between 0 and 1')
  out.opacity=style.opacity
 }
 if(style.width!==undefined){
  need(finite(style.width)&&style.width>=0,'Invalid stroke width')
  out.width=style.width
 }
 if(style.dash!==undefined){
  need(Array.isArray(style.dash)&&style.dash.every(n=>finite(n)&&n>=0),'Invalid dash pattern')
  out.dash=style.dash.slice()
 }
 return out
}
function properties(p){
 need(record(p),'Expected feature properties')
 const out={}
 for(const k of ['name','kind','description'])if(p[k]!=null){
  need(typeof p[k]==='string','Invalid '+k)
  if(p[k].trim())out[k]=p[k]
 }
 if(p.available!=null){
  need(Array.isArray(p.available)&&p.available.every(key),'Invalid feature availability')
  out.available=p.available.slice()
 }
 if(p.aliases!=null){
  need(Array.isArray(p.aliases)&&p.aliases.every(v=>typeof v==='string'&&v.trim()),'Invalid aliases')
  out.aliases=p.aliases.slice()
 }
 if(p.style!=null)out.style=checkedStyle(p.style)
 return out
}
function radius(n){need(finite(n)&&n>0,'Expected a positive point radius');return n}
function list(a,what='geometry'){
 need(Array.isArray(a)&&a.length,'Expected nonempty '+what);return a
}
function line(a,convert){
 need(Array.isArray(a)&&a.length>=2,'Expected two or more positions')
 return a.map(convert)
}
function area(points){
 const [x,y]=points[0]
 let sum=0
 for(let i=1;i<points.length;i++){
  const [a,b]=points[i-1],[c,d]=points[i]
  sum+=(a-x)*(d-y)-(b-y)*(c-x)
 }
 need(finite(sum)&&sum!==0,'Expected a polygon ring with nonzero area')
 return sum
}
function readRing(raw,convert){
 const pts=line(raw,convert)
 need(pts.length>=4&&same(pts[0],pts.at(-1)),'A polygon ring must be closed and have at least four positions')
 area(pts);pts.pop()
 return pts
}
const multi={MultiPoint:'Point',MultiLineString:'LineString',MultiPolygon:'Polygon'}
function geometries(g,project,r,out=[],depth=0){
 need(depth<=16&&record(g),'Invalid, empty or deeply nested geometry')
 const {type,coordinates:c}=g
 if(type==='Point'){
  const [x,y]=project(c)
  out.push({x,y,r:radius(r)})
 }else if(type==='LineString')out.push({points:line(c,project)})
 else if(type==='Polygon'){
  const [points,...holes]=list(c,'polygon').map(ring=>readRing(ring,project))
  out.push({points,closed:true,...(holes.length?{holes}:{})})
 }else if(Object.hasOwn(multi,type)){
  for(const coords of list(c))geometries({type:multi[type],coordinates:coords},project,r,out,depth+1)
 }else if(type==='GeometryCollection'){
  for(const child of list(g.geometries))geometries(child,project,r,out,depth+1)
 }else throw Error('Unsupported geometry '+type)
 return out
}
function fromGeoJSON(collection,options={}){
 const {local,read}=frame(options),prefix=options.prefix??'',ids=new Set(),out=[]
 need(!prefix||key(prefix),'Use a portable ID prefix')
 need(collection?.type==='FeatureCollection'&&Array.isArray(collection.features),'Expected a GeoJSON FeatureCollection')
 need(!('crs' in collection),'Reproject your source first and remove the legacy crs field')
 if(collection.atlasCoordinates!==undefined)
  need(collection.atlasCoordinates==='local'&&local,'Local map units require coordinates: "local"')
 for(const [i,f] of collection.features.entries()){
  try{
   need(f?.type==='Feature','Expected a Feature')
   const p=f.properties??{},props=properties(p)
   const rows=geometries(f.geometry,read,p.radius??options.radius??3)
   const id=f.id??p.id??(props.name?'feature-'+(i+1):undefined)
   if(id!==undefined)need(key(id)||Number.isSafeInteger(id)&&id>=0,'Invalid feature ID')
   for(const [j,g] of rows.entries()){
    const feature={...g,...props}
    if(id!==undefined){
     feature.id=prefix+id+(rows.length>1?'-'+(j+1):'')
     need(!ids.has(feature.id),'Duplicate feature ID '+feature.id)
     ids.add(feature.id)
    }
    out.push(feature)
   }
  }catch(e){throw Error('Feature '+(i+1)+': '+e.message)}
 }
 return out
}
function toGeoJSON(features,options={}){
 const {local,write}=frame(options),ids=new Set()
 need(Array.isArray(features),'Expected an array of atlas features')
 const convert=p=>write(Array.isArray(p)?p:[p?.x,p?.y])
 function close(pts,i){
  const ring=line(pts,convert)
  if(!same(ring[0],ring.at(-1)))ring.push(ring[0].slice())
  need(ring.length>=4,'Expected three polygon vertices')
  const winding=area(ring)
  if(!local&&((winding<0)===(i===0)))ring.reverse()
  return ring
 }
 const collection={type:'FeatureCollection',...(local?{atlasCoordinates:'local'}:{}),features:[]}
 for(const [i,f] of features.entries()){
  try{
   need(record(f)&&f.d===undefined&&f.path===undefined,'SVG paths require explicit points before GeoJSON export')
   const props=properties(f),item={type:'Feature',properties:props}
   if(f.id!=null){
    need(key(f.id)&&!ids.has(f.id),'Invalid or duplicate feature ID')
    ids.add(f.id);item.id=f.id
   }
   if(f.closed||f.holes?.length){
    need(!f.holes||Array.isArray(f.holes),'Expected an array of holes')
    item.geometry={type:'Polygon',coordinates:[f.points,...(f.holes||[])].map(close)}
   }else if(f.points)item.geometry={type:'LineString',coordinates:line(f.points,convert)}
   else{
    props.radius=radius(f.r)
    item.geometry={type:'Point',coordinates:write([f.x,f.y])}
   }
   collection.features.push(item)
  }catch(e){throw Error('Feature '+(i+1)+': '+e.message)}
 }
 return collection
}
module.exports={fromGeoJSON,toGeoJSON}
