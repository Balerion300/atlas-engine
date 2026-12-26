'use strict';
// The painted sheet and transient drawing handles have separate canvases.
// Moving a pencil across the map does not repaint its terrain or labels.
const AtlasBoard=(()=>{
 const {ink,isLine,lineHit}=AtlasDraft,R=AtlasKit.renderer;
 const clamp=(v,l,h)=>Math.max(l,Math.min(v,h));
 const inside=(p,b,m=0)=>p[0]>=b[0]-m&&p[1]>=b[1]-m&&p[0]<=b[0]+b[2]+m&&p[1]<=b[1]+b[3]+m;
 const point=p=>[p.x,p.y];
 const colour=(s,t)=>s?.startsWith('$')?t[s.slice(1)]:s;
 function stroke(ctx,points,color,width,dash=[],closed=false){
  if(points.length<2)return;
  ctx.beginPath();ctx.moveTo(...points[0]);points.slice(1).forEach(p=>ctx.lineTo(...p));
  if(closed)ctx.closePath();
  ctx.strokeStyle=color;ctx.lineWidth=width;ctx.setLineDash(dash);ctx.stroke();ctx.setLineDash([])
 }
 function dot(ctx,p,r,fill,edge,width=1.5){
  ctx.beginPath();ctx.arc(p[0],p[1],r,0,Math.PI*2);ctx.fillStyle=fill;ctx.fill();
  if(edge){ctx.strokeStyle=edge;ctx.lineWidth=width;ctx.stroke()}
 }
 const pictureCache=new WeakMap(),previews=new WeakMap();
 function picture(spec){
  if(!spec?.drawing)return spec;
  if(!pictureCache.has(spec))pictureCache.set(spec,AtlasKit.symbols.materialize({symbols:{x:spec}}).symbols.x);
  return pictureCache.get(spec)
 }
 function preview(canvas,tool,stamp){
  const previous=previews.get(canvas);
  if(previous){previous.onload=null;previews.delete(canvas)}
  const c=canvas.getContext('2d'),w=canvas.width=214,h=canvas.height=112;
  c.scale(2,2);
  if(stamp){
   const item=picture(stamp);
   if(item.url){
    const im=new Image();previews.set(canvas,im);
    im.onload=()=>{
     previews.delete(canvas);
     if(!im.naturalWidth||!im.naturalHeight||!im.complete)return;
     const s=Math.min((w-10)/im.naturalWidth,(h-7)/im.naturalHeight)/2;
     c.drawImage(im,(w/2-im.naturalWidth*s)/2,(h/2-im.naturalHeight*s)/2,im.naturalWidth*s,im.naturalHeight*s)
    };
    im.src=item.url
   }else if(item.paths||item.d){
    const width=item.viewBox?.[2]||item.width||1,height=item.viewBox?.[3]||item.height||1;
    const s=Math.min(96/width,53/height);
    drawPaths(c,item,[(w/2-width*s)/2,(h/2-height*s)/2,width*s,height*s],ink.theme)
   }
   return
  }
  c.save();
  let features,style;
  if(ink.brushes.includes(tool)){
   const size={wood:1.04,mountain:.76,field:.9,hill:.86,marsh:1.32}[tool];
   features=ink.paint(tool,[[32,32],[77,33]],{radius:tool==='mountain'?15:13,size,seed:92,density:tool==='mountain'?1.65:1.13});
   if(tool==='mountain')c.translate(0,8)
  }else if(['land','lake','area'].includes(tool)){
   const points=[[16,35],[27,23],[38,20],[45,10],[57,8],[66,16],[84,17],[91,28],[78,40],[61,40],[49,47],[25,44]];
   features=[{points:ink.curve(points,.68,true),closed:true,style:ink.styles[tool]}];
   style=ink.layers[tool][2]
  }else if(tool==='label'){
   c.font='italic 26px Georgia';c.fillStyle=ink.theme.ink;c.fillText('Aa',34,35)
  }else{
   features=[{points:ink.curve([[9,43],[34,23],[67,34],[97,11]],.87),style:ink.styles[tool]}];
   style=ink.layers[tool]?.[2]
  }
  if(features)R.drawLayers(c,[{id:'sample',style,features}],{style:ink.theme});
  c.restore()
 }
 function drawPaths(c,item,b,theme){
  const vb=item.viewBox||[0,0,item.width||1,item.height||1];
  c.save();c.translate(b[0],b[1]);c.scale(b[2]/vb[2],b[3]/vb[3]);c.translate(-vb[0],-vb[1]);
  R.drawLayers(c,[{id:'picture',features:(item.paths||[item]).map(p=>typeof p==='string'?{d:p}:p)}],{style:theme});
  c.restore()
 }
 class Board{
  constructor(sheet,overlay,state){
   this.sheet=sheet;this.overlay=overlay;this.ui=state;
   this.win=sheet.ownerDocument.defaultView;
   this.w=this.h=this.fit=this.dpr=1;
   this.images=R.createMedia(this.win,{cacheMB:state.cacheMB,onError:e=>this.onError?.(e)},()=>this.draw());
   this.hitCtx=sheet.ownerDocument.createElement('canvas').getContext('2d');
   this.observer=new this.win.ResizeObserver(()=>this.resize());
   this.observer.observe(sheet.parentElement);
   this.reset()
  }
  get map(){return this.ui.map}
  get scale(){return this.fit*this.zoom}
  get ready(){return !!this.layout&&!this.hidden&&!this.destroyed&&!this.dirty&&this.images.ready}
  stats(){
   return {...this.images.stats(),marks:this.layout?.marks.length||0,labels:this.layout?.texts.length||0}
  }
  destroy(){
   this.destroyed=true;this.observer.disconnect();
   this.win.cancelAnimationFrame(this.frame);this.images.dispose();
   this.layout=null;this.places=[]
  }
  getView(){
   const [x,y]=this.center;
   return {x,y,zoom:this.zoom,width:this.w,height:this.h,pixelsPerUnit:this.scale}
  }
  limitZoom(value){
   const {tiles,sheet,theme}=this.map.art;
   const max=tiles||sheet?theme?.maxZoom??R.defaults.maxZoom:80;
   return clamp(value,this.ui.minZoom??.45,this.ui.maxZoom??max)
  }
  setView({x,y,zoom}){
   if(Number.isFinite(x))this.center[0]=x;
   if(Number.isFinite(y))this.center[1]=y;
   if(Number.isFinite(zoom))this.zoom=this.limitZoom(zoom);
   this.adjust()
  }
  reset(){
   const [x,y,w,h]=this.map.world.bounds;
   this.layout=null;this.center=[x+w/2,y+h/2];this.zoom=this.limitZoom(1);this.resize()
  }
  resize(){
   if(this.destroyed)return;
   const {clientWidth:w,clientHeight:h}=this.sheet.parentElement;
   this.hidden=!w||!h;
   if(this.hidden){this.images.begin();return}
   const pad=Math.min(w<600?12:24,w*.2,h*.2);
   this.w=w;this.h=h;this.dpr=Math.min(2,this.win.devicePixelRatio||1,Math.sqrt(10000000/(w*h)));
   const [,,W,H]=this.map.world.bounds;
   this.fit=Math.max(.0001,Math.min((w-pad*2)/W,(h-pad*2)/H));
   for(const c of [this.sheet,this.overlay]){
    const W=Math.round(w*this.dpr),H=Math.round(h*this.dpr);
    if(c.width!==W||c.height!==H){c.width=W;c.height=H}
   }
   this.draw()
  }
  screen([x,y]){return [(x-this.center[0])*this.scale+this.w/2,(y-this.center[1])*this.scale+this.h/2]}
  world([x,y]){return [(x-this.w/2)/this.scale+this.center[0],(y-this.h/2)/this.scale+this.center[1]]}
  local(e){const rect=this.overlay.getBoundingClientRect();return [e.clientX-rect.left,e.clientY-rect.top]}
  clip([a,b]){
   const [x,y,w,h]=this.map.world.bounds;
   return [clamp(ink.round(a),x,x+w),clamp(ink.round(b),y,y+h)]
  }
  adjust(){
   const [x,y,w,h]=this.map.world.bounds;
   this.center=[clamp(this.center[0],x,x+w),clamp(this.center[1],y,y+h)];this.draw()
  }
  zoomAt(factor,at=[this.w/2,this.h/2],focus=this.world(at)){
   if(this.hidden||!Number.isFinite(factor)||factor<=0)return;
   this.zoom=this.limitZoom(this.zoom*factor);
   this.center=[focus[0]-(at[0]-this.w/2)/this.scale,focus[1]-(at[1]-this.h/2)/this.scale];
   this.adjust()
  }
  draw(overlayOnly=false){
   if(this.destroyed||this.hidden)return;
   if(!overlayOnly)this.dirty=true;
   if(!this.frame)this.frame=this.win.requestAnimationFrame(()=>{
    this.frame=0;if(this.destroyed||this.hidden)return;
    const full=this.dirty;
    if(full){this.dirty=false;this.images.begin();this.paint()}
    this.handles();
    this.images.end(full);
    if(full)this.onPaint?.()
   })
  }
  clear(canvas){
   const c=canvas.getContext('2d');c.resetTransform();c.clearRect(0,0,canvas.width,canvas.height);
   c.scale(this.dpr,this.dpr);c.lineJoin='round';c.lineCap='round';return c
  }
  paper(c){
   const [left,top,w,h]=this.map.world.bounds,[x,y]=this.screen([left,top]);
   c.beginPath();c.rect(x,y,w*this.scale,h*this.scale);c.clip()
  }
  transform(c){c.translate(...this.screen([0,0]));c.scale(this.scale,this.scale)}
  paint(){
   const c=this.clear(this.sheet),m=this.map,ui=this.ui,{world,art}=m;
   const theme={...ink.theme,...R.defaults,fitMarks:false,...art.theme},era=ui.era??m.era;
   const joined=AtlasKit.combinePacks(world,art),layers=joined.layers;
   const {visibility,opacity}=joined.layerState({era});
   const inactive=new Set([...layers,...(world.groups||[])].filter(l=>!m.visible(l,era)||l.opacity===0).map(l=>l.id));
   const show=p=>m.visible(p,era)&&!inactive.has(p.layer);
   const [X,Y,W,H]=world.bounds,[x,y]=this.screen([X,Y]);
   this.theme=theme;
   c.save();c.fillStyle=theme.ocean;c.shadowColor='rgba(28,37,35,.29)';c.shadowBlur=15*this.dpr;c.shadowOffsetY=3*this.dpr;
   c.fillRect(x,y,W*this.scale,H*this.scale);c.restore();
   c.save();this.paper(c);
   const tiles=art.sheet?{url:art.sheet,maxLevel:0}:art.tiles;
   if(tiles&&ui.showTerrain!==false&&show(tiles)&&this.zoom>=(tiles.minZoom??0)&&this.zoom<=(tiles.maxZoom??Infinity)){
    this.images.terrain(c,tiles,world.bounds,this.getView(),this.dpr)
   }
   c.save();this.transform(c);
   const area=[...this.world([0,0]),this.w/this.scale,this.h/this.scale];
   R.drawLayers(c,layers,{style:theme,bounds:area,visibility,opacity,era,zoom:this.zoom,pixelsPerUnit:this.scale});
   const ref=ui.ref;
   if(ref?.visible){
    c.save();c.globalAlpha=ref.opacity;c.translate(ref.x,ref.y);c.rotate(ref.angle*Math.PI/180);
    const h=ref.width*ref.image.height/ref.image.width;
    c.drawImage(ref.image,-ref.width/2,-h/2,ref.width,h);c.restore()
   }
   if(ui.grid){
    const spacing=this.gridSpacing();
    c.save();c.lineWidth=.85/this.scale;c.strokeStyle='#29443848';
    c.beginPath();
    for(let i=X;i<=X+W;i+=spacing){c.moveTo(i,Y);c.lineTo(i,Y+H)}
    for(let j=Y;j<=Y+H;j+=spacing){c.moveTo(X,j);c.lineTo(X+W,j)}
    c.stroke();c.restore()
   }
   c.restore();
   const places=[];
   for(const id of joined.ids){
    const base=joined.resolve(id,era);if(!base)continue;
    const p={...base,...base.dates?.[era]};if(!show(p))continue;
    const arm=art.shields?.[id];p.shield=(typeof arm==='string'?arm:arm?.[era]||arm?.['*'])||p.shield;
    const size=art.sizes?.[id]??art.sizes?.[p.icon??p.symbol];if(size!=null)p.iconSize=size;
    places.push(p)
   }
   R.orderPlaces(places,ui.selected);
   const labels=world.labels.filter(show);
   const symbols=Object.fromEntries(Object.entries(art.symbols).map(([k,s])=>[k,picture(s)]));
   const camera={width:this.w,height:this.h,zoom:this.zoom};
   const pos=(x,y)=>{const [u,v]=this.screen([x,y]);return {x:u,y:v}};
   const layout=R.layout(c,places,labels,{bounds:world.bounds,symbols},theme,camera,pos,ui.selected);
   this.layout=layout;
   this.places=places;
   const fade=p=>{c.globalAlpha=opacity[p.layer]??1};
   for(const {origin,x,y,p} of layout.marks)if(origin.x!==x||origin.y!==y){
    fade(p);stroke(c,[point(origin),[x,y]],theme.ink,1);dot(c,point(origin),2.5,theme.ink,theme.paper)
   }
   for(const pin of layout.pins){fade(pin.p);dot(c,point(pin),pin.radius,theme.ink,theme.paper)}
   for(const {p,x,y,icon,main,shield,seal} of [...layout.marks].reverse()){
    fade(p);
    const a=main&&this.picture(c,icon,main),b=seal&&this.picture(c,shield,seal);
    if(!a&&!b&&(main||seal)&&theme.showPins)dot(c,[x,y],3.3,theme.ink,theme.paper);
    if(isLine(ui.tool)||ui.tool==='select'&&p.id===ui.selected)dot(c,this.screen(point(p)),3.3,theme.ink,theme.paper)
   }
   c.textAlign='center';c.textBaseline='middle';
   for(const {u,v,p,words,font,angle,spacing} of [...layout.texts].reverse()){
    c.save();fade(p);c.translate(u,v);c.rotate(angle);c.font=font;
    if('letterSpacing' in c)c.letterSpacing=spacing+'px';
    c.fillStyle=colour(p.color,theme)||theme.ink;c.strokeStyle=colour(p.halo,theme)||theme.paper;
    c.lineWidth=p.haloWidth??3;
    if(p.haloWidth!==0&&p.halo!=='none')c.strokeText(words,0,0);
    c.fillText(words,0,0);c.restore()
   }
   c.restore();
  }
  gridSpacing(){
   const v=60/this.scale,base=10**Math.floor(Math.log10(v));
   return (v/base>5?5:v/base>2?2:1)*base
  }
  picture(c,s,b){
   if(!s.url){drawPaths(c,s,b,this.theme);return true}
   const img=this.images.get(s.url);
   if(img&&img.complete&&img.naturalWidth&&img.naturalHeight)c.drawImage(img,...b);
   return !!img
  }
  handle(p){
   const s=this.map.shapes[this.ui.selected];
   if(!s||this.ui.tool!=='select')return -1;
   let index=-1,gap=11;
   s.nodes.forEach((v,i)=>{const d=ink.distance(this.screen(v),p);if(d<gap){gap=d;index=i}});
   return index
  }
  hit(p){
   if(!this.layout)return;
   const m=this.map,q=this.world(p);
   for(const t of this.layout.texts)if(inside(p,t.bounds,2)&&m.editable(t.p.id))return t.p.id;
   for(const t of this.layout.marks)if(inside(p,t.box,4)&&m.editable(t.p.id))return t.p.id;
   for(const t of this.places)if(ink.distance(this.screen(point(t)),p)<8&&m.editable(t.id))return t.id;
   const era=this.ui.era;let fill,brush;
   for(const l of m.layers.slice().reverse()){
    if(!m.visible(l,era)||l.opacity===0||m.editor.locked.includes(l.id))continue;
    const clip=R.layerClip(l);
    if(clip&&!this.hitCtx.isPointInPath(clip.path,...q,clip.rule))continue;
    for(let j=l.features.length-1;j>=0;j--){
     const f=l.features[j],s=m.shapes[f.id];if(!s||!m.visible(f,era))continue;
     if(ink.brushes.includes(s.tool)){
      const gap=s.nodes.length===1?ink.distance(q,s.nodes[0]):lineHit(q,s.nodes).gap;
      if(gap<=s.radius+5/this.scale)brush??=f.id;
      continue
     }
     if(lineHit(q,f.points,f.closed)?.gap<=Math.max(7/this.scale,(f.style?.width||1)/2))return f.id;
     if(f.closed&&this.hitCtx.isPointInPath(R.geometry(f).path,...q))fill??=f.id
    }
   }
   return brush||fill
  }

  handles(){
   const ui=this.ui,c=this.clear(this.overlay),m=this.map,shape=m.shapes[ui.selected];
   const p=ui.hover?.point,sel=ui.selected&&m.byId(ui.selected);
   if(!this.layout)return;
   const dark='#174c4e',cream='#fffdf2',red='#b83f1f';
   const outline=(points,closed=false)=>{
    const line=points.map(v=>this.screen(v));
    stroke(c,line,cream,3.8,[],closed);stroke(c,line,dark,1.9,[5,3],closed)
   };
   const handles=(points,selected)=>{
    for(const [i,n] of points.entries()){
     const focused=selected===i,linked=n[2];
     dot(c,this.screen(n),focused?5.8:linked?5:4.15,focused?red:linked?'#ffd27d':cream,dark,1.55)
    }
   };
   if(sel&&ui.tool==='select'&&m.visible(sel.value,ui.era)&&(!sel.layer||m.visible(sel.layer,ui.era))){
    if(shape){
     if(ink.brushes.includes(shape.tool)){
      outline(shape.nodes);
      for(const n of [shape.nodes[0],shape.nodes.at(-1)]){
       c.setLineDash([4,3]);dot(c,this.screen(n),shape.radius*this.scale,'#fffdfa12',dark,1.2);c.setLineDash([])
      }
     }else outline(sel.value.points,sel.value.closed);
     handles(shape.nodes,ui.handle)
    }else{
     const mark=this.layout.marks.find(t=>t.p.id===ui.selected);
     const label=this.layout.texts.find(t=>t.p.id===ui.selected);
     const box=mark?.box||label?.bounds;
     if(box){
      const [x,y,w,h]=box;
      c.beginPath();c.roundRect(x-5,y-5,w+10,h+10,5);c.strokeStyle=cream;c.lineWidth=3.5;c.stroke();
      c.strokeStyle=dark;c.setLineDash([6,3]);c.lineWidth=1.6;c.stroke();c.setLineDash([])
     }
     const location=mark?.p||label?.p;
     if(location&&Number.isFinite(location.x)&&Number.isFinite(location.y))dot(c,this.screen(point(location)),4.6,red,cream,1.8)
    }
   }
   const tool=ui.tool==='terrain'?ui.terrain:ui.tool;
   if(p&&inside(p,m.world.bounds)){
    const pos=this.screen(p);
    c.save();this.paper(c);
    if(tool==='erase'){
     const r=ui.brush.radius*this.scale;
     if(ui.trail)stroke(c,ui.trail.map(q=>this.screen(q)),'#fff5dfa6',r*2);
     dot(c,pos,r,'#fff5df7a',red,1.4)
    }else if(ink.brushes.includes(tool)){
     c.save();this.transform(c);c.globalAlpha=.78;
     if(ui.paintClip)c.clip(ui.paintClip,'nonzero');
     const nodes=ui.trail?.length?ui.trail:[p],opt=ui.brush;
     R.drawLayers(c,[{id:'paint',features:ink.paint(tool,nodes,{...opt,seed:m.editor.next})}],{style:this.theme});
     c.restore();
     c.setLineDash([5,3]);dot(c,pos,Math.max(3,ui.brush.radius*this.scale),'#fffdfa21',dark,1.35);c.setLineDash([])
    }
    if(tool==='place'){
     const item=picture(ui.stamp);
     const [,,w,h]=m.world.bounds;
     const shrink=this.theme.fitMarks?clamp(Math.min(w*this.scale/655,h*this.scale/475),.65,1):1;
     const box=R.symbolBox(item,ui.placeSize*clamp(Math.pow(this.zoom,.28),1,3.5)*shrink,...pos,item.anchor||[.5,1]);
     c.globalAlpha=.73;this.picture(c,item,box);c.globalAlpha=1;
     dot(c,pos,3.7,dark,cream)
    }
    if(tool==='label'){
     c.fillStyle=dark;c.font='italic 20px Georgia';c.fillText(ui.labelName||'New label',pos[0]+4,pos[1]-3)
    }
    c.restore()
   }
   const path=ui.path||[];
   if(path.length||ui.trail&&tool!=='erase'&&!ink.brushes.includes(tool)){
    const points=path.map(q=>q.point);
    if(ui.trail)points.push(...ui.trail);else if(p&&(!ui.finished||tool!=='measure'))points.push(p);
    if(points.length){
     const close=ink.surfaces.includes(tool)&&points.length>=3;
     const line=ink.curve(points,ui.smooth[tool]||0,close);
     c.save();this.paper(c);this.transform(c);c.globalAlpha=.68;
     R.drawLayers(c,[{id:'draft',features:[{points:line,closed:close,style:ui.lineStyle(tool)}]}],{style:this.theme});
     c.restore();outline(line,close);handles(path.map(q=>q.point))
    }
   }
   if(p&&ui.hover.snap){
    const [x,y]=this.screen(p);
    dot(c,[x,y],8,'#ffffeb8a',red,2);
    dot(c,[x,y],3,red);
    const label=ui.hover.snap.label||'Join';c.font='bold 12px system-ui';
    const width=Math.min(c.measureText(label).width+18,this.w-8),u=clamp(x+14,4,this.w-width-4),v=Math.max(4,y-42);
    c.fillStyle=dark;c.beginPath();c.roundRect(u,v,width,25,5);c.fill();
    c.textAlign='left';c.textBaseline='middle';c.fillStyle=cream;c.fillText(label,u+9,v+12.5,width-12)
   }
   if(this.onOverlay){c.save();this.onOverlay(c);c.restore()}
  }
 }
 Object.assign(Board,{preview,inside,picture});
 return Board
})();
