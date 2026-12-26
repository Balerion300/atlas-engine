'use strict';
// A separate editor document. No browser, canvas or bundled raster terrain is
// required to open a drawing made from vector world layers and inline symbols.
const combinePacks=require('./packs.js');
const {defaults,casingStyle}=require('./renderer.js');
const {materialize}=require('./symbol-import.cjs');
const esc=value=>String(value??'').replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g,'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
const num=x=>Math.round(x*1e5)/1e5;
const attrs=o=>Object.entries(o).filter(([,v])=>v!=null).map(([k,v])=>' '+k+'="'+esc(v)+'"').join('');
const group=(a,body)=>'<g'+attrs(a)+'>'+body+'</g>';
const label=(s,note)=>'<title>'+esc(s)+'</title>'+(note?'<desc>'+esc(note)+'</desc>':'');
const desc=p=>[p.note,p.description,p.confidence,p.source,typeof p.url==='string'?p.url:null].filter(v=>typeof v==='string').join(' · ');
const rank=o=>o.rank??3;
const coords=p=>Array.isArray(p)?p:[p.x,p.y];
const path=(list,closed)=>list?.length?'M'+list.map(p=>coords(p).map(num).join(' ')).join('L')+(closed?'Z':''):'';
const floatArray=s=>s?.trim().split(/[\s,]+/).map(Number);
const paint=(v,s)=>typeof v==='string'&&v.startsWith('$')?s[v.slice(1)]:v;
function pathStyle(f,s,scale){
 const fill=paint(f.fill,s)??'none',stroke=paint(f.stroke,s)??(fill==='none'?s.ink:'none');
 const unit=f.screen?1/scale:1;
 return attrs({fill,stroke,'fill-rule':f.fillRule||(f.holes?.length?'evenodd':null),'stroke-width':num(unit*(f.width??1)),
   'stroke-dasharray':f.dash?.length?f.dash.map(n=>num(n*unit)).join(' '):null,
   'stroke-linecap':f.cap,'stroke-linejoin':f.join,opacity:f.opacity})
}
function shape(f,style,s,scale,linkedId){
 const d=f.d||f.path||path(f.points,f.closed||f.holes?.length)+(f.holes||[]).map(h=>path(h,true)).join('');
 const a=linkedId?attrs({id:linkedId}):pathStyle({...style,...(f.style||f),holes:f.holes},s,scale);
 if(d)return '<path d="'+esc(d)+'"'+a+'/>';
 if(f.r>0)return '<circle'+attrs({cx:f.x,cy:f.y,r:f.r})+a+'/>';
 return ''
}
function identifiers(){
 const used=new Set();
 return s=>{
  const base=String(s).replace(/[^\w.-]/g,'-');
  let id=base,n=1;
  while(used.has(id))id=base+'-'+(++n);
  used.add(id);return id
 }
}
// Input artwork is trusted, self-contained static SVG. Scope definition IDs
// so e.g. two drawings may both contain a gradient called "shadow".
function vector(raw,prefix,next){
 raw=raw.replace(/^\uFEFF/,'').replace(/^\s*<\?xml[^?]*\?>/,'').trim();
 const m=raw.match(/^<svg\b([^>]*)>([\s\S]*)<\/svg>$/i);
 if(!m||/<!DOCTYPE|<!ENTITY|<(?:script|foreignObject)\b/i.test(raw))throw TypeError('Expected static SVG for '+prefix);
 const attr=name=>m[1].match(new RegExp('\\s'+name+'\\s*=\\s*["\\\'](.*?)["\\\']','i'))?.[1];
 const box=floatArray(attr('viewBox'))||[0,0,parseFloat(attr('width')),parseFloat(attr('height'))];
 if(box.length!==4||!box.every(Number.isFinite)||box[2]<=0||box[3]<=0)throw TypeError('Missing symbol dimensions for '+prefix);
 const keep=m[1].replace(/\s(?:width|height|x|y|viewBox|preserveAspectRatio)\s*=\s*(["']).*?\1/gi,'');
 const ids=new Map();
 let body=('<g'+keep+'>'+m[2]+'</g>').replace(/\sid=(["'])(.*?)\1/g,(_,q,id)=>{
  if(ids.has(id))throw Error('Repeated id '+id+' in '+prefix);
  ids.set(id,next(prefix+'-'+id));return ' id="'+ids.get(id)+'"'
 });
 function ref(id){
  if(!ids.has(id))throw Error('Missing local reference #'+id+' in '+prefix);
  return ids.get(id)
 }
 body=body.replace(/url\(\s*["']?#([^"')\s]+)["']?\s*\)/g,(_,id)=>'url(#'+ref(id)+')')
   .replace(/(\s(?:xlink:)?href=)(["'])#([^"']+)\2/g,(_,key,q,id)=>' xlink:href="#'+ref(id)+'"');
 return {box,body}
}
function library(art,custom,s,next){
 const defs=[],cache=new Map();
 const own=(obj,key)=>obj&&Object.hasOwn(obj,key)?obj[key]:null;
 function lookup(key){
  if(!key)return null;
  if(cache.has(key))return cache.get(key);
  let item=own(art.symbols,key)||{};
  const raw=own(custom,key)||item.svg;
  const id=next('symbol-'+key);
  let box,body;
  if(typeof raw==='string'&&raw.trim().startsWith('<')){
   ({box,body}=vector(raw,id,next))
  }else{
   if(typeof item==='string')item={url:item};
   if(typeof raw==='string')item={...item,url:raw};
   if(Array.isArray(item))item={viewBox:[-32,-42,64,44],paths:item.map((d,i)=>({d,fill:i?'$accent':'$paper',stroke:'$ink',width:1.55}))};
   box=item.viewBox||[0,0,item.width||1,item.height||1];
   if(item.url){
    body='<image'+attrs({x:box[0],y:box[1],width:box[2],height:box[3],'xlink:href':item.url,preserveAspectRatio:'xMidYMid meet'})+'/>'
   }else{
    body=(item.paths||[item]).map(p=>shape(typeof p==='string'?{d:p}:p,{},s,1)).join('');
    if(!body)return null
   }
  }
  defs.push(group({id,'inkscape:label':key},body));
  const result={id,box,anchor:item.anchor,size:item.size};cache.set(key,result);return result
 }
 return {lookup,defs}
}
function use(item,x,y,size,anchor){
 const [a,b,w,h]=item.box,k=size/Math.max(w,h);
 const tx=x-(a+w*anchor[0])*k,ty=y-(b+h*anchor[1])*k;
 return '<use xlink:href="#'+item.id+'" transform="translate('+num(tx)+' '+num(ty)+') scale('+num(k)+')"/>'
}
// Deterministic printed sizes without relying on the build machine's fonts.
function textWidth(str,size,tracking){
 let n=0;
 for(const c of str)n+=/[il!.,:; '’]/.test(c) ? .32 : /[MW@%]/.test(c) ? .97 : /[A-Z0-9]/.test(c) ? .735 : .59;
 return size*n+tracking*Math.max(0,str.length-1)
}
function lettering(p,s,x,y,size,tracking,center,geo=false){
 const text=p.name??p.text;
 return '<text'+attrs({x:num(x),y:num(y),transform:p.angle?'rotate('+num(p.angle)+' '+num(x)+' '+num(y)+')':null,
  'text-anchor':center?'middle':'start','font-family':p.font||s.font,'font-size':num(size),
  'font-weight':p.weight||(!geo&&rank(p)<=2?'bold':'normal'),'font-style':p.italic?'italic':null,
  'letter-spacing':tracking?num(tracking):null,fill:paint(p.color,s)||s.ink,
  stroke:paint(p.halo,s)||s.paper,'stroke-width':num(size*.17),'paint-order':'stroke fill'})+'>'+esc(text)+'</text>'
}
function space(bounds,scale){
 const cells=new Map(),cell=60/scale;
 const [L,T,W,H]=bounds;
 function visit([a,b,c,d],fn){
  for(let i=Math.floor(a/cell);i<=Math.floor(c/cell);i++)for(let j=Math.floor(b/cell);j<=Math.floor(d/cell);j++){
   if(fn(i+','+j))return true
  }
  return false
 }
 return {
  free:b=>b[0]>=L&&b[1]>=T&&b[2]<=L+W&&b[3]<=T+H&&!visit(b,key=>cells.get(key)?.some(a=>a[0]<b[2]&&b[0]<a[2]&&a[1]<b[3]&&b[1]<a[3])),
  reserve:b=>visit(b,key=>{if(!cells.has(key))cells.set(key,[]);cells.get(key).push(b)})
 }
}

// Put the key beside the drawing, leaving the map coordinates, scale and
// label layout intact. The backdrop covers any paths beyond a regional crop.
function marginKey(fields,era,bounds,scale,s,symbols,next){
 const [x,y,w,h]=bounds,rows=[];
 for(const field of fields){
  const entries=field.legend?.filter(r=>!r.available||r.available.includes(era));
  if(!entries?.length)continue;
  rows.push({label:field.name||field.id});
  for(const entry of entries)rows.push({label:entry.label,entry,field})
 }
 if(!rows.length)return null;
 const step=27,capacity=Math.max(1,Math.floor((h*scale-20)/step));
 const columns=[[]];
 for(const row of rows){
  const col=columns.at(-1);
  if(col.length>=capacity||!row.entry&&col.length===capacity-1&&col.length)columns.push([]);
  columns.at(-1).push(row)
 }
 let width=0;
 const parts=[];
 for(const col of columns){
  let span=0;
  for(const [i,{label:caption,field,entry}] of col.entries()){
   let swatch='';
   if(entry?.type==='symbol'){
    const item=symbols.lookup(entry.symbol);
    if(item)swatch=use(item,18,11,26,[.5,.5])
   }else if(entry){
    swatch=shape(combinePacks.legendSample(field,entry),{},s,1)
   }
   const offset=entry?43:0,size=entry?13:14;
   span=Math.max(span,offset+textWidth(caption,size,0));
   const line=lettering({name:caption,weight:entry?'normal':'bold'},s,offset,16,size,0,false);
   parts.push(group({id:next('key-'+(field?.id||caption)),'inkscape:label':caption,
    transform:'translate('+num(width+12)+' '+(10+i*step)+')'},swatch+line))
  }
  width+=Math.ceil(span)+30
 }
 const paper='<rect'+attrs({x:0,y:0,width,height:num(h*scale),fill:s.paper})+'/>';
 return {width:width/scale,body:group({transform:'translate('+(x+w)+' '+y+') scale('+(1/scale)+')'},paper+parts.join(''))}
}

// Optional extra room for a crowded print plate. Walk around the pin in
// page units, score only clear boxes, and prefer short, unobstructed leads.
// The geographic coordinates never change. Failure keeps the editable
// entry on the same hidden detail layer as the standard layout.
function callout(x,y,proposal,fit,scale,reach){
 let best,score=Infinity;
 const step=Math.max(6,reach/48);
 for(const k of [.84,.68,.55]){
  const a=proposal(k,0),[L,T,R,B]=a.box;
  const halfW=(R-L)/2,halfH=(B-T)/2,cost=(1-k)*50;
  for(let n=0;n<24;n++){
   const angle=Math.PI*n/12,cos=Math.cos(angle),sin=Math.sin(angle);
   const shift=Math.min(halfW/Math.abs(cos),halfH/Math.abs(sin));
   for(let r=0;r<=reach&&cost<score;r+=step){
    const dx=x+(shift+r/scale)*cos-(L+R)/2,dy=y+(shift+r/scale)*sin-(T+B)/2;
    const box=[L+dx,T+dy,R+dx,B+dy];
    if(!fit.free(box))continue;
    const u=Math.max(box[0],Math.min(box[2],x))-x,v=Math.max(box[1],Math.min(box[3],y))-y;
    const length=Math.hypot(u,v)*scale;
    let merit=length+cost;
    for(let d=5;d<length;d+=5){
     const px=x+d*u/length,py=y+d*v/length;
     if(!fit.free([px,py,px,py]))merit+=8
    }
    if(merit<score){
     score=merit;
     best={...a,box,cx:a.cx+dx,Y:a.Y+dy,tx:a.tx+dx,ty:a.ty+dy,sx:a.sx+dx,sy:a.sy+dy}
    }
    break
   }
  }
 }
 return best
}
function exportSVG(world,art={},options={}){
 art=materialize(art);
 const reach=options.leaderReach??0;
 if(!Number.isFinite(reach)||reach<0)throw TypeError('Expected a nonnegative print leader reach');
 const scale=options.scale??1,era=options.era??world.defaultEra;
 const region=options.region&&world.views?.find(v=>v.id===options.region);
 if(options.region&&!region)throw Error('Unknown region '+options.region);
 const bounds=region?.bounds||world.bounds||[0,0,world.width,world.height];
 const inside=p=>!region||(p.x>=bounds[0]&&p.x<=bounds[0]+bounds[2]&&p.y>=bounds[1]&&p.y<=bounds[1]+bounds[3]);
 if(!(Number.isFinite(scale)&&scale>0&&bounds.length===4&&bounds.every(Number.isFinite)&&bounds[2]>0&&bounds[3]>0))throw TypeError('Expected positive scale and map bounds');
 const join=world.schema&&art.schema?combinePacks(world,art):null;
 if(era&&world.eras&&!world.eras.includes(era))throw Error('Unknown era '+era);
 const s={...defaults,...art.theme,...options.style};
 const next=identifiers(),custom=options.symbols||{},symbols=library(art,custom,s,next);
 const layers=[],leaders=[],pins=[],pictures=[],shields=[],names=[],geo=[],overflow=[],notes=[];
 const fit=space(bounds,scale);
 const name=world.name||world.id||'Atlas';
 const title=name+(region?' · '+region.name:'')+(era?' · '+(world.eraNames?.[era]||era):'');
 const fields=join?.layers||world.layers||[],groups=world.groups||[];
 const {visibility={},opacity={}}=join?join.layerState(options):options;
 const available=f=>!f.available||f.available.includes(era);
 const shown=f=>visibility[f.id]??(f.visible!==false);
 const alpha=f=>opacity[f.id]??f.opacity;
 const hidden=new Set([...groups,...fields].filter(f=>!shown(f)||alpha(f)===0).map(f=>f.id));
 const absent=new Set([...groups,...fields].filter(f=>!available(f)).map(f=>f.id));
 const trim=s.clipSheet?next('trim-sheet'):null;
 if(trim)symbols.defs.push('<clipPath id="'+trim+'"><rect'+attrs({x:bounds[0],y:bounds[1],width:bounds[2],height:bounds[3]})+'/></clipPath>');
 function layer(id,title,children,on=true,opacity,clip=false){
  const body=Array.isArray(children)?children.join('\n'):children;
  if(!body)return;
  layers.push(group({id:next('layer-'+id),'inkscape:groupmode':'layer','inkscape:label':title,
    style:on?null:'display:none',opacity,'clip-path':clip&&trim?'url(#'+trim+')':null},'\n'+body+'\n'))
 }
 function object(type,p,body){
  const caption=p.name||p.text||p.id||p.kind||type;
  return group({id:next(type+'-'+(p.id||caption)),'inkscape:label':caption,'data-id':p.id,'data-kind':p.kind,
    'data-layer':p.layer,'data-confidence':p.confidence,'data-placement-review':p.placementReview,
    opacity:type!=='feature'&&type!=='detail'&&p.layer?opacity[p.layer]:null},label(caption,desc(p))+body)
 }
 const [l,t,w,h]=bounds;
 layer('paper','Sea and paper','<rect'+attrs({x:l,y:t,width:w,height:h,fill:s.ocean})+'/>');
 if(art.sheet){
  const [x,y,width,height]=world.bounds;
  layer('sheet','Base sheet','<image'+attrs({x,y,width,height,'xlink:href':art.sheet,preserveAspectRatio:'none'})+'/>')
 }
 for(const field of fields){
  if(!available(field))continue;
  const nodes=[];
  const bands=(field.style?.casings||[]).map(band=>({band,uses:[]}));
  // A paint stroke may contain many editable paths. Group only adjacent
  // parts and retain their original order, object IDs and visibility.
  let bundle,parts=[];
  function flush(){
   if(parts.length)nodes.push(group({id:next('art-'+bundle),'inkscape:label':bundle},parts.join('\n')));
   parts=[]
  }
  for(const f of field.features||[]){
   if(f.available&&!f.available.includes(era))continue;
   if(region){
    const b=f.bounds;
    if(b&&(b[0]+b[2]<l||b[1]+b[3]<t||b[0]>l+w||b[1]>t+h))continue;
    if(f.points?.length&&[0,1].some(i=>f.points.every(p=>coords(p)[i]<bounds[i])||f.points.every(p=>coords(p)[i]>bounds[i]+bounds[i+2])))continue
   }
   // The centre line stays an editable path. Its wider underlays are clones
   // of the geometry alone, with their own paint and no duplicate feature ID.
   const lineId=bands.length?next('line-'+(f.id||field.id)):null;
   let body=shape(f,field.style,s,scale,lineId);
   if(body&&lineId){
    const style={...field.style,...(f.style||f),holes:f.holes};
    for(const {band,uses} of bands){
     const edge=casingStyle(style,band);
     if(edge)uses.push('<use'+attrs({'xlink:href':'#'+lineId,style:f.visible===false?'display:none':null})+pathStyle(edge,s,scale)+'/>');
    }
    body='<g'+pathStyle(style,s,scale)+'>'+body+'</g>';
   }
   if(body){
    const key=typeof f.artGroup==='string'?f.artGroup:null;
    if(key!==bundle){flush();bundle=key}
    (key?parts:nodes).push(object('feature',f,f.visible===false?group({style:'display:none'},body):body))
   }
  }
  flush();
  const edges=bands.map(({uses},i)=>group({'inkscape:label':'Casing '+(i+1)},uses.join('')));
  let content=edges.concat(nodes).join('\n');
  if(content&&field.clipPath){
   // Keep the layer's crop independent of the page trim and its individual
   // paths editable, including the geometry under a bridge or tunnel.
   const id=next('clip-'+field.id),rule=field.clipRule||'nonzero';
   symbols.defs.push('<clipPath id="'+id+'"><path'+attrs({d:field.clipPath,'clip-rule':rule,'fill-rule':rule})+'/></clipPath>');
   content=group({'clip-path':'url(#'+id+')'},content)
  }
  layer(field.id,field.name||field.label||field.id,content,shown(field),alpha(field),true);
 }
 const jobs=[];
 for(const raw of world.places||[]){
  if(!inside(raw))continue;
  const p=join?join.resolve(raw.id,era):raw;
  if(!p||p.available&&!p.available.includes(era))continue;
  const place={...p,...p.dates?.[era]};
  if(absent.has(place.layer))continue;
  const key=place.icon||place.symbol||art.defaults?.[place.kind]||place.id;
  const icon=symbols.lookup(key)||(key!==place.id&&symbols.lookup(place.id));
  const arm=art.shields?.[place.id],shield=symbols.lookup((typeof arm==='string'?arm:arm?.[era]||arm?.['*'])||place.shield);
  jobs.push({p:place,key,icon,shield})
 }
 for(const p of world.labels||[])if(inside(p)&&available(p)&&!absent.has(p.layer))jobs.push({p,geo:true});
 jobs.sort((a,b)=>rank(a.p)-rank(b.p)||Number(!a.geo)-Number(!b.geo));
 let omitted=0;
 const unavailable=p=>p.visible===false||hidden.has(p.layer);
 for(const job of jobs){
  const {p,icon,shield,key}=job,{x,y}=p;
  if(!Number.isFinite(x)||!Number.isFinite(y))continue;
  const text=p.name??p.text??'';
  const base=(p.labelSize??p.size??s.labelSize)/scale;
  const tracking=(p.tracking??0)/scale;
  let candidate=null;
  if(job.geo){
   const angle=(p.angle||0)*Math.PI/180;
   for(const k of [1,.9,.8]){
    const size=base*k,tw=textWidth(text,size,tracking)+4/scale,th=size*1.35;
    const dx=(Math.abs(tw*Math.cos(angle))+Math.abs(th*Math.sin(angle)))/2;
    const dy=(Math.abs(tw*Math.sin(angle))+Math.abs(th*Math.cos(angle)))/2;
    const anchors=p.shift===false?[0]:[0,-1,1,-1.7,1.7,-2.5,2.5,-3.3,3.3];
    for(const shift of anchors){
     const Y=y+shift*size;
     const box=[x-dx,Y-dy,x+dx,Y+dy];
     if(!fit.free(box)||unavailable(p))continue;
     candidate={box,Y,size};break
    }
    if(candidate)break
   }
   const Y=candidate?.Y??y,size=candidate?.size??base;
   const drawing=object('geography',p,lettering(p,s,x,Y+size*.32,size,tracking,true,true));
   if(candidate){fit.reserve(candidate.box);geo.push(drawing)}
   else{overflow.push(drawing);omitted++}
   continue
  }
  const maxIcon=(art.sizes?.[p.id]??art.sizes?.[key]??p.iconSize??icon?.size??s.iconSize)/scale;
  const maxShield=(p.shieldSize??shield?.size??s.shieldSize)/scale;
  const pin=object('point',p,'<circle'+attrs({cx:x,cy:y,r:num((rank(p)<=2?2.45:1.75)/scale),fill:s.ink,stroke:s.paper,'stroke-width':num(1/scale)})+'/>');
  const [offsetX,offsetY]=p.offset||[0,0];
  const anchor=p.anchor||icon?.anchor||[.5,1];
  function proposal(k,side,dy=0){
   const size=Math.max(base*.83,base*k);
   const img=icon?maxIcon*k:0,mark=shield?maxShield*k:0;
   const width=item=>item.box[2]/Math.max(item.box[2],item.box[3]);
   const height=item=>item.box[3]/Math.max(item.box[2],item.box[3]);
   const iw=icon?img*width(icon):0,ih=icon?img*height(icon):0;
   const sw=shield?mark*width(shield):0,sh=shield?mark*height(shield):0;
   const gap=3/scale,artW=iw+sw+(iw&&sw?gap:0),artH=Math.max(ih,sh);
   const blockW=Math.max(artW,textWidth(text,size,tracking))+gap*2;
   const blockH=artH+size*1.32+gap*2;
   const middle=icon?iw*(.5-anchor[0])+(artW-iw)*.5:0;
   const cx=x+offsetX/scale+(side===0?middle:side*(blockW/2+gap));
   const Y=y+offsetY/scale+(side===0?artH-ih*anchor[1]:artH*.5)+dy;
   const box=[cx-blockW/2,Y-artH-gap,cx+blockW/2,Y+size*1.32+gap];
   const tx=cx-artW/2+iw*anchor[0],ty=Y-ih+ih*anchor[1];
   const sx=cx+artW/2-sw/2,sy=Y-artH/2;
   return {box,cx,Y,size,img,mark,tx,ty,sx,sy}
  }
  if(!unavailable(p))for(const k of [1,.84,.68,.55]){
   const attempts=[proposal(k,0),proposal(k,1),proposal(k,-1),proposal(k,0,(maxIcon*k+base*1.55))];
   candidate=attempts.find(a=>fit.free(a.box));
   if(candidate)break
  }
  // Where a harbour is tucked under another symbol, try the diagonals
  // before folding it into the editor's additional detail layer.
  if(!candidate&&!unavailable(p))for(const k of [.84,.68,.55]){
   const step=k*maxIcon*.72+base;
   const attempts=[proposal(k,0,-step),...[-1,1].flatMap(side=>[-step,step].map(dy=>proposal(k,side,dy)))];
   candidate=attempts.find(a=>fit.free(a.box));
   if(candidate)break
  }
  if(!candidate&&reach&&!unavailable(p))candidate=callout(x,y,proposal,fit,scale,reach);
  const {box,cx,Y,size,img,mark,tx,ty,sx,sy}=candidate||proposal(1,0);
  const fragments=[];
  const place=(layer,piece)=>{if(candidate)layer.push(piece);else fragments.push(piece)};
  if(!unavailable(p))pins.push(pin);
  else fragments.push(pin);
  if(candidate){
   fit.reserve(box);
   const X=Math.max(box[0],Math.min(box[2],x)),V=Math.max(box[1],Math.min(box[3],y));
   if(Math.hypot(X-x,V-y)>2/scale)leaders.push(object('leader',p,'<path'+attrs({
    d:'M'+num(x)+' '+num(y)+'L'+num(X)+' '+num(V),fill:'none',stroke:s.ink,'stroke-width':num(.85/scale)})+'/>'))
  }else omitted++;
  if(icon)place(pictures,object('landmark',p,use(icon,tx,ty,img,anchor)));
  if(shield)place(shields,object('shield',p,use(shield,sx,sy,mark,[.5,.5])));
  if(text)place(names,object('name',p,lettering(p,s,cx,Y+size*1.02,size,tracking,true)));
  if(fragments.length)overflow.push(object('detail',p,fragments.join('')))
 }
 layer('geography','Geographic names',geo,s.showLabels);
 layer('connections','Leader lines',leaders);
 layer('points','Registered places',pins,s.showPins);
 layer('illustrations','Landmarks',pictures,s.showIcons);
 layer('devices','Heraldry',shields,s.showShields);
 layer('names','Place names',names,s.showLabels);
 layer('detail','Further detail · '+omitted+' entries',overflow,false);
 // Unmapped entries remain an editorial list. They receive no map anchor.
 const reports=(world.notes||[]).filter(n=>available(n)&&!absent.has(n.layer));
 for(const [i,n] of reports.entries()){
  const lines=Math.max(1,Math.floor((h*scale-36)/18));
  const x=l+(18+245*Math.floor(i/lines))/scale,y=t+(24+18*(i%lines))/scale;
  notes.push(object('note',n,lettering({...n,name:n.name||n.title||n.id},s,x,y,13/scale,0,false)))
 }
 layer('notes','Gazetteer notes · unplaced',notes,false);
 const key=options.legend!==false&&marginKey([...groups,...fields].filter(f=>available(f)&&!hidden.has(f.id)),era,bounds,scale,s,symbols,next);
 if(key)layer('legend','Map key',key.body);
 const pageWidth=w+(key?.width||0);
 const info={world:world.id,version:world.version,era,art:art.id,scale,region:region?.id,bounds,
   layerPreset:options.layerPreset,visibility:options.visibility,opacity:options.opacity,
   contacts:world.links,credits:world.credits,notes:reports,
   omittedFromPrintedView:omitted,illustrations:pictures.length,shields:shields.length,geographicNames:geo.length,placeNames:names.length};
 return '<?xml version="1.0" encoding="UTF-8"?>\n'+
  '<svg xmlns="http://www.w3.org/2000/svg" xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape" xmlns:xlink="http://www.w3.org/1999/xlink"'+
  attrs({width:num(pageWidth*scale),height:num(h*scale),viewBox:[l,t,pageWidth,h].join(' '),'stroke-linejoin':'round','stroke-linecap':'round','font-family':s.font})+'>\n'+
  label(title,(world.about||[]).join(' '))+'\n<metadata>'+esc(JSON.stringify(info))+'</metadata>\n'+
  '<defs>\n'+symbols.defs.join('\n')+'\n</defs>\n'+layers.join('\n')+'\n</svg>\n'
}
module.exports=exportSVG;
module.exports.exportSVG=exportSVG;
