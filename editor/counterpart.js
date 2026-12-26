'use strict';
// A pending counterpart exists only in this view. The proposal and reader
// acquire the ordinary, explicit pair operation on confirmation.
(()=>{
 const {$,config,project,state:S,boards,views,ui,ink,xy,round,mobile,collapse,node,append,row,msg,block,label,field,btn,
  setHint,safe,map,era,sideName,refresh,apply,cancel}=linkedAtlas;
 const G=AtlasRegistration;
 const sharedDate=(from,id)=>{
  const p=project.point(from,id),other=1-from;
  return [era(from),era(other),...map(other).world.eras].find(date=>
   map(from).world.eras.includes(date)&&map(other).world.eras.includes(date)&&G.site(p,date))
 };
 const title=(i,date)=>map(i).world.eraNames?.[date]||date;
 const distance=(i,d)=>{
  const unit=map(i).world.milesPerUnit;
  return Number((unit?d*unit:d).toFixed(1))+(unit?' mi':' units')
 };
 const adjusted=q=>q.point&&q.prediction.point&&G.distance(q.point,q.prediction.point)>1e-7;
 function review(q){
  q.notes=AtlasBanks.review(project,q.from,q.era,q.source,q.prediction,q.point);
  q.box=null
 }
 function centre(q,initial=false){
  if(!q.point)return;
  const [x,y]=q.point,i=1-q.from,b=boards[i];
  const z=config.focus?.zoom?.[i]||map(i).world.placeZoom||3;
  b.setView({x,y,zoom:initial?Math.max(z,Math.min(b.zoom,z*2)):b.zoom})
 }
 function propose(from,id,automatic=false){
  const to=1-from,date=sharedDate(from,id);
  if(!date||!project.point(from,id)||project.point(to,id)||map(to).ids.has(id))return false;
  const p=project.resolve(from,id,date),source=xy(p);
  const anchors=G.survey(project,from,date,id),prediction=G.predict(anchors,source,{bounds:map(to).world.bounds});
  if(automatic&&!prediction.point)return false;
  const q={id,name:p.name,source,from,era:date,oldDate:era(to),oldView:boards[to].getView(),
   icon:map(to).art.symbols[p.icon]||map(from).art.symbols[p.icon],prediction,point:prediction.point?.slice()};
  review(q);
  S.pairing=q;S.side=to;S.tool='place';S.newName=p.name;S.newKey=null;S.newArt=null;S.newDate=date;
  S.mode='edit';S.points=[];S.route=null;S.open=null;views[to].era=date;
  centre(q,true);collapse(mobile());
  return true
 }
 function dropPair(){
  const q=S.pairing;if(!q)return;
  const to=1-q.from;
  S.side=q.from;views[to].era=q.oldDate;boards[to].setView(q.oldView);
  S.pairing=null;S.newName='';S.newDate='*';S.tool='select';S.open=null
 }
 function move(point,focus=false){
  const q=S.pairing;
  if(!q)return;
  if(!point.every(Number.isFinite)||!AtlasBoard.inside(point,map().world.bounds))throw Error('Choose a position within the chart.');
  q.point=point.slice();review(q);if(focus)centre(q);
  refresh()
 }
 function accept(){
  const q=S.pairing;
  if(!q?.point)return;
  // Never commit a position different from the one visible on the chart.
  // If the user typed a correction, let them check its ground warnings.
  const typed=q.readFields?.();
  if(typed&&typed.some((v,i)=>v!==q.point[i])){
   move(typed,true);
   linkedAtlas.toast('Pin adjusted. Check its position and choose Place here again.');
   return
  }
  const {prediction,id,era:date,point}=q;
  const reason=prediction.point?(adjusted(q)?'Adjusted from '+prediction.point.map(round).join(', ')+'. ':'Accepted estimate. ')+
   'Based on '+prediction.count+' distinct shared landmarks.':'Placed manually.';
  apply({type:'pair',id,side:1-q.from,era:date,point,reason},()=>{
   S.pairing=null;S.side=q.from;S.tool='select';S.dragMode='move';S.newName='';S.newDate='*';S.open=null;
  })
 }
 function details(){
  const q=S.pairing,target=1-q.from,p=q.prediction;
  const phase=adjusted(q)?'Adjusted position':p.point?'Suggested position':'Manual placement';
  const header=block(node('span','pill',phase),node('h1','',q.name),msg(sideName(target)+' · '+title(target,q.era),'subtitle'));
  if(q.era!==era(q.from))header.append(msg('The link will use '+title(target,q.era)+', a date shared by both maps.','reading'));
  const elements=[header];
  const hint=q.point?'Drag the pin or click to adjust it. Confirm the position to link both maps.':'Click the target chart to set a position.';
  if(!q.point)header.append(msg(p.reason,'reading warning'));
  const actions=row(btn('Place here',accept,'primary','check'),btn('Skip',cancel,'border'));
  actions.classList.add('pair-actions');actions.firstChild.disabled=!q.point;
  const prompt=block(msg(hint,''));
  if(q.notes.length)prompt.append(...q.notes.map(t=>msg(t.text,'reading warning')));
  prompt.append(actions,msg('Skip keeps the site on '+sideName(q.from)+' only.'));
  elements.push(prompt);
  if(q.point){
   const display=q.point.map(v=>Number(v.toFixed(3)));
   const fields=display.map((v,j)=>field((j?'Y':'X')+' of proposed pin',v,'number'));
   q.readFields=()=>fields.map((f,j)=>f.valueAsNumber===display[j]?q.point[j]:f.valueAsNumber);
   const update=btn('Adjust',()=>move(q.readFields(),true),'border');
   const controls=row(label('X',fields[0]),label('Y',fields[1]),update);controls.classList.add('pin-inputs');
   for(const f of fields)f.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();update.click()}};
   const align=btn('Centre pin',()=>{centre(q);if(mobile())collapse(true)},'border','find');
   const buttons=row(align);
   if(adjusted(q))buttons.append(btn('Reset estimate',()=>move(p.point,true),'border','undo'));
   elements.push(block(controls,buttons))
  }
  if(p.point){
   const closest=p.nearest[0],stats=block(node('h3','','Nearby landmarks'));
   const best=append(node('div','reading'),node('strong','',closest.name||closest.id),node('small','',distance(q.from,closest.distance)+' away on '+sideName(q.from)));
   stats.append(best);
   if(p.typical!=null)stats.append(msg('Median miss · '+distance(target,p.typical)+' across '+p.checks+' nearby tests',''));
   else stats.append(msg('Too few comparable points to estimate a typical error.'));
   const why=append(node('details'),node('summary','','How this was estimated'),
    msg('The editor aligned '+p.count+' distinct shared positions, giving more weight to nearby sites. The closest are '+p.nearest.map(r=>r.name||r.id).join(', ')+'.'));
   if(p.typical!=null)why.append(msg('Each nearby test hides that site and any landmark closer to it than your nearest match. Individual misses can be larger.'));
   stats.append(why);elements.push(stats)
  }
  setHint(!q.point?'Click to choose the other pin.':phase+' · Drag or click to adjust.');
  $('pinWarning').textContent=q.notes.map(t=>t.text).join(' ');
  $('strip').classList.toggle('caution',!!q.notes.length);
  $('usePin').disabled=!q.point;
  $('pinDetails').setAttribute('aria-label','Placement details');
  return elements
 }
 // The marker is drawn in screen pixels so it stays legible at any zoom.
 function paint(i,c,drag){
  const q=S.pairing;if(!q||i!==1-q.from||!q.point)return;
  const b=boards[i],p=drag||q.point,[x,y]=b.screen(p);
  const old=q.prediction.point,change=old&&G.distance(old,p)>1e-7;
  const tone=q.notes.length?'#894212':'#134f4f',light='#fff9df';
  const mark=AtlasBoard.picture(q.icon),size=Math.min(87,b.h*.27,b.w*.23);
  const box=AtlasKit.renderer.symbolBox(mark||{},size,x,y-9,[.5,1]);
  q.box=box;
  if(change){
   const [u,v]=b.screen(old);
   c.beginPath();c.moveTo(u,v);c.lineTo(x,y);c.lineWidth=2;c.strokeStyle=tone;
   c.setLineDash([4,3]);c.stroke();c.setLineDash([]);
   c.beginPath();c.arc(u,v,4,0,Math.PI*2);c.fillStyle=light;c.fill();c.stroke()
  }
  if(x<-size||x>b.w+size||y< -40||y>b.h+size)return;
  if(mark){
   c.save();c.globalAlpha=.66;c.shadowColor=light;c.shadowBlur=5;
   b.picture(c,mark,box);c.restore()
  }
  c.beginPath();c.arc(x,y,13,0,Math.PI*2);c.strokeStyle=light;c.lineWidth=4;c.stroke();
  c.strokeStyle=tone;c.setLineDash([4,3]);c.lineWidth=2.5;c.stroke();c.setLineDash([]);
  c.beginPath();c.arc(x,y,5,0,Math.PI*2);c.lineWidth=2;c.fillStyle='#ffce68';c.fill();c.stroke();
  const caption=change?'Adjusted':old?'Suggested':'Proposed';
  c.font='600 12px system-ui';c.textBaseline='middle';c.textAlign='center';
  const width=c.measureText(caption).width+18,u=Math.max(2,Math.min(b.w-width-2,x-width/2));
  const top=y+42>b.h?Math.max(3,box[1]-27):y+17;
  c.beginPath();c.roundRect(u,top,width,22,6);c.fillStyle=tone;c.fill();c.strokeStyle=light;c.lineWidth=1.5;c.stroke();
  c.fillStyle=light;c.fillText(caption,u+width/2,top+11)
 }
 function hit(i,p){
  const q=S.pairing;
  return !!(q?.point&&i===1-q.from&&(ink.distance(p,boards[i].screen(q.point))<18||q.box&&AtlasBoard.inside(p,q.box,4)))
 }
 $('usePin').onclick=()=>safe(accept);
 $('pinDetails').onclick=()=>collapse(false);
 Object.assign(ui,{propose,dropPair,sharedDate,pairDetails:details,centreProposed:()=>centre(S.pairing),moveProposed:move,paintProposed:paint,hitProposed:hit})
})();
