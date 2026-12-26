/* Classic script and CommonJS. All world distances and Path2D coordinates
 * use map units, with the origin at top left. The public camera and pointer
 * API uses CSS pixels. Only the backing canvas knows the device resolution. */
(function(root){
'use strict';
const defaults=Object.freeze({
 background:'#213c3f',ocean:'#86aaa9',paper:'#faedc8',ink:'#422f20',accent:'#994322',
 route:'#9e4228',selected:'#a12f22',font:'Georgia, serif',iconSize:52,shieldSize:26,labelSize:15,
 showLabels:true,showIcons:true,showShields:true,showPins:true,autoIcons:true,minLabelGap:3,
 maxZoom:180,fitPadding:12,maxDpr:2,maxPixels:7000000,
 scaleRange:Object.freeze([1,3.5]),autoDensity:true
});
const clamp=(v,min,max)=>Math.max(min,Math.min(v,max));
const valid=a=>Array.isArray(a)&&a.length===4&&a.every(Number.isFinite)&&a[2]>=0&&a[3]>=0;
const center=b=>({x:b[0]+b[2]/2,y:b[1]+b[3]/2});
const near=(a,b)=>a[0]<=b[0]+b[2]&&a[1]<=b[1]+b[3]&&a[0]+a[2]>=b[0]&&a[1]+a[3]>=b[1];
const contains=(b,x,y,r=0)=>x>=b[0]-r&&x<=b[0]+b[2]+r&&y>=b[1]-r&&y<=b[1]+b[3]+r;
const expand=(b,n)=>[b[0]-n,b[1]-n,b[2]+2*n,b[3]+2*n];
const rank=o=>clamp(Number(o.rank)||3,1,5);
const visible=(o,z)=>o.visible!==false&&z>=(o.minZoom??0)&&z<=(o.maxZoom??Infinity);
const paint=(value,s)=>typeof value==='string'&&value[0]==='$'?s[value.slice(1)]:value;
const has=v=>v&&v!=='none'&&v!=='transparent';
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const xy=p=>Array.isArray(p)?p:[p.x,p.y];
function envelope(points){
 let x=Infinity,y=Infinity,X=-Infinity,Y=-Infinity;
 for(const p of points){const [a,b]=xy(p);x=Math.min(x,a);y=Math.min(y,b);X=Math.max(X,a);Y=Math.max(Y,b)}
 return [x,y,X-x,Y-y]
}
function fitScale(b,w,h,pad){
 return Math.min(Math.max(1,w-2*pad)/b[2],Math.max(1,h-2*pad)/b[3])
}
// Keep paths compiled across pans, date changes and style switches. A caller
// can replace a d string or a points array, or call invalidate() after edits.
let paths=new WeakMap();
function geometry(f){
 const key=f.d??f.points??f.path;
 const cached=paths.get(f);
 if(cached&&cached.key===key&&cached.closed===f.closed&&cached.holes===f.holes)return cached;
 const path=typeof key==='string'?new Path2D(key):new Path2D();
 let bounds=null;
 if(Array.isArray(key)&&key.length){
  path.moveTo(...xy(key[0]));
  for(let i=1;i<key.length;i++)path.lineTo(...xy(key[i]));
  if(f.closed||f.holes?.length)path.closePath();
  for(const hole of f.holes||[])if(hole.length){
   path.moveTo(...xy(hole[0]));
   for(let i=1;i<hole.length;i++)path.lineTo(...xy(hole[i]));
   path.closePath()
  }
  bounds=envelope(key)
 }else if(!key&&f.r>0){
  path.arc(f.x,f.y,f.r,0,Math.PI*2);bounds=[f.x-f.r,f.y-f.r,f.r*2,f.r*2]
 }
 const result={key,path,bounds,closed:f.closed,holes:f.holes};
 if(key)paths.set(f,result);
 return result
}
function strokePath(ctx,path,style,palette,ppu){
 const unit=style.screen?1/ppu:1;
 const fill=paint(style.fill,palette),stroke=paint(style.stroke??(has(fill)?null:'$ink'),palette);
 ctx.save();
 ctx.globalAlpha*=style.opacity??1;
 if(has(fill)){ctx.fillStyle=fill;ctx.fill(path,style.fillRule||'nonzero')}
 if(has(stroke)&&(style.width??1)>0){
  ctx.strokeStyle=stroke;ctx.lineWidth=(style.width??1)*unit;
  ctx.lineJoin=style.join||'round';ctx.lineCap=style.cap||'round';
  if(style.dash)ctx.setLineDash(style.dash.map(n=>n*unit));
  ctx.stroke(path)
 }
 ctx.restore()
}
// A casing extends by padding on each side of the line. Paint each outer
// band across the entire network before inking any of its centre lines.
function casingStyle(style,band){
 const width=style.width??1;
 if(width<=0||style.stroke==='none'||style.stroke==='transparent'||(!style.stroke&&has(style.fill)))return null;
 return {...style,stroke:band.stroke,width:width+2*band.padding,fill:'none'}
}
// A layer can pass under an obstacle without splitting its paths or
// breaking a route. Painting and picking share the same world-space clip.
const clips=new WeakMap();
function layerClip(layer){
 const d=layer.clipPath,rule=layer.clipRule||'nonzero';
 if(!d)return null;
 const cached=clips.get(layer);
 if(cached?.d===d&&cached.rule===rule)return cached;
 const clip={d,rule,path:new Path2D(d)};
 clips.set(layer,clip);return clip
}
// Standalone layer painting for previews and raster tile baking. Set the
// context transform to the world-to-output transform before calling.
function drawLayers(ctx,layers,{style={},zoom=1,pixelsPerUnit=1,bounds,visibility={},opacity={},era,selected=null,hits}={}){
 const palette={...defaults,...style};
 for(const layer of layers||[]){
  if(!(visibility[layer.id]??(layer.visible!==false))||zoom<(layer.minZoom??0)||zoom>(layer.maxZoom??Infinity))continue;
  const alpha=opacity[layer.id]??layer.opacity??1;
  if(!alpha||era&&layer.available&&!layer.available.includes(era))continue;
  if(bounds&&layer.bounds&&!near(bounds,layer.bounds))continue;
  ctx.save();ctx.globalAlpha*=alpha;
  const clip=layerClip(layer);
  if(clip)ctx.clip(clip.path,clip.rule);
  const bands=layer.style?.casings;
  const lines=bands?.length?[]:null;
  for(const f of layer.features||[]){
   if(era&&f.available&&!f.available.includes(era))continue;
   if(!visible(f,zoom)||bounds&&f.bounds&&!near(bounds,f.bounds))continue;
   const obj=geometry(f),box=f.bounds||obj.bounds;
   if(bounds&&box&&!near(bounds,box))continue;
   const s={...layer.style,...(f.style||f)};
   if(f.holes?.length&&!s.fillRule)s.fillRule='evenodd';
   if(selected!=null&&f.id===selected){
    s.stroke=palette.selected;s.width=Math.max(s.width||0,s.screen?2.5:2.5/pixelsPerUnit)
   }
   if(lines)lines.push([obj.path,s]);
   else strokePath(ctx,obj.path,s,palette,pixelsPerUnit);
   if(hits&&f.id!=null&&(f.selectable??layer.selectable??true)){
    hits.push({id:f.id,path:obj.path,box,clip,fill:has(paint(s.fill,palette)),rule:s.fillRule||'nonzero',
     stroke:s.stroke!=='none'&&(s.stroke||!has(s.fill)),width:(s.width??1)*(s.screen?1/pixelsPerUnit:1)})
   }
  }
  if(lines){
   for(const band of bands)for(const [path,s] of lines){
    const casing=casingStyle(s,band);
    if(casing)strokePath(ctx,path,casing,palette,pixelsPerUnit)
   }
   for(const [path,s] of lines)strokePath(ctx,path,s,palette,pixelsPerUnit)
  }
  ctx.restore()
 }
}
// A bounded spatial hash. Label placement looks only at neighbouring cells.
function grid(cell=48){
 const rows=new Map();
 function visit(box,fn){
  const [x,y,w,h]=box;
  for(let j=Math.floor(y/cell);j<=Math.floor((y+h)/cell);j++)
   for(let i=Math.floor(x/cell);i<=Math.floor((x+w)/cell);i++)if(fn(i+','+j))return true;
  return false
 }
 return {
  overlaps:b=>visit(b,k=>rows.get(k)?.some(other=>near(b,other))),
  add:b=>visit(b,k=>{if(!rows.has(k))rows.set(k,[]);rows.get(k).push(b)})
 }
}
function tileRange(t,bounds,area,level,fn){
 const [x,y,w,h]=bounds,step=2**Math.min(t.maxGrid??t.maxLevel,level);
 const columns=(t.baseCols||1)*step,rows=(t.baseRows||1)*step,W=w/columns,H=h/rows;
 const minX=Math.max(0,Math.floor((area[0]-x)/W)),maxX=Math.min(columns,Math.ceil((area[0]+area[2]-x)/W));
 const minY=Math.max(0,Math.floor((area[1]-y)/H)),maxY=Math.min(rows,Math.ceil((area[1]+area[3]-y)/H));
 if(!fn)return Math.max(0,maxX-minX)*Math.max(0,maxY-minY);
 for(let j=minY;j<maxY;j++)for(let i=minX;i<maxX;i++){
  // Resolving a relative template against a file URL escapes its braces.
  const src=t.url.replace(/(?:\{|%7[bB])([xyz])(?:\}|%7[dD])/g,(_,key)=>key==='z'?level:key==='x'?i:j);
  const override=t.overrides?.[level+'/'+i+'-'+j];
  fn(override||src,[x+i*W,y+j*H,W,H],override&&src)
 }
}
function tileScale(t,bounds,level){
 const pixels=(t.tileSize||512)*2**level;
 return Math.min(pixels*(t.baseCols||1)/bounds[2],pixels*(t.baseRows||1)/bounds[3])
}
function tileLevel(t,bounds,area,scale,budget){
 const next=Math.ceil(Math.log2(scale/tileScale(t,bounds,0)));
 let level=clamp(next,t.minLevel||0,t.maxLevel);
 // Mobile devices should never decode a viewport of ultra-large tiles
 // exceeding the cache budget. Use one coarser level in that case.
 while(level>(t.minLevel||0)){
  const count=tileRange(t,bounds,area,level);
  const side=(t.tileSize||512)*2**Math.max(0,level-(t.maxGrid??t.maxLevel))+2*(t.bleed||0);
  if(count*side*side*4<=budget*.84)break;
  level--
 }
 return level
}
// One cache per canvas. The reader and editor use the same camera math,
// image queue and tile pyramid, including when opened directly from disk.
function createMedia(win,options={},repaint=()=>{}){
 const low=win.matchMedia?.('(pointer:coarse)').matches;
 const limit=(options.cacheMB||(low?96:160))*1048576;
 const items=new Map(),wanted=new Map();
 let frame=0,bytes=0,running=0,closed=false;
 let level=0,forecast=0,current=null;
 function evict(){
  if(bytes<=limit)return;
  for(const [url,e] of items){
   if(e.loading||e.frame===frame)continue;
   items.delete(url);bytes-=e.bytes;
   if(bytes<=limit)break
  }
 }
 function pump(){
  if(closed)return;
  for(const [url,urgent] of wanted){
   if(running>=10)return;
   if(!urgent&&running>=2)continue;
   wanted.delete(url);
   if(items.has(url)||!urgent&&bytes>=limit*.86)continue;
   const img=new win.Image(),e={img,bytes:0,loading:true,frame:urgent?frame:-1};
   running++;items.set(url,e);
   const finish=ok=>{
    if(closed||items.get(url)!==e)return;
    if(ok&&(!img.naturalWidth||!img.naturalHeight))ok=false;
    img.onload=img.onerror=null;
    e.loading=false;e.ok=ok;running--;
    if(ok){e.bytes=img.naturalWidth*img.naturalHeight*4;bytes+=e.bytes}
    else options.onError?.(new Error('Cannot load map image '+url));
    if(e.frame===frame)repaint();
    evict();pump()
   };
   img.decoding='async';if(!urgent)img.fetchPriority='low';
   img.onload=()=>finish(true);img.onerror=()=>finish(false);img.src=url
  }
 }
 function get(url,need=true){
  if(closed)return null;
  const e=items.get(url);
  if(!e){if(need)wanted.set(url,true);return null}
  items.delete(url);items.set(url,e);e.frame=frame;
  if(e.loading&&need)e.img.fetchPriority='high';
  return e.ok&&e.img.complete!==false&&e.img.naturalWidth&&e.img.naturalHeight?e.img:null
 }
 function ready(){
  return ![...wanted.values()].some(Boolean)&&![...items.values()].some(e=>e.frame===frame&&e.loading)
 }
 function begin(){
  win.clearTimeout(forecast);current=null;level=0;
  frame++;wanted.clear()
 }
 function clear(){
  begin();
  for(const {img,loading} of items.values()){
   img.onload=img.onerror=null;
   if(loading)img.removeAttribute?.('src')
  }
  items.clear();running=bytes=0
 }
 function terrain(ctx,t,bounds,camera,dpr,source=url=>url){
  const {x:cx,y:cy,width,height,pixelsPerUnit:unit}=camera;
  const area=[cx-width/(2*unit),cy-height/(2*unit),width/unit,height/unit];
  current={t,bounds,camera,dpr,source};
  level=tileLevel(t,bounds,area,unit*dpr,limit);
  const base=t.minLevel||0;
  const cells=[];let complete=true;
  function tile(src,fallback,need=true){
   const url=source(src);
   // Touch the failure too. Evicting it while this cell is visible could
   // otherwise retry a broken patch on every frame in a small cache.
   const img=get(url,need);
   return fallback&&items.get(url)?.ok===false?get(source(fallback),need):img
  }
  tileRange(t,bounds,area,level,(src,box,fallback)=>{
   const img=tile(src,fallback);
   if(img)cells.push([img,box]);else complete=false
  });
  const u=x=>Math.round((width/2+(x-cx)*unit)*dpr);
  const v=y=>Math.round((height/2+(y-cy)*unit)*dpr);
  const put=(img,[x,y,w,h])=>{
   const X=u(x),Y=v(y),pad=t.bleed||0;
   ctx.drawImage(img,pad,pad,img.naturalWidth-2*pad,img.naturalHeight-2*pad,X,Y,u(x+w)-X,v(y+h)-Y)
  };
  ctx.save();ctx.resetTransform();
  if(!complete)for(let l=base;l<level;l++){
   tileRange(t,bounds,area,l,(src,box,fallback)=>{
    const img=tile(src,fallback,l===base);
    if(img)put(img,box)
   })
  }
  for(const [img,box] of cells)put(img,box);
  ctx.restore()
 }
 function end(predict=true){
  evict();pump();
  if(closed||!predict||!current||!ready()||win.document?.hidden||win.navigator?.connection?.saveData)return;
  const {t,bounds,camera,dpr,source}=current;
  if(t.maxLevel===(t.minLevel||0))return;
  const {x:cx,y:cy,width,height,pixelsPerUnit:unit}=camera;
  forecast=win.setTimeout(()=>{
   const candidates=[];
   for(const l of [level+1,level-1]){
    if(l<(t.minLevel||0)||l>t.maxLevel)continue;
    const boundary=tileScale(t,bounds,Math.min(l,level));
    const area=[cx-width*dpr*.53/boundary,cy-height*dpr*.53/boundary,width*dpr*1.06/boundary,height*dpr*1.06/boundary];
    tileRange(t,bounds,area,l,(src,b)=>{
     const p=center(b),distance=Math.abs(Math.log2(unit*dpr/boundary));
     candidates.push({url:source(src),score:distance+Math.hypot((p.x-cx)/area[2],(p.y-cy)/area[3])})
    })
   }
   for(const {url} of candidates.sort((a,b)=>a.score-b.score).slice(0,14)){
    if(!items.has(url)&&!wanted.has(url))wanted.set(url,false)
   }
   pump()
  },95)
 }
 return {
  begin,terrain,get,end,clear,
  get ready(){return ready()},
  stats:()=>({bytes,limit,images:items.size,running,queued:wanted.size,level}),
  dispose(){closed=true;clear()}
 }
}

// Symbols can be web images or collections of painted paths in a viewBox.
// Anchors are fractions of the symbol's image width and height.
function symbol(spec,symbols){
 const item=typeof spec==='string'?(Object.hasOwn(symbols,spec)?symbols[spec]:null):spec;
 if(!item)return null;
 if(typeof item==='string')return {url:item};
 if(Array.isArray(item))return item.some(Boolean)?{viewBox:[-32,-42,64,44],paths:item.map((d,i)=>({d,fill:i?'$accent':'$paper',stroke:'$ink',width:1.55}))}:null;
 return item
}
function symbolBox(item,size,x,y,anchor){
 const ratio=item.viewBox?item.viewBox[2]/item.viewBox[3]:(item.width||size)/(item.height||size);
 const w=size*Math.min(1,ratio),h=size/Math.max(1,ratio);
 return [x-w*anchor[0],y-h*anchor[1],w,h]
}
function union(a,b){
 if(!a)return b;
 if(!b)return a;
 const left=Math.min(a[0],b[0]),top=Math.min(a[1],b[1]);
 return [left,top,Math.max(a[0]+a[2],b[0]+b[2])-left,Math.max(a[1]+a[3],b[1]+b[3])-top]
}
function layout(ctx,places,labels,scene,palette,camera,screen,selection){
 const {width:w,height:h,zoom}=camera;
 const marks=[],texts=[],pins=[],collisions=grid(),solid=grid(),lettering=grid(),symbols=scene.symbols||{};
 const viewport=[0,0,w,h],gap=palette.minLabelGap;
 const [L,T,W,H]=scene.bounds,tl=screen(L,T),br=screen(L+W,T+H);
 const visibleRank=p=>p.id!=null&&selection===p.id;
 const dense=palette.autoDensity&&places.length>45;
 const overview=dense&&Math.min(w,h)<600?clamp(.53+(zoom-1)*.17,.54,1):
  palette.fitMarks?clamp(Math.min((br.x-tl.x)/655,(br.y-tl.y)/475),.65,1):1;
 const sort=(a,b)=>Number(visibleRank(b))-Number(visibleRank(a))||rank(a)-rank(b);
 const tasks=[];
 for(const p of places){
  if(p.attached&&!visibleRank(p))continue;
  if(!visible(p,zoom)&&(!visibleRank(p)||p.visible===false))continue;
  const origin=screen(p.x,p.y),[dx,dy]=p.offset||[0,0];
  const x=origin.x+dx,y=origin.y+dy;
  if(!contains(viewport,x,y,220))continue;
  const focus=visibleRank(p),r=rank(p);
  const normal=symbol(p.icon??p.symbol,symbols),shield=symbol(p.shield,symbols);
  const detail=normal?.detail&&zoom>=normal.detail.zoom?normal.detail:null;
  const icon=symbol(detail?.symbol,symbols)||normal;
  const cutoff=p.iconMinZoom??(places.length<22?1:1.5+r*.82);
  const showIcon=palette.showIcons&&icon&&visible(icon,zoom)&&(focus||!palette.autoIcons||zoom>=cutoff);
  const showShield=palette.showShields&&shield&&visible(shield,zoom)&&
    (focus||zoom>=(p.shieldMinZoom??(dense?1.38**(r-1):1)));
  const scale=clamp(Math.pow(zoom,.28),...(p.scaleRange||icon?.scaleRange||palette.scaleRange));
  const size=Math.min(detail?Math.min(w*.81,h*1.04):Infinity,(detail?.size??p.iconSize??icon?.size??palette.iconSize)*(1.12-.06*r)*scale*overview);
  const arm=(p.shieldSize??shield?.size??palette.shieldSize)*clamp(scale*.84,.88,1.32)*Math.max(.7,overview);
  const radius=dense&&zoom<2&&!focus?2.45:3.5;
  const pin=[x-radius,y-radius,radius*2,radius*2];
  let main=null,seal=null,box=null;
  // At crowded scales first shrink the illustration, then fall back to
  // a device or a pin. No symbol moves the underlying place coordinate.
  for(const k of showIcon?[1,.76,0]:[0]){
   const b=k?symbolBox(icon,size*k,x,y,p.anchor||icon.anchor||[.5,1]):null;
   const a=showShield?symbolBox(shield,arm,b?b[0]+b[2]+arm*.45:x,b?b[1]+arm*.3:y,b?[.5,.5]:shield.anchor||[.5,.5]):null;
   const area=union(b,a);
   if(!area)break;
   if(!focus&&collisions.overlaps(expand(area,2)))continue;
   main=b;seal=a;box=area;break
  }
  if(!box&&!palette.showPins&&!focus&&!palette.showLabels)continue;
  if(!box&&palette.showPins&&!focus&&collisions.overlaps(pin))continue;
  if(!box&&palette.showPins)pins.push({p,x,y,focus,radius});
  box=union(box,pin);
  if(main||seal||palette.showPins)collisions.add(box);
  if(main||seal||focus)solid.add(box);
  if(main||seal||palette.showPins||focus)marks.push({p,box,x,y,main,icon,seal,shield,focus,origin});
  if(palette.showLabels&&p.name&&(focus||overview>=.62&&zoom>=(p.labelMinZoom??(dense?1.52**(r-1):1))))tasks.push({p,x,y,box,focus})
 }
 if(palette.showLabels)for(const p of labels){
  if(!visible(p,zoom)||overview<.62&&p.kind!=='continent'&&p.kind!=='region')continue;
  const {x,y}=screen(p.x,p.y);
  if(contains(viewport,x,y,100))tasks.push({p,x,y,focus:visibleRank(p)})
 }
 tasks.sort((a,b)=>sort(a.p,b.p));
 for(const {p,x,y,box,focus} of tasks){
  const words=p.name??p.text;
  if(!words)continue;
  const size=Math.max(11,(p.labelSize??p.size??palette.labelSize)*(box?1.12-rank(p)*.045:1)*clamp(Math.pow(zoom,.052),1,1.29)*Math.max(.68,overview));
  const angle=(p.angle||0)*Math.PI/180,spacing=(p.tracking||0)*overview;
  const weight=p.weight??(box&&rank(p)<4?'bold':'normal');
  const font=(p.italic?'italic ':'')+weight+' '+size+'px '+(p.font||palette.font);
  ctx.font=font;
  const measure=s=>ctx.measureText(s).width+Math.max(0,s.length-1)*spacing;
  const flag=p.placementReview&&palette.showReviews!==false?size*.9:0;
  const width=measure(words)+flag,height=size*1.17;
  const W=Math.abs(width*Math.cos(angle))+Math.abs(height*Math.sin(angle));
  const H=Math.abs(width*Math.sin(angle))+Math.abs(height*Math.cos(angle));
  const a=box?box[0]+box[2]/2:x,b=box?box[1]+box[3]/2:y;
  const dx=box?(box[2]+W)/2+gap+1:0,dy=box?(box[3]+H)/2+gap+1:0;
  const choices=box?[[a,b+dy],[a,b-dy],[a+dx,b],[a-dx,b],[a+dx,b+dy*.65],[a-dx,b+dy*.65]]:[[a,b]];
  if(!box&&p.shift!==false&&rank(p)<=2)choices.push([a,b-H],[a,b+H]);
  let best=null;
  for(const [u,v] of choices){
   const bounds=[u-W/2,v-H/2,W,H];
   if(!near(viewport,bounds))continue;
   if(focus&&!best)best={u,v,bounds};
   if(bounds[0]<2||bounds[1]<2||bounds[0]+W>w-2||bounds[1]+H>h-2)continue;
   if(!box&&(bounds[0]<tl.x+4||bounds[1]<tl.y+4||bounds[0]+W>br.x-4||bounds[1]+H>br.y-4))continue;
   // Incidental dots can yield to a regional name or capital at wide
   // scales. A higher-priority text must never cut through an illustration.
   const obstacles=focus||rank(p)<=2?solid:collisions;
   if(obstacles.overlaps(expand(bounds,gap)))continue;
   best={u,v,bounds};break
  }
  if(!best||box&&lettering.overlaps(box)&&!focus)continue;
  collisions.add(best.bounds);solid.add(best.bounds);lettering.add(expand(best.bounds,gap*.6));
  texts.push({...best,p,words,font,angle,spacing,focus,flag,width})
 }
 const shown=m=>m.main||m.seal||m.focus||!lettering.overlaps(m.box);
 return {marks:marks.filter(shown),texts,pins:pins.filter(p=>p.focus||!lettering.overlaps([p.x-p.radius,p.y-p.radius,p.radius*2,p.radius*2]))}
}
function orderPlaces(places,selection){
 return places.sort((a,b)=>Number(selection!=null&&b.id===selection)-Number(selection!=null&&a.id===selection)||rank(a)-rank(b))
}
function create(canvas,initialScene,options={}){
 const win=canvas.ownerDocument.defaultView,doc=canvas.ownerDocument;
 const ctx=canvas.getContext('2d',{alpha:false});
 if(!ctx)throw Error('A 2D canvas is required');
 let scene,bounds,style,places=[],labels=[],visibility={},opacity={},selection=null,route=[];
 let width=1,height=1,dpr=1,cx=0,cy=0,zoom=1,unit=1;
 let frame=0,tween=null,hover=null,destroyed=false,started=false,ready=false;
 let changed=true,dirty=true,layoutDirty=true,geometryDirty=true;
 let featureHits=[],mapLayout={},draw=null,trail=[],moving=false,previous=null;
 const index=new Map(),events=[],pointers=new Map();
 const reduced=win.matchMedia?.('(prefers-reduced-motion: reduce)');
 const imageCache=createMedia(win,options,repaint);
 const surface=doc.createElement('canvas'),layerContext=surface.getContext('2d');
 const screen=(x,y)=>({x:width/2+(x-cx)*unit,y:height/2+(y-cy)*unit});
 const world=(x,y)=>({x:cx+(x-width/2)/unit,y:cy+(y-height/2)/unit});
 const view=()=>({x:cx,y:cy,zoom,width,height,pixelsPerUnit:unit});
 const extent=()=>[cx-width/(2*unit),cy-height/(2*unit),width/unit,height/unit];
 const source=url=>options.baseURL||scene.baseURL?new URL(url,new URL(options.baseURL||scene.baseURL,doc.baseURI)).href:url;
 const fitted=()=>fitScale(bounds,width,height,Math.min(style.fitPadding,width*.2,height*.2));
 const hasLayer=o=>!o.layer||visibility[o.layer]!==false&&opacity[o.layer]!==0;
 function repaint(){
  dirty=true;
  if(!destroyed&&!frame)frame=win.requestAnimationFrame(render)
 }
 function invalidate(){
  geometryDirty=layoutDirty=true;repaint()
 }
 function constrain(){
  zoom=clamp(zoom,options.frameMinZoom||1,style.maxZoom);unit=fitted()*zoom;
  // A bottom drawer or side panel can leave only one edge of the canvas
  // available for a near-border port. Keep a sliver of the map in reach.
  const marginX=width*.39/unit,marginY=height*.39/unit;
  cx=clamp(cx,bounds[0]-marginX,bounds[0]+bounds[2]+marginX);
  cy=clamp(cy,bounds[1]-marginY,bounds[1]+bounds[3]+marginY);
  changed=layoutDirty=true;repaint()
 }
 function resize(){
  width=canvas.clientWidth||1;height=canvas.clientHeight||1;
  dpr=Math.min(style.maxDpr,win.devicePixelRatio||1,Math.sqrt(style.maxPixels/(width*height)));
  const w=Math.max(1,Math.round(width*dpr)),h=Math.max(1,Math.round(height*dpr));
  if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
  constrain()
 }
 function setScene(next){
  if(!next||!valid(next.bounds)||!next.bounds[2]||!next.bounds[3])throw TypeError('Expected positive [x,y,width,height] bounds');
  const reset=!bounds||bounds.some((n,i)=>n!==next.bounds[i]);
  scene=next;bounds=scene.bounds.slice();
  sketchLayers=(scene.layers||[]).map(l=>({...l,features:l.features?.filter(f=>f.sketch)})).filter(l=>l.features?.length);
  style={...defaults,...scene.style,...options.style};
  index.clear();
  for(const layer of scene.layers||[])for(const f of layer.features||[])if(f.id!=null)index.set(f.id,f);
  for(const item of [...scene.labels||[],...scene.places||[]])if(item.id!=null)index.set(item.id,item);
  places=[...scene.places||[]];labels=scene.labels||[];
  if(reset){
   visibility={};opacity={};selection=null;route=[];
   ({x:cx,y:cy}=center(bounds));zoom=1
  }
  started=false;ready=false;tween=null;previous=null;
  orderPlaces(places,selection);resize();invalidate()
 }
 function setView(v,animate=false){
  const x=Number.isFinite(v.x)?v.x:cx,y=Number.isFinite(v.y)?v.y:cy;
  const n=Number.isFinite(v.zoom)?clamp(v.zoom,options.frameMinZoom||1,style.maxZoom):zoom;
  if(animate&&!reduced?.matches){
   tween={x,y,zoom:n,from:view(),time:win.performance.now(),duration:typeof animate==='number'?animate:215};
   repaint()
  }else{
   tween=null;cx=x;cy=y;zoom=n;constrain()
  }
 }
 function fit(b=bounds,padding=style.fitPadding,animate=false){
  if(!valid(b))return;
  setView({...center(b),zoom:fitScale(b,width,height,padding)/fitted()},animate)
 }
 function focus(id,targetZoom,animate=false){
  const item=index.get(id);
  if(!item)return false;
  const box=item.bounds||(item.points&&envelope(item.points));
  if(box&&!targetZoom)fit(box,36,animate);
  else{
   const point=box?center(box):item;
   if(!Number.isFinite(point.x)||!Number.isFinite(point.y))return false;
   setView({x:point.x,y:point.y,zoom:targetZoom??item.zoom??Math.max(zoom,5,item.minZoom||0)},animate)
  }
  return true
 }
 function zoomAt(factor,x=width/2,y=height/2,animate=false){
  if(!Number.isFinite(factor)||factor<=0)return;
  const a=world(x,y),start=tween?.zoom??zoom,n=clamp(start*factor,Math.min(start,1),style.maxZoom);
  setView({x:a.x-(x-width/2)/(fitted()*n),y:a.y-(y-height/2)/(fitted()*n),zoom:n},animate)
 }
 function vectors(area){
  if(!scene.layers?.length){featureHits=[];return}
  // Overscan while at rest. Most pointer moves reuse this bitmap without
  // re-tessellating long coastlines or re-evaluating the whole layer stack.
  const reuse=previous&&(moving||tween)&&unit/previous.unit>.77&&unit/previous.unit<1.6&&
   contains(previous.area,area[0],area[1])&&contains(previous.area,area[0]+area[2],area[1]+area[3]);
  if(geometryDirty||!previous||!reuse&&(previous.unit!==unit||previous.cx!==cx||previous.cy!==cy||previous.w!==width||previous.h!==height)){
   const margin=Math.min(145,Math.max(28,width*.13));
   const b=expand(area,margin/unit);
   const W=Math.ceil((width+margin*2)*dpr),H=Math.ceil((height+margin*2)*dpr);
   if(W!==surface.width||H!==surface.height){surface.width=W;surface.height=H}
   layerContext.resetTransform();layerContext.clearRect(0,0,W,H);
   layerContext.setTransform(unit*dpr,0,0,unit*dpr,-b[0]*unit*dpr,-b[1]*unit*dpr);
   featureHits=[];
   drawLayers(layerContext,scene.layers,{style,zoom,pixelsPerUnit:unit,bounds:b,visibility,opacity,era:scene.era,selected:selection,hits:featureHits});
   previous={area:b,unit,cx,cy,w:width,h:height};geometryDirty=false
  }
  const pos=screen(previous.area[0],previous.area[1]),k=unit/previous.unit;
  ctx.drawImage(surface,Math.round(pos.x*dpr),Math.round(pos.y*dpr),surface.width*k,surface.height*k)
 }
 function picture(item,b){
  if(item.url){
   const image=imageCache.get(source(item.url));
   if(image)ctx.drawImage(image,...b);
   return !!image
  }
  const vb=item.viewBox||[0,0,item.width||1,item.height||1];
  ctx.save();ctx.translate(b[0],b[1]);ctx.scale(b[2]/vb[2],b[3]/vb[3]);ctx.translate(-vb[0],-vb[1]);
  for(const f of item.paths||[item]){
   const p=typeof f==='string'?{d:f}:f;
   strokePath(ctx,geometry(p).path,p.style||p,style,b[2]/vb[2])
  }
  ctx.restore();return true
 }
 function pin(x,y,focus,radius=3.3){
  ctx.beginPath();ctx.arc(x,y,focus?5:radius,0,Math.PI*2);ctx.fillStyle=focus?style.selected:style.ink;
  ctx.fill();ctx.strokeStyle=style.paper;ctx.lineWidth=1.65;ctx.stroke()
 }
 function paintMarks(){
  if(layoutDirty){
   mapLayout=layout(ctx,places.filter(hasLayer),labels.filter(hasLayer),scene,style,view(),screen,selection);
   layoutDirty=false
  }
  const alpha=ctx.globalAlpha;
  const fade=p=>{ctx.globalAlpha=alpha*(p.layer?opacity[p.layer]??1:1)};
  for(const {origin,x,y,p} of mapLayout.marks)if(origin.x!==x||origin.y!==y){
   fade(p);
   ctx.beginPath();ctx.moveTo(origin.x,origin.y);ctx.lineTo(x,y);
   ctx.strokeStyle=style.ink;ctx.lineWidth=1;ctx.stroke();
   if(style.showPins)pin(origin.x,origin.y,false,2.4)
  }
  for(const {x,y,focus,radius,p} of mapLayout.pins){fade(p);pin(x,y,focus,radius)}
  for(let i=mapLayout.marks.length-1;i>=0;i--){
   const {x,y,box,focus,main,icon,seal,shield,p}=mapLayout.marks[i];
   fade(p);
   if(focus){
    ctx.save();ctx.setLineDash([4,3]);ctx.strokeStyle=style.selected;ctx.lineWidth=1.9;
    ctx.beginPath();ctx.ellipse(box[0]+box[2]/2,box[1]+box[3]/2,box[2]/2+5,box[3]/2+5,0,0,Math.PI*2);
    ctx.stroke();ctx.restore()
   }
   const a=main&&picture(icon,main),b=seal&&picture(shield,seal);
   if(!a&&!b&&(main||seal)&&style.showPins)pin(x,y,focus)
  }
  ctx.globalAlpha=alpha;
  ctx.textAlign='center';ctx.textBaseline='middle';ctx.lineJoin='round';
  for(let i=mapLayout.texts.length-1;i>=0;i--){
   const {u,v,p,words,font,angle,spacing,focus,flag,width}=mapLayout.texts[i];
   ctx.save();fade(p);ctx.translate(u,v);ctx.rotate(angle);ctx.font=font;
   if(flag){
    // Include the diamond in label collision and picking bounds. Keep
    // the name itself unchanged for the index, links and assistive text.
    const x=(flag-width)/2,d=flag*.35;
    ctx.beginPath();ctx.moveTo(x,-d);ctx.lineTo(x+d,0);ctx.lineTo(x,d);ctx.lineTo(x-d,0);ctx.closePath();
    ctx.strokeStyle=style.paper;ctx.lineWidth=2.8;ctx.stroke();
    ctx.fillStyle=style.reviewColor||'#973b20';ctx.fill();ctx.translate(flag/2,0)
   }
   if('letterSpacing' in ctx)ctx.letterSpacing=spacing+'px';
   ctx.fillStyle=focus?style.selected:paint(p.color,style)||style.ink;
   ctx.strokeStyle=paint(p.halo,style)||style.paper;ctx.lineWidth=p.haloWidth??3;
   if(p.haloWidth!==0&&p.halo!=='none')ctx.strokeText(words,0,0);
   ctx.fillText(words,0,0);ctx.restore()
  }
 }
 function paintRoute(line){
  if(!line.points?.length)return;
  const path=new Path2D();
  line.points.forEach((point,i)=>{
   const p=screen(...xy(point));if(i)path.lineTo(p.x,p.y);else path.moveTo(p.x,p.y)
  });
  const w=line.width??3;
  if(line.halo!==false)strokePath(ctx,path,{stroke:line.halo||style.paper,width:w+2,opacity:.85},style,1);
  strokePath(ctx,path,{stroke:line.color||style.route,width:w,dash:line.dash},style,1)
 }
 // Exaggerate a tiny path only in a labelled margin sketch. Snapping and
 // distance measurements always use the original geographic centreline.
 let sketches=[],sketchLayers=[];
 function paintSketches(){
  sketches=[];
  if(!style.showLabels)return;
  for(const layer of sketchLayers){
   if(!(visibility[layer.id]??(layer.visible!==false))||zoom<(layer.minZoom??0)||zoom>(layer.maxZoom??Infinity))continue;
   const alpha=opacity[layer.id]??layer.opacity??1;
   if(!alpha||scene.era&&layer.available&&!layer.available.includes(scene.era))continue;
   for(const f of layer.features||[]){
    if(scene.era&&f.available&&!f.available.includes(scene.era))continue;
    const d=f.sketch;
    if(!d||!visible(d,zoom)||!visible(f,zoom)||!f.points?.length)continue;
    const [l,t,w,h]=envelope(f.points);
    const p=screen(l+w/2,t+h/2),span=Math.max(w,h);
    if(!span||span*unit>65||!contains([0,0,width,height],p.x,p.y))continue;
    if(width<126||height<106)continue;
    // A small inset is itself clickable. Try the other quadrants before
    // it can intercept a pin, an offset drawing or a selected label.
    const dx=p.x>width/2?-142:142,dy=p.y>height/2?-87:87;
    let best=null,score=Infinity;
    for(const [a,b] of [[dx,dy],[dx,-dy],[-dx,dy],[-dx,-dy],[0,dy*2],[0,-dy*2]]){
     const x=clamp(p.x+a,63,width-63),y=clamp(p.y+b,53,height-53);
     if(Math.hypot(x-p.x,y-p.y)<95)continue;
     const box=[x-59,y-49,118,98],pad=expand(box,5);
     if(sketches.some(s=>near(pad,s.box))||
        mapLayout.marks.some(m=>near(pad,m.box)||contains(pad,m.origin.x,m.origin.y)))continue;
     let covered=0;
     for(const label of mapLayout.texts)if(near(pad,label.bounds))covered+=label.focus?Infinity:1;
     if(covered<score){score=covered;best={x,y,box}}
     if(!score)break
    }
    if(!best)continue;
    const {x,y,box}=best;
    ctx.save();ctx.globalAlpha*=alpha;ctx.strokeStyle=style.ink;ctx.lineWidth=1;
    ctx.beginPath();ctx.moveTo(p.x,p.y);ctx.lineTo(x,y);ctx.stroke();
    ctx.fillStyle=style.paper;ctx.fillRect(...box);ctx.strokeRect(...box);
    const path=new Path2D(),points=f.points.map(point=>{
     const [a,b]=xy(point);return [x+(a-l-w/2)*58/span,y-9+(b-t-h/2)*58/span]
    });
    points.forEach(([a,b],i)=>i?path.lineTo(a,b):path.moveTo(a,b));
    strokePath(ctx,path,{stroke:f.style?.stroke||layer.style?.stroke||style.ink,width:2,dash:[4,3]},style,1);
    for(const end of [points[0],points.at(-1)])pin(...end,false,3);
    ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle=style.ink;
    ctx.font='12px Georgia, serif';ctx.fillText(d.caption,x,y+34,108);
    ctx.restore();
    if(f.id!=null&&(f.selectable??layer.selectable??true))sketches.push({box,id:f.id})
   }
  }
 }
 function paintScene(){
  imageCache.begin();
  const area=extent();
  ctx.resetTransform();ctx.fillStyle=style.background;ctx.fillRect(0,0,canvas.width,canvas.height);
  const p=screen(bounds[0],bounds[1]);ctx.fillStyle=style.ocean;
  ctx.fillRect(p.x*dpr,p.y*dpr,bounds[2]*unit*dpr,bounds[3]*unit*dpr);
  const t=scene.tiles&&hasLayer(scene.tiles)&&visible(scene.tiles,zoom)?scene.tiles:null;
  if(t)imageCache.terrain(ctx,t,bounds,view(),dpr,source);
  if(style.clipSheet){
   ctx.save();ctx.beginPath();ctx.rect(p.x*dpr,p.y*dpr,bounds[2]*unit*dpr,bounds[3]*unit*dpr);ctx.clip()
  }
  vectors(area);
  if(style.clipSheet)ctx.restore();
  ctx.setTransform(dpr,0,0,dpr,0,0);
  for(const line of route)paintRoute(line);
  paintMarks();
  paintSketches();
  if(trail.length)paintRoute({points:trail});
  if(options.onPaint){ctx.save();options.onPaint(ctx,view(),screen);ctx.restore()}
  imageCache.end(!moving&&!tween);
  ready=imageCache.ready;
  if(ready&&!started){started=true;options.onReady?.(view())}
 }
 function render(now){
  frame=0;if(destroyed)return;
  if(tween){
   const {x,y,zoom:n,from,time,duration}=tween;
   const u=clamp((now-time)/duration,0,1),t=1-(1-u)**3;
   zoom=from.zoom*(1-t)+n*t;
   cx=(from.x*from.zoom*(1-t)+x*n*t)/zoom;cy=(from.y*from.zoom*(1-t)+y*n*t)/zoom;
   if(u===1)tween=null;
   constrain()
  }
  if(dirty){dirty=false;paintScene()}
  if(changed){changed=false;options.onView?.(view())}
 }
 function pick(x,y){
  if(destroyed)return null;
  if(dirty){dirty=false;paintScene()}
  for(const {box,id} of sketches)if(contains(box,x,y))return id;
  for(const {bounds,p} of mapLayout.texts||[])if(p.id!=null&&p.selectable!==false&&contains(bounds,x,y,2))return p.id;
  for(const {box,p,origin} of mapLayout.marks||[])if(p.id!=null&&p.selectable!==false&&
      (contains(box,x,y,4)||Math.hypot(origin.x-x,origin.y-y)<5))return p.id;
  const pos=world(x,y),a=pos.x,b=pos.y;
  ctx.save();ctx.resetTransform();
  try{
   for(let i=featureHits.length-1;i>=0;i--){
    const hit=featureHits[i];
    if(hit.box&&!contains(hit.box,a,b,hit.width/2+5/unit))continue;
    if(hit.clip&&!ctx.isPointInPath(hit.clip.path,a,b,hit.clip.rule))continue;
    if(hit.fill&&ctx.isPointInPath(hit.path,a,b,hit.rule))return hit.id;
    if(hit.stroke){
     ctx.lineWidth=Math.max(hit.width,10/unit);
     if(ctx.isPointInStroke(hit.path,a,b))return hit.id
    }
   }
   return null
  }finally{ctx.restore()}
 }
 function setSelection(id){
  if(id===selection)return;
  selection=id;orderPlaces(places,selection);invalidate()
 }
 function local(e){
  const b=canvas.getBoundingClientRect();
  return {x:(e.clientX-b.left)*width/b.width,y:(e.clientY-b.top)*height/b.height}
 }
 function listen(target,name,fn,opts){
  target.addEventListener(name,fn,opts);events.push(()=>target.removeEventListener(name,fn,opts))
 }
 let start=null;
 function resetGesture(){
  const [a,b]=pointers.values();
  if(!a){start=null;return}
  const x=b?(a.x+b.x)/2:a.x,y=b?(a.y+b.y)/2:a.y;
  start={x,y,point:world(x,y),span:b?dist(a,b):0,zoom}
 }
 function cursor(){canvas.style.cursor=draw?'crosshair':moving?'grabbing':hover!=null?'pointer':'grab'}
 function down(e){
  if(e.button!==0)return;
  tween=null;
  canvas.setPointerCapture?.(e.pointerId);
  const a=local(e);pointers.set(e.pointerId,a);
  if(pointers.size>1){moving=true;trail=[]}
  else if(draw){trail=[xy(world(a.x,a.y))];repaint()}
  resetGesture();cursor()
 }
 function move(e){
  if(!pointers.has(e.pointerId)){
   if(e.pointerType==='touch'||draw||pointers.size)return;
   const a=local(e),id=pick(a.x,a.y);
   if(id!==hover){hover=id;cursor();options.onHover?.(id,e)}
   return
  }
  const p=local(e);pointers.set(e.pointerId,p);
  if(draw&&trail.length&&pointers.size===1){
   const q=world(p.x,p.y),last=trail[trail.length-1];
   if(Math.hypot(last[0]-q.x,last[1]-q.y)*unit>1.5){trail.push(xy(q));repaint()}
   return
  }
  if(!moving&&dist(start,p)<5)return;
  moving=true;cursor();
  const [a,b]=pointers.values();
  const x=b?(a.x+b.x)/2:a.x,y=b?(a.y+b.y)/2:a.y;
  const n=b&&start.span?clamp(start.zoom*dist(a,b)/start.span,Math.min(1,start.zoom),style.maxZoom):start.zoom;
  setView({x:start.point.x-(x-width/2)/(fitted()*n),y:start.point.y-(y-height/2)/(fitted()*n),zoom:n})
 }
 function up(e){
  if(!pointers.delete(e.pointerId))return;
  canvas.releasePointerCapture?.(e.pointerId);
  if(pointers.size){resetGesture();return}
  const end=local(e),point=world(end.x,end.y),click=!moving&&dist(start,end)<5;
  const stroke=trail;trail=[];moving=false;start=null;cursor();repaint();
  if(e.type!=='pointerup')return;
  if(draw&&stroke.length){
   stroke.push(xy(point));draw(stroke,e);return
  }
  if(!click)return;
  const id=pick(end.x,end.y);
  if(options.onPoint?.({...point,id},e)===true)return;
  setSelection(id);options.onSelect?.(id,e)
 }
 function wheel(e){
  e.preventDefault();
  const p=local(e);
  const delta=clamp(e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?height:1),-200,200);
  if(delta)zoomAt(Math.exp(-delta*(e.ctrlKey ? .009 : .0022)),p.x,p.y,Math.abs(delta)>55&&!e.ctrlKey?112:false)
 }
 function key(e){
  const dx=80/unit;
  if(['+','='].includes(e.key))zoomAt(1.45);
  else if(e.key==='-')zoomAt(1/1.45);
  else if(e.key==='Home')fit();
  else if(e.key==='ArrowLeft')setView({x:cx-dx});
  else if(e.key==='ArrowRight')setView({x:cx+dx});
  else if(e.key==='ArrowUp')setView({y:cy-dx});
  else if(e.key==='ArrowDown')setView({y:cy+dx});
  else return;
  e.preventDefault()
 }
 const original={touch:canvas.style.touchAction,cursor:canvas.style.cursor,focus:canvas.hasAttribute('tabindex')};
 canvas.style.touchAction='none';cursor();
 if(!original.focus)canvas.tabIndex=0;
 listen(canvas,'wheel',wheel,{passive:false});
 listen(canvas,'pointerdown',down);listen(canvas,'pointermove',move);
 for(const type of ['pointerup','pointercancel','lostpointercapture'])listen(canvas,type,up);
 listen(canvas,'pointerleave',e=>{if(hover!=null){hover=null;cursor();options.onHover?.(null,e)}});
 listen(canvas,'dblclick',e=>{if(!draw){const p=local(e);zoomAt(2,p.x,p.y,true)}});
 listen(canvas,'keydown',key);
 listen(win,'resize',resize);
 const observer=win.ResizeObserver?new win.ResizeObserver(resize):null;
 observer?.observe(canvas);
 function destroy(){
  destroyed=true;observer?.disconnect();events.forEach(remove=>remove());
  win.cancelAnimationFrame(frame);imageCache.dispose();
  surface.width=surface.height=0;
  canvas.style.touchAction=original.touch;canvas.style.cursor=original.cursor;
  if(!original.focus)canvas.removeAttribute('tabindex')
 }
 setScene(initialScene);
 if(options.view)setView(options.view);
 return {
  setScene,setView,getView:view,fit,zoomAt,focus,resize,pick,worldToScreen:screen,screenToWorld:world,
  setStyle(next){style={...style,...next};resize();invalidate()},
  setLayers(next,alpha){
   Object.assign(visibility,next);
   if(alpha)for(const [id,value] of Object.entries(alpha))if(Number.isFinite(value))opacity[id]=clamp(value,0,1);
   invalidate()
  },
  setSelection,
  setRoute(lines){route=lines||[];repaint()},
  setDrawing(on,callback){draw=on?callback:null;trail=[];cursor();repaint()},
  redraw(){paths=new WeakMap();invalidate()},
  get ready(){return ready&&!dirty},
  stats:()=>({...imageCache.stats(),marks:mapLayout.marks?.length||0,labels:mapLayout.texts?.length||0}),
  destroy
 }
}
const api={create,createMedia,tileRange,drawLayers,defaults,casingStyle,symbol,layout,orderPlaces,symbolBox,geometry,layerClip};
if(typeof module!=='undefined'&&module.exports)module.exports=api;
else root.AtlasRenderer=api;
})(globalThis);
