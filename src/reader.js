// Distribution shell. Each volume supplies a world register and an independent style.
// All editorial strings are text. The catalog and JS bundles are trusted build inputs.
(()=>{
'use strict';
const $=id=>document.getElementById(id);
const query=new URLSearchParams(location.search);
const catalog=window.atlasCatalog;
const current=catalog.maps.find(m=>m.id===query.get('map'))||catalog.maps[0];
const element=(tag,text,cl='')=>{
 const el=document.createElement(tag);if(text!=null)el.textContent=text;if(cl)el.className=cl;return el
};
const append=(p,tag,text,cl)=>{const n=element(tag,text,cl);p.append(n);return n};
function button(p,text,fn,primary=false){
 const el=append(p,'button',text,'choice'+(primary?' primary':''));el.type='button';el.onclick=fn;return el
}
const load=src=>new Promise((resolve,reject)=>{
 const el=document.createElement('script');el.src=src;el.onload=resolve;
 el.onerror=()=>reject(Error('Could not load '+src));document.head.append(el)
});
function link(host,title,url){
 if(!url)return;
 const addr=new URL(url,location.href);
 if(!['http:','https:','file:'].includes(addr.protocol)||addr.protocol==='file:'&&location.protocol!=='file:')return;
 const a=append(host,'a',title+' ↗','source');
 a.href=addr.href;a.rel='noopener noreferrer';a.target='_blank'
}
const fold=t=>String(t||'').normalize('NFD').toLowerCase().replace(/[^a-z0-9]/g,'');
const compact=()=>innerWidth<=640;
const readBool=k=>query.get(k)!=='0';
let task;
function flash(text,sticky=false){
 clearTimeout(task);$('badge').textContent=text;$('badge').hidden=false;
 if(!sticky)task=setTimeout(()=>$('badge').hidden=true,3200)
}
function maps(){
 for(const v of catalog.maps)$('volume').add(new Option(v.name,v.id));
 $('volumeLabel').hidden=catalog.maps.length<=1;
 $('volume').value=current.id;
}
function open(world,art){
 const adapter=combinePacks(world,art);
 // Only explicit volume switches resume a draft. Copied links and a fresh
 // visit always open the requested view without importing someone else's trip.
 const sessionKey=id=>'atlas.view.v1.'+location.pathname+'.'+id;
 let saved;
 if(query.get('resume')==='1'){
  try{
   const state=JSON.parse(sessionStorage.getItem(sessionKey(current.id)));
   if(state?.version===world.version){
    saved=state;
    for(const [key,value] of new URLSearchParams(state.view)){
     if((key==='place'||key==='v')&&query.has('place'))continue;
     if(!query.has(key))query.set(key,value)
    }
   }
  }catch{}
 }
 let era=world.eras.includes(query.get('era'))?query.get('era'):world.defaultEra;
 let renderer,planner,active='',selected=null,scene,index,trip,connections=false,theme=art.theme||{},visible={};
 const flagKeys=['showIcons','showLabels','showPins','showShields','autoIcons'];
 const flags=Object.fromEntries(flagKeys.map(k=>[k,query.has(k)?readBool(k):theme[k]!==false]));
 const dates=world.eraNames||{},panels=['place','about','options','travel','layers'];
 const titles={place:'Gazetteer',about:'Atlas guide',layers:'Map layers',travel:'Plan a journey',options:'Tools & sources'};
 const hidden=new Set((query.get('hide')||'').split(','));
 const extra=new Set((query.get('show')||'').split(','));
 const fields=adapter.layers,groups=world.groups||[];
 for(const g of [...fields,...groups])visible[g.id]=extra.has(g.id)||(!hidden.has(g.id)&&g.visible!==false);
 const onMap=(p)=>!p.layer||visible[p.layer]!==false;
 function navigate(target){
  const next=new URL(target,location.href);
  if(next.pathname===location.pathname&&next.origin===location.origin&&catalog.maps.some(m=>m.id===next.searchParams.get('map'))){
   try{
    const state={version:world.version,view:new URL(url()).search,travel:active==='travel',draft:planner.draft()};
    sessionStorage.setItem(sessionKey(current.id),JSON.stringify(state));
    next.searchParams.set('resume','1')
   }catch{
    if(planner.trip.stops.length&&!confirm('This journey cannot be kept when switching maps. Leave without keeping this draft?')){
     $('volume').value=current.id;return
    }
   }
  }
  location.href=next.href
 }
 $('volume').onchange=()=>navigate('?map='+encodeURIComponent($('volume').value));
 function prepare(){
  const sites=[];
  for(const id of adapter.ids){
   const q=adapter.resolve(id,era);if(!q)continue;
   const p={...q,...q.dates?.[era]};
   p.aliases=[...new Set([...(p.aliases||[]),q.name,...Object.values(q.dates||{}).map(d=>d?.name)].filter(Boolean))];
   if(art.shields?.[id])p.shield=art.shields[id][era];
   if(art.sizes?.[q.symbol])p.iconSize=art.sizes[q.symbol];
   if(art.sizes?.[id])p.iconSize=art.sizes[id];
   sites.push(p)
  }
  const missing=world.places.filter(p=>p.available&&!p.available.includes(era)).map(p=>({
   id:p.id,name:p.name,unplaced:true,kind:'Unavailable',description:'This entry is unavailable for '+(dates[era]||era)+'.',
   alternate:p.available[0]
  }));
  const labels=world.labels||[];
  const items=fields.flatMap(l=>l.features?.filter(f=>f.id&&f.name)||[]);
  index=new Map([...sites,...labels,...items,...(world.notes||[]),...missing].filter(r=>r.id).map(r=>[r.id,r]));
  scene={bounds:world.bounds,tiles:art.tiles,layers:fields,style:{...theme,...flags},places:sites.filter(onMap),labels:labels.filter(onMap),symbols:art.symbols};
  const shortcuts=$('shortcuts');shortcuts.replaceChildren();
  for(const [region,id] of world.highlights||[]){
   const area=world.views.find(a=>a.id===region),item=index.get(id);
   if(!area||!item)continue;
   const b=button(shortcuts,'',()=>stepView(region)),icon=art.symbols?.[item.symbol]?.url;
   if(icon){const img=append(b,'img');img.src=icon;img.alt=''}
   append(b,'span',area.name)
  }
 }
 function display(next){
  if(connections){connections=false;renderTrip(trip)}
  active=next;
  for(const id of panels)$(id).hidden=id!==next;
  $('section').textContent=titles[next]||'';
  $('drawer').hidden=!next;$('drawer').scrollTop=0;
  document.querySelectorAll('[data-panel]').forEach(n=>n.setAttribute('aria-expanded',String(n.dataset.panel===next)));
  if(next!=='place'){selected=null;renderer.setSelection(null)}
  refreshDrawing();updateScale(renderer.getView())
 }
 function refreshDrawing(){
  renderer.setDrawing(active==='travel'&&planner?.mode==='draw',points=>planner.draw(points))
 }
 function boundsOf(points){
  let x=Infinity,y=Infinity,x2=-Infinity,y2=-Infinity;
  for(const [a,b] of points){x=Math.min(x,a);y=Math.min(y,b);x2=Math.max(x2,a);y2=Math.max(y2,b)}
  return [x,y,Math.max(1,x2-x),Math.max(1,y2-y)]
 }
 // Leave the drawer, zoom controls and scale outside the fitted content.
 // Use layout offsets so the drawer's entrance animation does not move it.
 const frameMinZoom=.15;
 function windowBox(v){
  const drawer=$('drawer'),bottom=compact(),busy=!drawer.hidden;
  const left=busy&&!bottom?drawer.offsetLeft+drawer.offsetWidth+10:0;
  const right=v.width-($('corner').offsetWidth?$('corner').offsetWidth+30:0);
  const end=busy&&bottom?drawer.offsetTop: v.height-($('measure').offsetHeight?$('measure').offsetHeight+30:24);
  return {left,right,end,width:right-left,x:(left+right)/2,y:end/2}
 }
 function fit(b=world.bounds,framed=false,animate=true){
  if(!framed){renderer.fit(b,12,animate);return}
  const v=renderer.getView(),room=windowBox(v);
  const pad=Math.min(48,room.width*.14,room.end*.14);
  const unit=Math.min(Math.max(1,room.width-2*pad)/b[2],Math.max(1,room.end-2*pad)/b[3]);
  const zoom=Math.max(frameMinZoom,Math.min(theme.maxZoom||180,v.zoom*unit/v.pixelsPerUnit));
  const k=v.pixelsPerUnit*zoom/v.zoom;
  renderer.setView({x:b[0]+b[2]/2+(v.width/2-room.x)/k,y:b[1]+b[3]/2+(v.height/2-room.y)/k,zoom},animate)
 }
 function center(p,target,animate=true){
  const v=renderer.getView(),k=v.pixelsPerUnit*target/v.zoom,room=windowBox(v);
  renderer.setView({x:p.x+(v.width/2-room.x)/k,y:p.y+(v.height/2-room.y-Math.min(18,room.end*.1))/k,zoom:target},animate)
 }
 function reveal(p){
  if(selected!==p.id||p.unplaced||!Number.isFinite(p.x))return;
  const v=renderer.getView(),room=windowBox(v),pos=renderer.worldToScreen(p.x,p.y);
  if(pos.x<room.left+14||pos.x>room.right-14||pos.y<14||pos.y>room.end-14)center(p,v.zoom,false)
 }
 function stepView(region){
  $('region').value=region||'';
  const b=world.views?.find(v=>v.id===region)?.bounds;
  if(active!=='travel')display('');
  fit(b||world.bounds,active==='travel'&&!!b)
 }
 function changeEra(y,fromTrip=false){
  const unavailable=index.get(selected)?.alternate;
  era=y;$('era').value=era;prepare();
  if(!fromTrip)planner.setEra(era);
  renderer.setScene(scene);renderer.setLayers(visible);
  if(selected&&index.has(selected))inspect(selected,!!unavailable);
  else if(active==='place'){display('');flash('This place is unavailable at the selected date.')}
  if($('search').value)find()
 }
 function renderTrip(t){
  trip=t;
  if(!t?.valid){renderer.setRoute([]);return}
  const colors={sea:'#0e527c',road:'#b62b1d',river:'#632e9c',direct:'#8b382c',draw:'#aa2d26'};
  const lines=t.legs.flatMap(leg=>leg.lines.map(points=>({points,color:colors[leg.mode],width:3,dash:leg.mode==='direct'?[6,3]:[]})));
  renderer.setRoute(lines)
 }
 function frameTrip(t){
  const points=[...t.stops.map(r=>r.point),...t.legs.flatMap(l=>l.lines.flat())];
  if(points.length<=1){if(points.length)center({x:points[0][0],y:points[0][1]},Math.max(4,renderer.getView().zoom));return}
  fit(boundsOf(points),true)
 }
 function instruct(e){
  const root=$('about');root.replaceChildren();
  append(root,'h2',world.name);
  for(const t of world.about||[])append(root,'p',t);
  if(world.views?.length){
   append(root,'h3','Regional views');
   for(const v of world.views)button(root,v.name,()=>stepView(v.id))
  }
  for(const [text,href] of world.links||[])link(root,text,href);
  for(const text of world.credits||[])append(root,'p',text,'note');
  display('about')
 }
 function compare(p){
  const picker=$('periods');picker.replaceChildren();$('compareName').textContent=p.name+' · Through time';
  for(let i=0;i<2;i++){
   const box=append(picker,'section'),select=append(box,'select');
   select.setAttribute('aria-label',i?'Second period':'First period');
   for(const period of p.history){
    const repeated=p.history.some(q=>q!==period&&q.date===period.date);
    select.add(new Option(repeated?period.date+' · '+(period.phase||period.title||period.id):period.date,period.id))
   }
   const img=append(box,'img'),title=append(box,'h3'),note=append(box,'p'),sources=append(box,'div');
   select.selectedIndex=i?p.history.length-1:0;
   select.onchange=()=>{
    const r=p.history[select.selectedIndex];
    img.src=r.file;img.alt=r.title;title.textContent=r.title;note.textContent=r.note;
    sources.replaceChildren();for(const [text,u] of r.sources||[])link(sources,text,u)
   };select.onchange()
  }
  $('compare').showModal()
 }
 function inspect(id,move=true){
  const p=index.get(id);
  if(!p){display('');return}
  const box=$('place');box.replaceChildren();selected=id;
  renderer.setSelection(id);
  const drawing=art.symbols?.[p.symbol];
  const shield=art.symbols?.[p.shield]?.url,icon=art.symbols?.[drawing?.detail?.symbol]?.url||drawing?.url;
  if(shield){const im=append(box,'img',null,'shield');im.src=shield;im.alt=p.holder||'Heraldry'}
  append(box,'h2',p.name);
  append(box,'p',[p.kind,p.region,dates[era]].filter(Boolean).join(' · '),'meta');
  if(icon&&p.symbol!=='dot'&&p.preview!==false){
   const im=append(box,'img',null,'artwork');if(!move)im.onload=()=>reveal(p);im.src=icon;im.alt=p.name
  }
  if(p.holder)append(box,'h3',p.holder);
  for(const text of [p.description,p.note,p.status])if(text)append(box,'p',text);
  if(p.alternate)button(box,'View in '+(dates[p.alternate]||p.alternate),()=>changeEra(p.alternate),true);
  if(p.related?.some(([,ref])=>index.has(ref))){
   const more=append(box,'details');append(more,'summary','Local places');
   for(const [name,ref] of p.related)if(index.has(ref))button(more,name,()=>inspect(ref))
  }
  if(p.history?.length){
   if(world.historyWarning)append(box,'p',world.historyWarning,'note');
   button(box,'Compare historical views',()=>compare(p),true)
  }
  if(p.relations?.length){
   const list=append(box,'details');append(list,'summary','Allegiances');
   const origin=index.get(p.relationOrigin)||p;
   if(origin!==p){
    append(list,'p','House connections from '+origin.name+'.','note');
    button(list,'View '+origin.name,()=>inspect(origin.id))
   }
   const members=p.relations.map(([,dest])=>index.get(dest)).filter(q=>q&&Number.isFinite(q.x)&&q.id!==origin.id);
   if(members.length){
    const show=button(list,'Show links on map',()=>{
     connections=!connections;
     show.textContent=connections?'Hide links':'Show links on map';
     if(!connections){renderTrip(trip);return}
     const pts=members.map(q=>[q.x,q.y]),start=[origin.x,origin.y];
     renderer.setRoute(pts.map(end=>({points:[start,end],color:'#69255d',dash:[4,5],width:2.5})));
     fit(boundsOf([start,...pts]),true);
     flash('Dashed lines show allegiances between mapped seats.')
    });
   }
   for(const [text,dest] of p.relations)if(index.has(dest))button(list,text,()=>inspect(dest));else append(list,'p',text)
  }
  if(p.confidence)append(box,'p',p.confidence,'note');
  if(p.target)button(box,p.target.title,()=>navigate(p.target.link),true);
  if(scene.places.some(q=>q.id===id)&&p.route!==false)button(box,'Add to journey',()=>{
   display('travel');if(planner.add(id))frameTrip(planner.trip)
  });
  const links=[...(p.links||[]),...(p.sources||[])];for(const [name,url] of links)link(box,name,url);
  if(world.evidence&&!links.length)link(box,'Sources and methods',world.evidence);
  button(box,'Copy view link',share);
  display('place');
  if(!move)reveal(p);
  if(move&&!p.unplaced){
   $('region').value='';
   if(p.bounds)fit(p.bounds,true);
   else if(Number.isFinite(p.x)){
    const v=renderer.getView();
    center(p,Math.max(v.zoom,p.zoom||world.placeZoom||6,p.minZoom||1))
   }
  }
 }
 function updateScale(v){
  const nav=$('shortcuts'),[left,top,w,h]=world.bounds;
  const side=(v.width-w*v.pixelsPerUnit)/2,end=(v.height-h*v.pixelsPerUnit)/2;
  const vertical=end>159&&v.width>=320;
  nav.hidden=!!active||!nav.childElementCount||v.zoom>1.015||Math.abs(v.x-left-w/2)>1||Math.abs(v.y-top-h/2)>1||
   (!vertical&&(side<195||v.height<470));
  if(!nav.hidden){
   nav.className=vertical?'rows':'columns';
   nav.style.setProperty('--room',Math.floor(vertical?end:side)+'px')
  }
  const ratio=world.milesPerUnit||1,max=v.width<520?83:137;
  const raw=max*ratio/v.pixelsPerUnit,base=10**Math.floor(Math.log10(raw));
  const size=([5,2,1].find(n=>n*base<=raw)||1)*base;
  $('bar').style.width=size*v.pixelsPerUnit/ratio+'px';
  $('unit').textContent=(world.approximate?'≈ ':'')+Number(size.toPrecision(4)).toLocaleString('en-US',{maximumFractionDigits:4})+(world.milesPerUnit?' mi':' units');
 }
 function drawStops(ctx,v,screen){
  if(!trip?.valid||connections)return;
  ctx.font='bold 12px system-ui';ctx.textAlign='center';ctx.textBaseline='middle';
  let i=0;
  for(const s of trip.stops){
   const {x,y}=screen(...s.point);ctx.fillStyle='#192e36';ctx.strokeStyle='#ffedbe';ctx.lineWidth=2;
   ctx.beginPath();ctx.arc(x,y,11,0,Math.PI*2);ctx.fill();ctx.stroke();ctx.fillStyle='#ffedbe';ctx.fillText(String(++i),x,y)
  }
 }
 function point({id,x,y}){
  if(active!=='travel')return false;
  const tolerance=16/renderer.getView().pixelsPerUnit;
  const p=scene.places.find(item=>item.id===id);
  if(planner.mode!=='draw')planner.add(p&&p.route!==false?id:[x,y],tolerance);
  return true
 }
 function switches(){
  const box=$('layers');box.replaceChildren();
  const section=t=>append(box,'div',t,'groupTitle');
  function row(title,on,fn){const l=append(box,'label',title,'switch'),input=append(l,'input');input.type='checkbox';input.checked=on;input.onchange=()=>fn(input.checked)}
  section('Lettering & symbols');
  const labels={showLabels:'Names',showIcons:'Illustrations',showShields:'Heraldry',showPins:'Map pins',autoIcons:'Reveal art as you zoom'};
  for(const key of flagKeys){
   if(key==='showShields'&&!art.shields)continue;
   row(labels[key],flags[key],value=>{flags[key]=value;renderer.setStyle(flags)})
  }
  const controls=[...groups,...fields.filter(g=>g.control!==false)];
  if(controls.length)section('Geography');
  for(const group of controls)row(group.name||group.id,visible[group.id],value=>{
   visible[group.id]=value;
   if(groups.includes(group)){prepare();renderer.setScene(scene)}
   renderer.setLayers(visible)
  });
  if(world.layerNote)append(box,'p',world.layerNote,'note');
  button(box,'Restore defaults',()=>{
   for(const k of flagKeys)flags[k]=theme[k]!==false;
   for(const g of controls)visible[g.id]=g.visible!==false;
   prepare();renderer.setScene(scene);renderer.setLayers(visible);switches()
  })
 }
 function find(){
  const key=fold($('search').value),box=$('matches');box.replaceChildren();box.hidden=!key;if(!key)return;
  const rows=[];
  for(const p of index.values()){
   const names=[p.name,p.holder,...(p.aliases||[])].filter(Boolean).map(fold);
   const score=names[0]===key?0:names.includes(key)?1:names.some(n=>n.startsWith(key))?2:names.some(n=>n.includes(key))?3:4;
   if(score<4)rows.push({p,score})
  }
  if(key.length>=2)for(const m of catalog.maps){
   if(m.id===current.id)continue;
   for(const [id,name,kind,aliases] of m.search||[]){
    const names=[name,...aliases].map(fold);
    const score=names[0]===key?1.1:names.includes(key)?1.25:names.some(n=>n.startsWith(key))?2.25:names.some(n=>n.includes(key))?3.25:4;
    if(score<4)rows.push({p:{name,id,kind},score,m})
   }
  }
  rows.sort((a,b)=>a.score-b.score||(a.p.rank||3)-(b.p.rank||3)||a.p.name.localeCompare(b.p.name));
  for(const {p,m} of rows.slice(0,40)){
   const row=append(box,'button',p.name);
   append(row,'small',m?m.name+' ↗':p.alternate?'Other date':p.unplaced?'Notes only':p.kind||'Map');
   row.onclick=()=>{
    resetSearch();
    if(m){navigate('?map='+encodeURIComponent(m.id)+'&place='+encodeURIComponent(p.id));return}
    inspect(p.id)
   }
  }
  if(!rows.length)append(box,'span','No entry in this map.','noResult')
 }
 function resetSearch(){
  $('search').value='';$('search').blur();$('matches').hidden=true;$('matches').replaceChildren()
 }
 function url(){
  const address=new URL(location.href);address.search='';address.hash='';
  const q=address.searchParams,v=renderer.getView();
  q.set('map',current.id);q.set('era',era);q.set('v',[v.x,v.y,v.zoom].map(n=>n.toFixed(5)).join(','));
  if(selected)q.set('place',selected);
  for(const k of flagKeys)if(flags[k]!== (theme[k]!==false))q.set(k,flags[k]?'1':'0');
  for(const [name,on] of [['hide',false],['show',true]]){
   const list=[...fields,...groups].filter(g=>visible[g.id]===on&&(g.visible!==false)!==on);
   if(list.length)q.set(name,list.map(g=>g.id).join(','))
  }
  return address.href
 }
 async function share(){
  const s=url();
  try{await navigator.clipboard.writeText(s);flash(location.protocol==='file:'?'View copied for this local atlas.':'View link copied.')}
  catch{
   const i=$('copy').querySelector('input');i.value=s;$('copy').showModal();i.select()
  }
 }
 function printMap(t){
  $('printDetail').textContent=world.name+' · '+(dates[era]||era)+'\n'+(t?.valid&&t.legs.length?AtlasTravel.text(t)+'\n':'')+(world.imprint||'');
  window.print()
 }
 function present(on){
  document.body.classList.toggle('present',on);$('leave').hidden=!on;display('');renderer.resize();$('chart').focus()
 }
 function tools(){
  const box=$('options');
  button(box,'Copy view link',share,true);
  button(box,'Presentation mode',()=>present(true));
  button(box,'Print map / PDF',()=>printMap(trip));
  button(box,'Map sources and guide',instruct);
  for(const [text,u] of world.links||[])link(box,text,u);
  if(world.correction!==false){
   const d=append(box,'details');append(d,'summary','Suggest a correction');
   const field=append(d,'textarea',null,'atlasField');field.rows=4;field.maxLength=2800;field.placeholder='Change and supporting reference';field.setAttribute('aria-label',field.placeholder);
   button(d,'Save report',()=>{
    if(!field.value.trim())return field.focus();
    const loc=new URL(url());
    const report=[world.name,dates[era]||era,location.protocol==='file:'?'index.html'+loc.search:loc.href,field.value].join('\n');
    const a=element('a');a.href=URL.createObjectURL(new Blob([report],{type:'text/plain;charset=utf-8'}));a.download='atlas-note.txt';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),10000)
   });
   append(d,'p','The file includes this view. Nothing is sent to the editors automatically.','note')
  }
 }
 $('heading').textContent=world.name;document.title=world.name+' · '+catalog.title;
 $('series').textContent=catalog.title;
 $('region').add(new Option('All regions',''));
 for(const v of world.views||[])$('region').add(new Option(v.name,v.id));
 $('region').onchange=()=>stepView($('region').value);
 for(const e of world.eras)$('era').add(new Option(dates[e]||e,e));
 $('era').value=era;$('era').onchange=()=>changeEra($('era').value);$('dateLabel').hidden=world.eras.length===1;
 $('title').onclick=$('credit').onclick=instruct;
 $('fit').onclick=()=>stepView('');
 $('plus').onclick=()=>renderer.zoomAt(1.55,undefined,undefined,true);
 $('minus').onclick=()=>renderer.zoomAt(1/1.55,undefined,undefined,true);
 $('leave').onclick=()=>present(false);
 $('close').onclick=()=>display('');
 $('hideComparison').onclick=()=>$('compare').close();
 for(const b of document.querySelectorAll('[data-panel]'))b.onclick=()=>display(active===b.dataset.panel?'':b.dataset.panel);
 $('search').oninput=find;
 $('search').onkeydown=$('matches').onkeydown=e=>{
  const first=$('matches').querySelector('button');
  if(e.key==='Escape'){e.stopPropagation();resetSearch();return}
  if(!first)return;
  if(e.key==='Enter'&&e.target===$('search'))first.click();
  if(['ArrowDown','ArrowUp'].includes(e.key)){
   e.preventDefault();
   const dest=e.key==='ArrowDown'?(e.target===$('search')?first:e.target.nextElementSibling):e.target.previousElementSibling;
   (dest?.tagName==='BUTTON'?dest:$('search')).focus()
  }
 };
 document.addEventListener('pointerdown',e=>{if(!e.target.closest('.finder'))resetSearch()});
 document.addEventListener('keydown',e=>{
  if(e.defaultPrevented||e.metaKey||e.altKey||e.ctrlKey||document.querySelector('dialog[open]'))return;
  if(e.key==='Escape'){
   if(document.body.classList.contains('present'))present(false);else display('')
  }
  if(e.target.matches('input,select,textarea,button'))return;
  if(e.key==='/'){e.preventDefault();$('search').focus()}
  if(e.key.toLowerCase()==='p')present(!document.body.classList.contains('present'))
 });
 prepare();
 renderer=AtlasRenderer.create($('chart'),scene,{frameMinZoom,onView:updateScale,onPoint:point,onPaint:drawStops,
  onSelect:id=>{if(!document.body.classList.contains('present'))inspect(id,true)},
  onHover:id=>{$('chart').title=index.get(id)?.name||''}
 });
 renderer.setLayers(visible);
 planner=AtlasTravel.mount($('travel'),world,{era,onChange:renderTrip,onFit:frameTrip,onMode:refreshDrawing,onPrint:printMap,onEra:y=>changeEra(y,true)});
 tools();switches();display('');
 if(saved?.draft){
  try{
   planner.restoreDraft(saved.draft,era);
   if(saved.travel&&!query.has('place'))display('travel')
  }catch{flash('The saved draft could not be restored on this map.')}
 }
 const v=query.get('v')?.split(',').map(Number),loc=query.get('place')||location.hash.slice(1);
 if(v?.length===3&&v.every(Number.isFinite)&&v[2]>0){
  renderer.setView({x:v[0],y:v[1],zoom:v[2]});if(loc)inspect(loc,false)
 }else if(loc&&index.has(loc))inspect(loc,true);
 else if(world.views?.some(v=>v.id===query.get('region')))stepView(query.get('region'));
 if(query.get('present')==='1')present(true);
 // Allow the host to build tooling around the same reader without private state.
 window.atlas={world,art,renderer,planner,inspect,display,changeEra,url,fit,get era(){return era},get active(){return active},get selected(){return selected}};
}
maps();
Promise.all([load(current.world),load(current.art)]).then(()=>open(window.atlasWorld,window.atlasArt)).catch(e=>{
 $('heading').textContent='Map unavailable';flash(e.message,true);console.error(e)
})
})();
