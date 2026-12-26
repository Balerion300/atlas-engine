'use strict';
(()=>{
 const {$,ui,ink,board,tool,chrome,redraw,live,amount,length,error,tell,commit,clearPath,choose,toggle,
  undo,save,help,calibrate,askDelete,copy,compact,shortcuts,rollback}=Studio;
 const {isLine,lineHit}=AtlasDraft;
 const canvas=$('drawing'),pointers=new Map();
 let drag,space=false,pinch,last;
 const dist=ink.distance,mid=(a,b)=>[(a[0]+b[0])/2,(a[1]+b[1])/2];
 function anchor(pos,bypass=false,kind=tool(),omit,node){
  const m=ui.map,raw=board.world(pos),p=board.clip(raw);
  if(!ui.snap||bypass||!AtlasBoard.inside(raw,m.world.bounds))return {point:p};
  let snap;
  if(isLine(kind)||kind==='place'){
   if(isLine(kind)){
    const hit=board.hit(pos),item=m.byId(hit);
    if(item?.type==='place'&&hit!==omit)snap={point:[item.value.x,item.value.y],place:hit,label:item.value.name}
   }
   snap??=m.snap(kind,p,12/board.scale,{omit,node,era:ui.era})
  }else if(kind==='measure'){
   const item=m.byId(board.hit(pos));
   if(item?.type==='place')snap={point:[item.value.x,item.value.y],label:item.value.name}
  }
  if(snap)return {snap,point:snap.point.slice()};
  if(ui.grid&&kind!=='measure'){
   const s=board.gridSpacing(),b=m.world.bounds;
   const q=p.map((n,i)=>b[i]+s*Math.round((n-b[i])/s));
   if(dist(q,p)*board.scale<9)return {point:board.clip(q)}
  }
  return {point:p}
 }
 function next(){
  ui.path=[];ui.trail=null;ui.hover=null;ui.finished=false;
  ui.handle=-1;ui.selected=null
 }
 function inspect(id,handle=-1){
  next();ui.tool='select';ui.page='tools';ui.selected=id;ui.handle=handle;
  ui.collapsed=!id?compact.matches:compact.matches&&!!ui.map.shapes[id]
 }
 function finish(){
  const k=tool();
  if(k==='measure'){
   if(ui.finished){calibrate();return}
   if(ui.path.length<2)return;
   ui.finished=true;ui.hover=null;redraw();return
  }
  const ps=ui.path;
  if(!ps.length)return;
  if(ps.length<AtlasDraft.min(k)){tell('Add another point to finish.',true);return}
  const ok=commit(m=>m.draw(k,ps,{smooth:ui.smooth[k],style:ui.lineStyle(k),route:ui.route[k]}),
   id=>inspect(id));
  if(ok)tell(ink.names[k]+' added. Drag a handle to reshape it.')
 }
 $('finish').onclick=finish;
 function dot(q){
  if(ui.finished)next();
  const k=tool(),ps=ui.path;
  const near=other=>other&&dist(q.point,other.point)*board.scale<6;
  if(ink.surfaces.includes(k)&&ps.length>2&&near(ps[0]))return finish();
  if(near(ps.at(-1)))return;
  ps.push(q);chrome();board.draw(true)
 }
 function trace(knots){
  const k=tool(),m=ui.map;
  if(k==='erase'){
   commit(d=>d.erase(ink.simplify(knots,2/board.scale),ui.brush.radius,ui.era),()=>{ui.hover=null});
   return
  }
  if(ink.brushes.includes(k)){
   const points=ink.simplify(knots,2/board.scale);
   commit(d=>d.add(k,points,ui.brush),()=>{ui.hover=null});
   return
  }
  if(ui.finished)next();
  const ps=ink.simplify(knots,(k==='measure'?1.5:3.3)/board.scale);
  if(ink.surfaces.includes(k)&&ps.length>3&&dist(ps[0],ps.at(-1))*board.scale<8)ps.pop();
  if(ps.length<AtlasDraft.min(k)&&!ui.path.length){tell('Draw a longer outline or click its corners.');return}
  const start=drag.first,end=drag.end;
  for(const [i,p] of ps.entries()){
   const q=i===0?start:i===ps.length-1&&end?.snap?end:{point:p};
   if(!ui.path.length||dist(q.point,ui.path.at(-1).point)>1e-5)ui.path.push(q)
  }
  if(ui.path.length>0&&m===ui.map)finish();
  chrome();board.draw(true)
 }
 function click(pos,first){
  const p=first.point,k=tool();
  if(k==='place'||k==='label'){
   const name=k==='place'?ui.placeName:ui.labelName;
   commit(m=>{
    if(k==='label')return m.addLabel(p,name);
    const id=m.addPlace(ui.stamp.kind,p,{spec:ui.stamp,name,snap:first.snap});
    m.byId(id).value.iconSize=ui.placeSize;return id
   },id=>{
    ui.placeName='';ui.labelName='';inspect(id);
    if(compact.matches)ui.collapsed=true
   });
   return
  }
  if(ink.brushes.includes(k)||k==='erase'){trace([p]);return}
  const time=performance.now();
  if(last&&time-last.time<375&&last.k===k&&dist(pos,last.pos)<7&&ui.path.length>=AtlasDraft.min(k)){
   last=null;finish();return
  }
  last={pos,time,k};dot(first)
 }
 function wheel(e){
  e.preventDefault();
  if(drag||pinch)return;
  const factor=Math.exp(-Math.max(-290,Math.min(290,e.deltaY*[1,18,320][e.deltaMode]))*(e.ctrlKey?.009:.0018));
  board.zoomAt(factor,board.local(e));
  ui.hover=null;live()
 }
 function gestureCancel(){
  if(drag?.edit&&drag.moved)rollback();
  drag=null;ui.trail=null;pinch=null;pointers.clear();last=null
 }
 ui.gestureCancel=gestureCancel;
 function down(e){
  if(e.button!==0&&e.button!==1)return;
  e.preventDefault();canvas.focus({preventScroll:true});canvas.setPointerCapture(e.pointerId);
  const pos=board.local(e),m=ui.map;
  pointers.set(e.pointerId,pos);
  if(pointers.size>=2){
   if(drag?.edit&&drag.moved)rollback();
   const [a,b]=[...pointers.values()];
   pinch={focus:board.world(mid(a,b)),span:Math.max(dist(a,b),5),zoom:board.zoom};
   drag=null;ui.trail=null;ui.hover=null;board.draw();return
  }
  const k=tool(),world=board.world(pos);
  drag={pos,world,pointer:e.pointerId};
  const pan=()=>{drag.center=board.center.slice();canvas.style.cursor='grabbing';ui.hover=null;board.draw(true)};
  if(k==='pan'||space||e.button===1)return pan();
  if(k==='reference'){
   if(!ui.ref)return pan();
   drag.ref=[ui.ref.x,ui.ref.y];return
  }
  if(k==='select'){
   const index=board.handle(pos),id=index>=0?ui.selected:board.hit(pos);
   if(!id){if(ui.selected){inspect(null);redraw()}return pan()}
   const {value,shape}=m.byId(id),same=id===ui.selected;
   if(same&&index<0&&shape&&!ink.brushes.includes(shape.tool)){
    const hit=lineHit(world,shape.nodes,value.closed);
    if(e.detail>=2||last&&last.k==='select'&&last.id===id&&performance.now()-last.time<420&&dist(last.pos,pos)<6){
     if(hit&&hit.gap<20/board.scale){
      commit(d=>d.vertex(id,hit.i,'add',board.clip(world)),()=>ui.handle=hit.i);drag=null;last=null;return
     }
    }
   }
   last={pos,id,k,time:performance.now()};
   drag.edit={id,index,origin:shape?shape.nodes[index]?.slice()||world:[value.x,value.y],
    shape:shape?structuredClone(shape):null};
   const justSelected=!same;
   if(justSelected||index!==ui.handle){
    inspect(id,index);
    if(compact.matches)ui.collapsed=true;
    redraw()
   }
   // A first drag over a continent should pan, not shift the coastline.
   if(shape&&index<0&&(justSelected||shape.nodes.some(n=>n[2]))){
    delete drag.edit;pan()
   }
   return
  }
  if(!AtlasBoard.inside(world,m.world.bounds))return pan();
  drag.first=anchor(pos,e.altKey);ui.hover=drag.first;
  if(!['place','label'].includes(k))ui.trail=[drag.first.point];
  board.draw(true)
 }
 function dragItem(pos,alt){
  const {edit:{id,index,origin,shape}}=drag;
  const world=board.world(pos),dx=world[0]-drag.world[0],dy=world[1]-drag.world[1];
  const dest=[origin[0]+dx,origin[1]+dy];
  if(shape&&index<0){
   const ps=shape.nodes.map(p=>board.clip([p[0]+dx,p[1]+dy]));
   if(shape.cuts)ui.map.shapes[id].cuts=shape.cuts.map(c=>({...c,points:c.points.map(p=>[p[0]+dx,p[1]+dy])}));
   ui.map.shapes[id].nodes=ps;ui.map.refresh(id);ui.map.sync();ui.hover=null
  }else{
   const kind=shape?.tool||ui.map.byId(id).type;
   const q=anchor(board.screen(dest),alt||!!origin[2],kind,id,origin[2]);
   ui.hover=q;
   // Changes to neighbouring lines only happen on release.
   ui.map.move(id,q.point,index)
  }
  board.draw()
 }
 function move(e){
  const pos=board.local(e);
  if(pointers.has(e.pointerId))pointers.set(e.pointerId,pos);
  if(pinch){
   if(pointers.size>=2){
    const [a,b]=[...pointers.values()];
    board.zoomAt(pinch.zoom*dist(a,b)/pinch.span/board.zoom,mid(a,b),pinch.focus)
   }
   return
  }
  if(drag){
   if(drag.pointer!==e.pointerId)return;
   if(!drag.moved&&dist(drag.pos,pos)<4)return;
   drag.moved=true;
   if(drag.center){
    board.center=drag.center.map((v,i)=>v+(drag.pos[i]-pos[i])/board.scale);board.adjust();return
   }
   if(drag.ref){
    const delta=board.world(pos).map((v,i)=>v-drag.world[i]);
    [ui.ref.x,ui.ref.y]=drag.ref.map((v,i)=>ink.round(v+delta[i]));board.draw();return
   }
   if(drag.edit){
    try{dragItem(pos,e.altKey)}catch(err){gestureCancel();error(err);redraw()}
    return
   }
  }
  if(!AtlasBoard.inside(board.world(pos),ui.map.world.bounds)&&!drag)ui.hover=null;
  else ui.hover=anchor(pos,e.altKey);
  if(drag&&ui.trail&&ui.hover){
   drag.end=ui.hover;
   if(dist(ui.trail.at(-1),ui.hover.point)*board.scale>=3)ui.trail.push(ui.hover.point)
  }
  if(ui.tool==='select'){
   const handle=board.handle(pos);
   canvas.style.cursor=handle>=0?'move':board.hit(pos)?'pointer':'grab'
  }
  live();board.draw(true)
 }
 function up(e){
  pointers.delete(e.pointerId);
  if(pinch){if(!pointers.size)pinch=null;return}
  if(!drag||drag.pointer!==e.pointerId)return;
  const pos=board.local(e),d=drag;
  try{
   if(d.center)return;
   if(d.ref){ui.panel(true);return}
   if(d.edit){
    if(d.moved){
     const {id,index,shape}=d.edit;
     if(!shape||index>=0){
      const q=ui.hover;
      if(q)commit(m=>m.move(id,q.point,index,q.snap))
     }else commit(()=>{});
     ui.hover=null
    }
    return
   }
   const trail=ui.trail;ui.trail=null;
   if(d.moved&&trail?.length){
    const end=anchor(pos,e.altKey);d.end=end;
    if(dist(trail.at(-1),end.point)*board.scale>1)trail.push(end.point);
    trace(trail)
   }else click(pos,d.moved?anchor(pos,e.altKey):d.first)
  }catch(err){rollback();error(err);redraw()}
  finally{
   drag=null;ui.trail=null;
   if(e.pointerType==='touch')ui.hover=null;
   chrome();board.draw(true)
  }
 }
 function cancel(){
  gestureCancel();ui.hover=null;redraw(true)
 }
 function keyboard(e){
  if(document.querySelector('dialog[open]'))return;
  const k=e.key.toLowerCase(),ctrl=e.ctrlKey||e.metaKey;
  if(ctrl&&k==='s'){e.preventDefault();return save()}
  if(e.target.matches('input,textarea,select,[contenteditable]'))return;
  if(ctrl){
   if(k==='z'||k==='y'){e.preventDefault();undo(k==='y'||e.shiftKey)}
   if(k==='d'&&ui.selected){e.preventDefault();copy()}
   if(k==='o'){e.preventDefault();$('open').click()}
   return
  }
  if(e.altKey)return;
  if(k===' '&&!e.target.matches('button')){space=true;e.preventDefault();canvas.style.cursor='grab';return}
  if(k==='escape'){
   if(drag)return cancel();
   if(ui.path.length)return clearPath();
   if(ui.page!=='tools')return toggle(ui.page);
   if(ui.handle>=0){ui.handle=-1;redraw(true);return}
   choose('select');return
  }
  if(k==='enter'&&ui.path.length){e.preventDefault();finish();return}
  if(k==='backspace'||k==='delete'){
   e.preventDefault();if(ui.path.length)return undo();
   if(ui.handle>=0)return commit(m=>m.vertex(ui.selected,ui.handle,'remove'),()=>ui.handle=-1);
   return askDelete()
  }
  const vector={arrowleft:[-1,0],arrowright:[1,0],arrowdown:[0,1],arrowup:[0,-1]}[k];
  if(vector){
   e.preventDefault();
   const d=vector.map(v=>v*(e.shiftKey?10:1)/board.scale),item=ui.map.byId(ui.selected);
   if(item){
    commit(m=>{
     if(item.shape&&ui.handle<0)return m.translate(ui.selected,d);
     const p=item.shape?item.shape.nodes[ui.handle]:[item.value.x,item.value.y];
     m.move(ui.selected,board.clip([p[0]+d[0],p[1]+d[1]]),ui.handle)
    })
   }else{board.center=board.center.map((v,i)=>v+42*d[i]);board.adjust()}
   return
  }
  if(k==='e'){e.preventDefault();ui.terrain='erase';choose('terrain');return}
  if(shortcuts[k]){e.preventDefault();choose(shortcuts[k]);return}
  const id={'+':'plus','=':'plus','-':'minus',home:'fit',s:'snap',g:'grid',k:'layers','/':'find','?':'help'}[k];
  if(id){e.preventDefault();$(id).click()}
 }
 canvas.addEventListener('pointerdown',down);canvas.addEventListener('pointermove',move);
 canvas.addEventListener('pointerup',up);canvas.addEventListener('pointercancel',cancel);
 canvas.addEventListener('pointerleave',()=>{if(!drag){ui.hover=null;live();board.draw(true)}});
 canvas.addEventListener('wheel',wheel,{passive:false});
 canvas.addEventListener('contextmenu',e=>{e.preventDefault();if(ui.path.length)undo()});
 window.addEventListener('keydown',keyboard);window.addEventListener('keyup',e=>{if(e.code==='Space'){space=false;chrome()}});
 window.addEventListener('blur',()=>{space=false;if(drag)cancel()});
})();
