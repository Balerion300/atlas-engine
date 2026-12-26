'use strict';
(()=>{
 const {$,config,project,state:S,boards,views,ui,ink,net,xy,round,mobile,collapse,node,setHint,status,fail,toast,safe,map,era,place,resolved,linked,
  sideName,active,focus,updateSelection,setSide,choose,tool,cancel,refresh,apply,history,save,find}=linkedAtlas;
 let space=false,gesture=null;
 const path=(ctx,line,color,width,dash=[])=>{
  if(line.length<2)return;
  ctx.beginPath();ctx.moveTo(...line[0]);
  for(const p of line.slice(1))ctx.lineTo(...p);
  ctx.strokeStyle=color;ctx.lineWidth=width;ctx.setLineDash(dash);ctx.stroke();ctx.setLineDash([])
 };
 function point(c,p,r,colour,stroke='#fffbee'){
  c.beginPath();c.arc(...p,r,0,Math.PI*2);c.fillStyle=colour;c.fill();c.strokeStyle=stroke;c.lineWidth=1.6;c.stroke()
 }
 function overlay(i,c){
  const b=boards[i],v=views[i];
  if(S.pairing){ui.paintProposed(i,c,gesture?.type==='guess'?gesture.to:null);return}
  if(S.tool==='measure'){
   for(const line of ui.results[i]?.lines||[]){
    const q=line.map(p=>b.screen(p));
    path(c,q,'#fffae7',5.5);path(c,q,'#a13d25',3);point(c,q[0],5,'#20665c');point(c,q.at(-1),5,'#ad4426')
   }
  }
  if(ui.isPath()&&S.mode!=='draw'){
   const r=ui.route(i);
   if(!r)return;
   const pts=r.points.map(p=>b.screen(p));
   const drag=gesture?.type==='bend'&&i===gesture.side&&gesture.to;
   if(drag)pts[gesture.index]=b.screen(drag);
   path(c,pts,'#fffced',4.4);path(c,pts,'#285550',2.4,[4,3]);
   if(i===S.side)for(const [index,p] of pts.entries()){
    if(p[0]<-10||p[1]<-10||p[0]>b.w+10||p[1]>b.h+10)continue;
    const locked=r.locked.includes(index),join=r.junctions.includes(index),here=index===S.vertex;
    point(c,p,here?6:join?5.4:locked?5:3.8,here?'#ae442b':locked?'#264e49':join?'#eabb4b':'#f9f6e8',here||locked?'#fff':'#254a46')
   }
  }
  if(gesture?.type==='shape'&&gesture.side===i){
   const pts=gesture.nodes.map(p=>b.screen(p));
   path(c,[...pts,pts[0]],'#ae442b',2.2);point(c,pts[gesture.index],6,'#ae442b')
  }
  if(S.points.length&&i===S.side){
   const pts=S.points.map(q=>b.screen(q.point));
   if(v.hover)pts.push(b.screen(v.hover.point));
   if(S.tool==='terrain'&&pts.length>=3){
    c.fillStyle='#38756833';c.beginPath();c.moveTo(...pts[0]);pts.slice(1).forEach(p=>c.lineTo(...p));c.closePath();c.fill();
    pts.push(pts[0])
   }
   path(c,pts,'#fffced',4.5);path(c,pts,'#245a57',2.3,[5,3]);
   S.points.forEach((q,j)=>point(c,pts[j],4.6,q.snap?'#dca640':'#264e49'))
  }
 }
 function hitRoute(i,local){
  const b=boards[i],p=b.world(local);let best;
  for(const r of ui.pathRows(i)){
   const h=AtlasDraft.lineHit(p,r.points);
   if(h&&h.gap*b.scale<=10&&(!best||h.gap<best.gap))best={...h,key:r.key}
  }
  return best
 }
 function hitHandle(i,local,r){
  let index=-1,gap=11;
  for(const [j,p] of r.points.entries()){
   const d=ink.distance(boards[i].screen(p),local);
   if(d<gap){index=j;gap=d}
  }
  return index
 }
 function target(i,p){
  const b=boards[i],point=b.clip(b.world(p));
  if(ui.isPath()&&S.mode==='draw'&&S.snap){
   const snap=net.snap(map(i).pack(),S.tool,point,13/b.scale,{era:era(i),places:true});
   if(snap)return {point:snap.point.slice(),snap}
  }
  return {point}
 }
 function restore(){
  if(!gesture?.mirrors)return;
  for(const entry of gesture.mirrors){
   if(views[entry.i].map===entry.preview)views[entry.i].map=map(entry.i);
   boards[entry.i].draw()
  }
 }
 function endGesture(){
  restore();gesture=null;
  for(const [i,v] of views.entries()){
   v.trail=null;v.hover=null;
   boards[i].draw(true)
  }
 }
 function previewPin(g){
  const indices=g.type==='pin'&&ui.movePair()?[g.side,1-g.side]:[g.side];
  if(!g.mirrors)g.mirrors=indices.map(i=>{
   // Reuse the terrain, network and media. Only the displayed record
   // changes while dragging. The atomic operation runs on pointerup.
   const m=map(i),row=project.point(i,g.id),item={...row};
   const world={...m.world,places:m.world.places.map(p=>p===row?item:p)};
   const preview=Object.create(m);preview.world=world;
   views[i].map=preview;
   return {i,row,item,preview}
  });
  for(const {i,row,item} of g.mirrors){
   const mpu=map(g.side).world.milesPerUnit,scale=i===g.side?1:mpu/map(i).world.milesPerUnit;
   if(g.type==='offset')item.offset=g.to;
   else{
    item.x=row.x+(g.to[0]-g.before[0])*scale;
    item.y=row.y+(g.to[1]-g.before[1])*scale
   }
   boards[i].draw()
  }
 }
 function bind(i){
  const b=boards[i],v=views[i],el=b.overlay,pointers=new Map();
  const pan=(g,p)=>b.setView({x:g.center[0]-(p[0]-g.start[0])/b.scale,y:g.center[1]-(p[1]-g.start[1])/b.scale});
  el.addEventListener('contextmenu',e=>e.preventDefault());
  el.addEventListener('wheel',e=>{
   e.preventDefault();if(gesture)return;
   b.zoomAt(Math.exp(-Math.max(-450,Math.min(450,e.deltaY*(e.deltaMode===1?22:1)))*.0024),b.local(e))
  },{passive:false});
  function down(e){
   if(e.button>1||gesture&&gesture.side!==i)return;
   const start=b.local(e);pointers.set(e.pointerId,start);el.setPointerCapture(e.pointerId);
   if(pointers.size>=2){
    endGesture();const [a,d]=[...pointers.values()],mid=[(a[0]+d[0])/2,(a[1]+d[1])/2];
    gesture={side:i,type:'pinch',span:Math.max(1,ink.distance(a,d)),zoom:b.zoom,origin:b.world(mid)};return
   }
   const g=gesture={side:i,start,center:b.center.slice(),type:'pan',pointer:e.pointerId};
   if(space||e.button===1||S.tool==='pan'||S.tool==='measure'||S.tool==='layers')return;
   if(S.pairing){
    if(S.side!==i)return;
    if(ui.hitProposed(i,start)){
     g.type='guess';g.before=S.pairing.point;el.style.cursor='grabbing'
    }else if(AtlasBoard.inside(b.world(start),map(i).world.bounds))g.type='click';
    return
   }
   if(S.tool!=='select'&&!AtlasBoard.inside(b.world(start),map(i).world.bounds))return;
   if(S.side!==i&&['place','label','terrain'].includes(S.tool)){
    toast('Select the '+sideName(i)+' title first to draw here.');return
   }
   if(S.side!==i&&S.points.length)return;
   if(S.side!==i)setSide(i,true);
   if(S.tool==='select'){
    const selected=map().byId(S.id);
    if(selected?.shape&&ink.surfaces.includes(selected.shape.tool)){
     const j=b.handle(start);
     if(j>=0){
      g.type='shape';g.index=j;g.id=S.id;g.nodes=selected.shape.nodes.map(q=>q.slice(0,2));return
     }
    }
    const id=b.hit(start),hit=map().byId(id);
    if(!hit)return;
    if(hit.type==='feature'&&!hit.shape)return;
    g.id=id;
    if(S.id!==id)choose(id,i,false,false);
    if(hit.type==='place'){
     g.type=S.dragMode==='offset'?'offset':'pin';g.before=g.type==='offset'?(resolved()?.offset||[0,0]):xy(hit.value);
     el.style.cursor='grabbing'
    }else if(hit.type==='label'){
     g.type='text';g.before=xy(hit.value)
    }else g.type='terrain-hit'
   }else if(S.tool==='terrain'&&!ink.surfaces.includes(S.brush)){
    g.type='paint';g.trail=[target(i,start).point];v.trail=g.trail;v.hover=target(i,start);b.draw(true)
   }else if(ui.isPath()&&S.mode!=='draw'){
    const r=ui.route(i),j=r?hitHandle(i,start,r):-1;
    if(j>=0){
     S.vertex=j;g.type='bend';g.index=j;g.locked=r.locked.includes(j);g.key=r.key;refresh();
     if(g.locked)toast(S.mode==='channel'?'This junction is fixed to a surveyed line.':'This stop is fixed. Move its site with Select.');return
    }
    const hit=hitRoute(i,start);
    if(hit){
     g.type='line';g.hit=hit;g.insert=hit.key===S.route;
     if(!g.insert)ui.pickPath(hit.key,false)
    }
   }else g.type='click'
  }
 function move(e){
   const p=b.local(e),g=gesture;
   if(pointers.has(e.pointerId))pointers.set(e.pointerId,p);
   $('coords').textContent=sideName(i)+' · '+b.world(p).map(round).join(', ');
   if(!g){
    if(S.pairing){el.style.cursor=ui.hitProposed(i,p)?'grab':S.side===i?'crosshair':'grab';return}
    if(i===S.side&&(S.tool==='terrain'||S.tool==='label'||S.tool==='place'||ui.isPath()&&S.mode==='draw')){
     v.hover=target(i,p);b.draw(true);el.style.cursor='crosshair'
    }else if(S.tool==='select'){
     el.style.cursor=b.hit(p)?'move':'grab'
    }else el.style.cursor='grab';
    return
   }
   if(g.side!==i)return;
   if(g.type==='pinch'){
    if(pointers.size<2)return;
    const [a,d]=[...pointers.values()],mid=[(a[0]+d[0])/2,(a[1]+d[1])/2];
    b.zoomAt(g.zoom*ink.distance(a,d)/g.span/b.zoom,mid,g.origin);return
   }
   if(e.pointerId!==g.pointer)return;
   const delta=p.map((v,j)=>v-g.start[j]);
   if(!g.drag&&Math.hypot(...delta)<(e.pointerType==='touch'?6:3))return;
   g.drag=true;
   if(['pan','click','terrain-hit','line'].includes(g.type))pan(g,p);
   else if(g.type==='paint'){
    const q=target(i,p);
    if(ink.distance(g.trail.at(-1),q.point)*b.scale>2&&g.trail.length<12000)g.trail.push(q.point);
    v.hover=q;b.draw(true)
   }else if(g.type==='bend'){
    if(!g.locked)g.to=target(i,p).point;b.draw(true)
   }else if(g.type==='shape'){
    g.nodes[g.index]=target(i,p).point;
    v.hover={point:g.nodes[g.index]};b.draw(true)
   }else if(g.type==='guess'){
    g.to=b.clip(g.before.map((v,j)=>v+delta[j]/b.scale));b.draw(true)
   }else if(g.type==='offset'){
    g.to=g.before.map((v,j)=>round(v+delta[j]));previewPin(g)
   }else if(g.type==='pin'||g.type==='text'){
    g.to=b.clip(g.before.map((v,j)=>v+delta[j]/b.scale));
    if(g.type==='pin')previewPin(g);
    else{v.tool='label';v.labelName=map().byId(g.id).value.name;v.hover={point:g.to};b.draw(true)}
   }
  }
  function up(e,abort){
   pointers.delete(e.pointerId);
   if(el.hasPointerCapture(e.pointerId))el.releasePointerCapture(e.pointerId);
   el.style.cursor='grab';
   const g=gesture;
   if(!g||g.side!==i||g.type==='pinch'&&pointers.size)return;
   const p=b.local(e);endGesture();
   if(abort||g.type==='pinch'){updateSelection();return}
   if(g.type==='click'&&!g.drag){
    const q=target(i,p);
    if(S.tool==='place'||S.tool==='label')ui.addAt(q.point);
    else{
     if(!S.points.length||ink.distance(S.points.at(-1).point,q.point)>1e-5)S.points.push(q);
     refresh()
    }
   }else if(g.type==='guess'){
    if(g.to&&S.pairing)ui.moveProposed(g.to)
   }else if(['pin','offset'].includes(g.type)){
    if(g.to&&ink.distance(g.to,g.before)>.00001)apply(ui.moveEdit(i,g.id,g.to,g.type==='offset'));
    else{
     if(S.id!==g.id)choose(g.id,i,false,false);
     if(project.links.has(g.id)){
      const q=project.point(1-i,g.id);
      if(q)boards[1-i].setView({x:q.x,y:q.y})
     }
     if(mobile())collapse(false)
    }
   }else if(g.type==='paint'){
    const points=ink.simplify(g.trail,.85/b.scale),settings=ui.brush();
    const op=S.brush==='erase'?{type:'erase',points,radius:settings.radius,era:era()}:
     {type:'paint',tool:S.brush,points,...settings,clip:S.clip!==false};
    apply({side:i,...op})
   }else if(g.type==='text'){
    if(g.to){
     const {name,size}=map().byId(g.id).value;
     apply({type:'label',side:i,id:g.id,point:g.to,name,size:size??18})
    }else if(mobile())collapse(false)
   }else if(g.type==='shape'&&g.drag){
    apply({side:i,type:'shape',id:g.id,points:g.nodes})
   }else if(g.type==='line'&&!g.drag&&g.insert){
    const {key,i:index,point}=g.hit;
    ui.routeOp({kind:S.tool,key,action:'insert',index,point},()=>S.vertex=index)
   }else if(g.type==='bend'&&g.to){
    ui.routeOp({kind:S.tool,key:g.key,action:'move',index:g.index,point:g.to})
   }
  }
  el.onpointerdown=e=>safe(()=>down(e));
  el.onpointermove=e=>safe(()=>move(e));
  el.onpointerup=e=>safe(()=>up(e,false));
  el.onpointercancel=e=>safe(()=>up(e,true));
  el.onlostpointercapture=e=>{if(pointers.has(e.pointerId))safe(()=>up(e,true))};
  el.onpointerleave=()=>{if(!gesture){v.hover=null;b.draw(true)}};
  el.ondblclick=e=>{
   if(S.tool==='pan'||S.tool==='select'&&!b.hit(b.local(e)))b.zoomAt(1.7,b.local(e))
  };
  b.sheet.parentElement.onkeydown=e=>{
   if(['+','=','-'].includes(e.key))b.zoomAt(e.key==='-'?.8:1.25);
   const v={ArrowUp:[0,-1],ArrowDown:[0,1],ArrowLeft:[-1,0],ArrowRight:[1,0]}[e.key];
   if(v)b.setView({x:b.center[0]+v[0]*50/b.scale,y:b.center[1]+v[1]*50/b.scale})
  }
 }
 function keys(){
  window.addEventListener('keydown',e=>safe(()=>{
   if($('modal').open)return;
   const cmd=e.ctrlKey||e.metaKey,k=e.key.toLowerCase();
   if(k==='escape'){
    if(gesture){endGesture();refresh()}else{cancel();if(mobile())collapse(true)}
    return
   }
   if(gesture)return;
   if(cmd&&k==='s'){e.preventDefault();save();return}
   if(e.target.matches('input,textarea,select'))return;
   if(cmd&&(k==='z'||k==='y')){e.preventDefault();history(e.shiftKey||k==='y');return}
   if(cmd||e.altKey)return;
   if(k==='f'){e.preventDefault();find()}
   if(k==='enter'&&S.points.length){e.preventDefault();ui.finish()}
   if(k===' '&&!e.target.matches('button')){space=true;e.preventDefault()}
  }));
  window.addEventListener('keyup',e=>{if(e.key===' ')space=false});
  window.addEventListener('blur',()=>{space=false;if(gesture){endGesture();updateSelection()}});
 }
 Object.assign(ui,{overlay,bind,keys});linkedAtlas.start()
})();
