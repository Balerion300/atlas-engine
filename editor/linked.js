'use strict';
const linkedAtlas=(()=>{
 const $=id=>document.getElementById(id);
 const read=id=>$(id)?JSON.parse($(id).textContent):null;
 const config=read('registered')||coastPair(),project=new AtlasProject(config);
 const shelf=read('shelf')||[];
 const ink=AtlasDraft.ink,net=AtlasProject.Network,xy=AtlasProject.xy;
 const mobile=()=>window.matchMedia('(max-width:790px)').matches;
 const sessionKey='linked.'+config.id+'.'+(config.draftKey||config.revision);
 const round=ink.round;
 const state={side:0,tool:'select',id:config.focus?.id,dragMode:'move',moveBoth:true,editBoth:true,pathBoth:true,open:null,
  mode:'edit',route:null,vertex:-1,points:[],brush:'wood',radius:22,size:1,density:1,snap:true,
  tripMode:'road',trips:structuredClone(config.trips||[[],[]]),showTrip:false,
  newName:'',kind:'castle',newDate:'*',newKey:null,newPath:'',reason:'',modeBefore:null};
 const views=[],boards=[],sheets=[],ui={},catalog=[];
 const node=(name,cls='',text)=>{
  const n=document.createElement(name);if(cls)n.className=cls;
  if(text!=null)n.textContent=text;return n
 };
 const append=(el,...children)=>{el.append(...children.filter(c=>c!=null));return el};
 const row=(...children)=>append(node('div','row'),...children);
 const msg=(text,cls='minor')=>node('p',cls,text);
 const block=(...children)=>append(node('section','block'),...children);
 const label=(title,field)=>append(node('label','',title),field);
 const options=(select,list,value)=>{
  select.replaceChildren();
  for(const entry of list){
   const [key,title,disabled]=typeof entry==='string'?[entry,entry]:entry;
   const o=new Option(title,key);o.disabled=!!disabled;select.add(o)
  }
  if(value!=null)select.value=String(value);return select
 };
 const select=(name,list,value,change)=>{
  const el=options(node('select'),list,value);
  el.setAttribute('aria-label',name);if(change)el.onchange=()=>safe(()=>change(el.value));return el
 };
 const field=(name,value,type='text')=>{
  const el=node(type==='textarea'?'textarea':'input');
  if(type!=='textarea')el.type=type;
  if(type==='number')el.step='any';
  el.setAttribute('aria-label',name);el.value=value??'';return el
 };
 const check=(name,value,change,disabled=false)=>{
  const el=field(name,'','checkbox');
  el.checked=!!value;el.disabled=disabled;el.onchange=()=>safe(()=>change(el.checked));
  return append(node('label','check'),el,name)
 };
 const btn=(name,fn,cls='',icon='',hiddenLabel=false)=>{
  const b=node('button',cls);b.type='button';b.title=name;b.setAttribute('aria-label',name);
  if(icon)b.append(penIcon(icon));if(!hiddenLabel)b.append(node('span','',name));
  b.onclick=e=>safe(()=>fn(e));return b
 };
 const collapse=hide=>{document.body.classList.toggle('collapsed',hide);$('inspector').setAttribute('aria-expanded',!hide)};
 const setHint=text=>$('hint').textContent=text;
 const status=text=>$('status').textContent=text;
 let timer;
 function toast(text,error=false){
  const n=$('toast');
  const root=$('modal').open?$('modal'):document.body;
  if(n.parentElement!==root)root.append(n);
  n.className=error?'error':'';n.textContent=text;n.hidden=false;
  clearTimeout(timer);timer=setTimeout(()=>n.hidden=true,error?6500:3000)
 }
 function fail(e){toast(e?.message||String(e),true)}
 function safe(fn){try{const result=fn();if(result?.catch)result.catch(fail);return result}catch(e){fail(e)}}
 function close(){$('modal').close();$('content').replaceChildren();$('toast').hidden=true}
 function modal(title,nodes,buttons=[],full=false){
  $('modalName').textContent=title;
  $('modal').classList.toggle('full',full);
  $('content').replaceChildren(...nodes);$('actions').replaceChildren(...buttons);
  if(!$('modal').open)$('modal').showModal();$('content').scrollTop=0
 }
 const map=(i=state.side)=>project.maps[i];
 const era=(i=state.side)=>views[i].era;
 const place=(i=state.side)=>project.point(i,state.id);
 const resolved=(i=state.side)=>place(i)?project.resolve(i,state.id,era(i)):null;
 const linked=()=>project.links.has(state.id);
 const counterpart=()=>linked()&&!!resolved(1-state.side);
 const dateLink=()=>counterpart()&&era(0)===era(1);
 const sideName=i=>map(i).world.name;
 const dateName=i=>map(i).world.eraNames?.[era(i)]||era(i);
 const active=()=>boards[state.side];
 function focus(id=state.id,initial=false){
  if(state.pairing){ui.centreProposed();return}
  for(const [i,b] of boards.entries()){
   const p=project.point(i,id)||map(i).world.labels.find(q=>q.id===id);
   if(!p||i!==state.side&&!project.links.has(id))continue;
   const z=config.focus?.zoom?.[i]||map(i).world.placeZoom||3;
   const [x,y]=initial&&config.focus?.centres?.[i]||xy(p);
   b.setView({x,y,zoom:initial?z:Math.max(z,Math.min(b.zoom,z*3))})
  }
 }
 function updateSelection(){
  for(const [i,v] of views.entries()){
   v.selected=state.pairing?(i===state.pairing.from?state.id:null):!['select','place','label','pan'].includes(state.tool)||i!==state.side&&!linked()?null:
    (!place(i)||resolved(i))&&map(i).byId(state.id)?state.id:null;
   v.tool=state.tool==='select'?'select':'pan';v.hover=null;v.trail=null;v.handle=-1;v.path=[];
   if(state.tool==='terrain'&&i===state.side){
    v.tool=state.brush;
    v.brush=ui.brush();
    const mask=state.clip===false||!ink.brushes.includes(state.brush)?null:
     map(i).layers.find(l=>l.id===map(i).editor.ground?.wood)?.clipPath||AtlasGround.mask(map(i),config.terrain?.[i]);
    v.paintClip=mask?new Path2D(mask):null
   }
   if(state.tool==='label'&&i===state.side){v.tool='label';v.labelName=state.newName||'New label'}
   if(state.tool==='place'&&i===state.side&&state.newKey&&(state.newArt||hasSymbol(i,state.newKey))){
    v.tool='place';v.stamp=state.newArt||map(i).art.symbols[state.newKey];v.placeSize=64
   }
   boards[i].draw()
  }
 }
 function hasSymbol(side,key){return Object.hasOwn(map(side).art.symbols,key)}
 function defaultStamp(){return ['icon-'+state.kind,state.kind].find(k=>hasSymbol(state.side,k))||null}
 function setSide(side,render=true){
  if(side!==state.side){
   if(state.pairing)throw Error('Place the counterpart on '+sideName(state.side)+' or cancel the link first.');
   if(state.points.length)throw Error('Finish or cancel the current drawing first.');
   state.side=side;
   if(state.tool==='place'&&!state.newArt&&(!state.newKey||!hasSymbol(side,state.newKey)))state.newKey=defaultStamp();
   if(state.newDate!=='*'&&!map(side).world.eras.includes(state.newDate))state.newDate=era(side);
   if(state.mode==='channel'||state.route&&!ui.route(side))state.route=null;
   if(state.mode==='channel'&&!config.channels?.[side]?.length)state.mode='edit';
   state.vertex=-1;state.open=null;
   if(render)refresh()
  }
 }
 function choose(id,side=state.side,centre=true,open=true){
  if(state.pairing)ui.dropPair();
  setSide(side,false);state.id=id;state.tool='select';state.open=null;
  state.pairing=null;state.points=[];state.route=null;state.vertex=-1;
  if(centre)focus(id);
  if(open&&!mobile())collapse(false);
  refresh()
 }
 function tool(name,open=true){
  if(state.points.length&&state.tool!==name)throw Error('Finish or cancel the current drawing before switching tools.');
  if(state.pairing&&name!=='place')ui.dropPair();
  const before=state.tool;state.tool=name;state.open=null;
  if(name!==before){
   state.mode='edit';state.route=null;state.vertex=-1;state.pairing=null;
   state.newName='';state.newKey=name==='place'?defaultStamp():null;state.newArt=null;state.newDate='*';state.newPath='';state.roadDate='*';
   state.showTrip=name==='measure'
  }
  if(open)collapse(name==='pan'||(mobile()&&name==='select'));
  refresh()
 }
 function cancel(){if(state.pairing)ui.dropPair();state.points=[];state.route=null;state.vertex=-1;state.mode='edit';tool('select',false)}
 function persist(){
  try{
   if(project.edits.length)localStorage.setItem(sessionKey,JSON.stringify(project.document()));
   else localStorage.removeItem(sessionKey);
   $('autosave').textContent=project.edits.length?'Draft saved on this device':'Linked maps · Local'
  }catch{
   $('autosave').textContent='Use Save edits to keep changes';
   if(project.edits.length)toast('Device storage unavailable. Download your edits before leaving.',true)
  }
 }
 function refresh(reset=false){
  const count=project.edits.length;
  $('count').textContent=count;$('count').classList.toggle('changed',!!count);
  $('undo').disabled=!count;$('redo').disabled=!project.future.length;
  for(const [i,view] of views.entries()){
   view.map=map(i);
   sheets[i].classList.toggle('active',state.side===i);
   const v=sheets[i].querySelector('select');if(v)v.value=era(i);
   const activeButton=sheets[i].querySelector('.titlebar button');
   activeButton.setAttribute('aria-current',i===state.side?'true':'false')
  }
  for(const [id] of catalog)$('tool-'+id).setAttribute('aria-pressed',state.tool===id);
  document.body.classList.toggle('pairing',!!state.pairing);
  $('strip').classList.remove('caution');
  $('cancel').textContent=state.pairing?'Skip':'Cancel';
  $('cancel').hidden=!state.points.length&&!state.pairing&&state.mode!=='draw';
  $('finish').hidden=!state.points.length;
  $('finish').disabled=state.points.length<(state.tool==='terrain'?3:2);
  if(reset){
   state.points=[];state.vertex=-1;
   if(state.id&&!map().byId(state.id))state.id=null;
   if(state.route&&!ui.route(state.side))state.route=null
  }
  ui.recalculate();updateSelection();
  const prior=$('controls').scrollTop;
  $('context').textContent=sideName(state.side)+' · '+(state.pairing?'Match site':catalog.find(([id])=>id===state.tool)?.[1]||'Inspector');
  $('controls').replaceChildren(...ui.controls());
  if(!reset&&state.last===state.tool+'-'+state.side+'-'+state.id)$('controls').scrollTop=prior;
  state.last=state.tool+'-'+state.side+'-'+state.id;
  const n=project.report.at(-1);
  status(state.pairing?state.pairing.name+' · Awaiting placement on '+sideName(state.side):n?n.name+' · '+(n.changes.length===2?'Both maps':sideName(n.changes[0].side))+' · '+count+' pending':
   project.links.size+' linked places · Changes stay local')
 }
 function apply(op,after){
  if(state.reason.trim())op={...op,reason:state.reason.trim()};
  const summary=project.apply(op);state.reason='';
  after?.(summary);persist();refresh();
  const warning=summary.changes.filter(c=>c.warning).map(c=>sideName(c.side)+' · '+c.warning);
  if(warning.length)toast(warning.join(' '),true);
  return summary
 }
 function history(redo){
  if(state.points.length&&!redo){state.points.pop();refresh();return}
  if(redo?project.redo():project.undo()){
   if(state.pairing)ui.dropPair();
   if(state.mode!=='channel')state.mode='edit';
   state.pairing=null;state.points=[];persist();refresh(true)
  }
 }
 function download(filename,text){
  const a=node('a'),url=URL.createObjectURL(new Blob([text],{type:'application/json'}));
  a.href=url;a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(url),12000)
 }
 function save(){
  if(state.pairing)throw Error('Choose Place here or Skip before saving.');
  if(!project.edits.length)throw Error('Make a change first.');
  if(state.points.length)throw Error('Finish or cancel the open drawing before saving.');
  project.check();
  const json=project.json();AtlasProject.parse(json);
  download(config.id+'.edits.json',json);toast('Downloaded edits for both maps. The originals are unchanged.')
 }
 function accuracy(date){
  const data=AtlasAccuracy.measure(project,{era:date});
  const frame=node('iframe');frame.title='Placement accuracy';
  frame.setAttribute('sandbox','allow-scripts allow-downloads');
  frame.srcdoc=AtlasAccuracy.html(data);
  modal('Test shared pins · '+date,[frame],[
   btn('Back to review',()=>report(),'border'),btn('Return to editing',close,'primary')
  ],true)
 }
 function placementsForReview(includeEstimates=false){
  const rows=[];
  for(const [side,{world}] of project.maps.entries())for(const p of world.places){
   for(const date of world.eras){
    if(!AtlasProject.visible(p,date))continue;
    const site={...p,...p.dates?.[date]};
    if(site.placementReview||includeEstimates&&site.controlPoint===false)
     rows.push({side,date,id:p.id,name:site.name,reason:site.placementReview})
   }
  }
  return rows.sort((a,b)=>a.name.localeCompare(b.name))
 }
 function inspectPlacement({side,date,id}){
  if(state.pairing||state.points.length)throw Error('Finish or cancel the current drawing or link first.');
  if($('modal').open)close();
  views[side].era=date;
  if(project.links.has(id)&&map(1-side).world.eras.includes(date))views[1-side].era=date;
  // A correction to an estimate must never move its source by default.
  state.dragMode='move';state.moveBoth=false;state.editBoth=false;
  choose(id,side);
  if(mobile())collapse(true)
 }
 function placements(rows){
  const search=field('Filter placements','','search'),list=node('div','results');
  search.placeholder='Find a site or search the notes';
  const paint=()=>{
   const q=search.value.toLowerCase().trim();list.replaceChildren();
   for(const r of rows){
    if(![r.name,r.id,r.reason,sideName(r.side)].join(' ').toLowerCase().includes(q))continue;
    const button=btn(r.name,()=>inspectPlacement(r),'result flag');
    button.append(node('span','',sideName(r.side)+' · '+r.date),node('span','',r.reason));
    list.append(button)
   }
   if(!list.children.length)list.append(msg('No matching placements.'))
  };
  search.oninput=paint;
  search.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();list.querySelector('button')?.click()}};
  paint();
  modal('Check placements · '+rows.length,[
   msg('Choose a site to compare both maps. Moves and detail edits start on the flagged map only. The source notes remain until the mapmaker updates the pack.','reading'),
   append(node('div','pinned'),search),list],[btn('Back to review',()=>report(),'border')]);
  search.focus()
 }
 function openPlacement(){
  const args=new URLSearchParams(location.hash.slice(1)),id=args.get('review');
  if(!id)return;
  const item=placementsForReview(true).find(r=>r.id===id&&(!args.has('map')||args.get('map')===map(r.side).world.id)&&
   (!args.has('era')||args.get('era')===r.date));
  if(item)inspectPlacement(item)
 }
 function report(candidate=project,loading=false){
  const content=node('div','stack');
  const panels=[content];
  const count=candidate.edits.length;
  const checks=btn('Check both maps',()=>{candidate.check();toast('Both maps and their dated journeys compiled.')},'border','check');
  const buttons=[checks];
  if(!loading&&state.pairing)content.append(msg('The proposed position is still a preview. Choose Place here or Skip on the map before saving.','reading warning'));
  content.append(msg((config.review||'Save edits downloads a proposal. Review it with the local project builder to make the changes permanent.'),'reading'));
  const flags=loading?[]:placementsForReview();
  if(flags.length)content.append(btn('Check placements · '+flags.length,()=>placements(flags),'border','find'));
  const dates=AtlasAccuracy.dates(candidate);
  if(!loading&&dates.length){
   const current=dates.includes(era())?era():dates[0];
   const choices=select('Test date',dates.map(e=>[e,map().world.eraNames?.[e]||e]),current);
   const review=btn('Placement accuracy',()=>accuracy(choices.value),'border','find');
   content.append(row(review,dates.length>1?choices:null),
    msg('Hide each control point in turn and check where the editor would place it. Derived positions marked as estimates are excluded.'))
  }
  if(!count)content.append(msg('No changes yet. Select a site, move it and return here to compare both charts.'));
  for(const [index,line] of candidate.report.entries()){
   const row=node('section','log');
   row.append(node('h4','',(index+1)+' · '+line.name+' · '+line.type+(line.era?' · '+line.era:'')));
   for(const c of line.changes)row.append(msg(sideName(c.side)+'   '+c.text,c.warning?'reading warning':'minor'));
   if(line.reason)row.append(msg(line.reason,'reading'));
   if(!loading){
    const reason=field('Note for edit '+(index+1),candidate.edits[index].reason||'');
    reason.maxLength=1200;reason.placeholder='Optional source or reason';
    reason.onchange=()=>{const v=reason.value.trim();if(v)candidate.edits[index].reason=v;else delete candidate.edits[index].reason;line.reason=v;persist()};
    row.append(reason)
   }
   content.append(row)
  }
  if(loading){
   if(project.edits.length)content.prepend(msg('Opening this proposal will replace the current draft. Save your existing edits first if you need them.','reading warning'));
   buttons.push(btn('Use this draft',()=>{project.load(candidate.document());persist();close();cancel();refresh(true)},'primary','check'))
  }else if(count){
   buttons.push(btn('Discard draft',()=>modal('Discard this local draft?',[msg('All pending changes on both maps will be removed. Downloaded files and approved revisions are kept.')],
    [btn('Keep editing',close,'border'),btn('Discard changes',()=>{project.load({...project.document(),edits:[]});persist();close();cancel();refresh(true)},'red border')]),'red'));
   if(!state.pairing)buttons.push(btn('Save edits',()=>save(),'primary','save'))
  }
  modal((loading?'Open edits':'Review edits')+' · '+count,panels,buttons)
 }
 function find(){
  const q=field('Search both maps','','search');q.placeholder='Name, alias or stable ID';
  const list=node('div','results'),search=append(node('div','pinned'),q);
  function paint(){
   const value=q.value.trim().toLowerCase(),results=[];
   for(const i of [state.side,1-state.side]){
    for(const entry of map(i).world.places){
     if(i!==state.side&&project.links.has(entry.id)&&AtlasProject.visible(project.point(state.side,entry.id),era()))continue;
     const date=AtlasProject.visible(entry,era(i))?era(i):entry.available?.[0];
     if(!date)continue;
     const p={...entry,...entry.dates?.[date]};
     const text=[p.name,p.id,entry.name,...p.aliases||[],...Object.values(entry.dates||{}).map(v=>v.name)].join(' ').toLowerCase();
     if(!text.includes(value))continue;
     results.push({i,id:entry.id,name:p.name,date,score:p.name.toLowerCase().startsWith(value)?0:1})
    }
   }
   results.sort((a,b)=>a.score-b.score||a.name.localeCompare(b.name));list.replaceChildren();
   for(const {i,id,name,date} of results){
    const button=btn(name,()=>{views[i].era=date;close();choose(id,i,true);if(mobile())collapse(true)},'result');
    button.firstChild.style.cssText='font-size:14px;color:var(--ink)';
    button.append(node('span','',(project.links.has(id)?'Both maps':sideName(i))+(date!==era(i)?' · '+date:'')));list.append(button)
   }
   if(!results.length)list.append(msg('No matching places.'))
  }
  q.oninput=paint;q.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();list.querySelector('button')?.click()}};
  paint();modal('Find a place',[search,list]);q.focus()
 }
 function preview(i=state.side){
  project.check();
  const pack=map(i).pack(),world={...pack.world,defaultEra:era(i)};
  let html=offlineReader(AtlasKit,{world,art:pack.art});
  // file:// images need the parent document's local origin. Only the
  // adapter can register media. Proposal files cannot set media addresses.
  const local=$('registered')&&location.protocol==='file:';
  if(local)html=html.replace('img-src data: blob:',"img-src data: blob: file:");
  const frame=node('iframe');frame.title='Preview of '+world.name;
  if(!local)frame.setAttribute('sandbox','allow-scripts allow-downloads');
  const {x,y,zoom}=boards[i].getView();
  const camera=JSON.stringify({x,y,zoom});
  html=html.replace('</body>',()=>'<script>window.addEventListener("load",()=>window.atlas?.renderer.setView('+camera+'));'+
   'window.addEventListener("pagehide",()=>window.atlas?.renderer.destroy(),{once:true})<\/script></body>');
  frame.srcdoc=html;
  modal('Preview · '+world.name,[frame],[btn('Preview '+sideName(1-i),()=>preview(1-i),'border','show'),btn('Return to editing',close,'primary')],true)
 }
 function help(){
  const wrap=node('div','stack');
  for(const [name,text] of [
   ['Choose a chart','Select its title or click the map. Find a place searches both charts. Drag open ground to pan and pinch or scroll to zoom. The target button centres the same landmark on both charts.'],
   ['Move a site','Drag its mark or type coordinates. Linked moves shift each pin by the same ground distance from its own surveyed position. Check both drawings. Turn off Both maps for a correction on just one chart.'],
   ['Move an illustration','Choose Drawing instead of Site. Its local offset and size leave geography and journey distances alone. Date-specific fields, shields and artwork only cross charts when the dates agree.'],
   ['Draw and travel','Choose Road or River and pick a path. Drag a bend, click a segment to add a handle or choose New. Use Journey to compare travel on both charts. Recorded landings are independent of nearby sites.'],
   ['Match a new place','Add a site on a shared date. The other chart shows a translucent suggestion when the landmarks support an estimate. Drag it or click to adjust. Place here confirms the pin. Skip keeps just the first site. You can try again from Select.'],
   ['Check the ground','An estimate can land beyond a shoreline or across a river. Check the banks and nearby landmarks before accepting. A site with no shared date stays on its original chart. Terrain and labels remain independent.'],
   ['Test the fit','Choose Review, then Placement accuracy. Compare the existing pin with the estimate. Hide nearby landmarks to see how the fit behaves away from known places. The test leaves both charts unchanged.'],
   ['Save and review',config.review||'Save edits downloads just the proposed operations. Open edits replays a file on the same base. The local project builder accepts reviewed proposals and keeps one rollback.'],
   ['Keyboard','F finds a place. Escape cancels a stroke. Enter finishes a path. Ctrl+Z undoes, Ctrl+Shift+Z redoes, Ctrl+S saves. Use the controls panel for precise positions.']
  ])wrap.append(node('h3','',name),msg(text,''));
  modal('Working with linked maps',[wrap],[btn('Back to maps',close,'primary')])
 }
 function credits(){
  const wrap=node('div','stack');
  for(const m of project.maps){
   wrap.append(node('h3','',m.world.name));
   for(const item of new Set([m.world.imprint,...m.world.credits||[]].filter(Boolean)))wrap.append(msg(Array.isArray(item)?item.join(' · '):item));
   for(const [name,url] of m.world.links||[]){
    if(!/^https?:\/\//i.test(url)&&!($('registered')&&/^(?:\.\.\/)*[a-z0-9._/-]+$/i.test(url)))continue;
    const a=node('a','',name);a.href=url;a.rel='noopener noreferrer';a.target='_blank';wrap.append(append(node('div'),a))
   }
  }
  modal('Sources & credits',[wrap])
 }
 function sheet(i){
  const m=map(i),w=m.world,section=node('section','sheet'),title=node('div','titlebar');
  section.setAttribute('aria-label',w.name);section.id='chart-'+i;
  const chooseSide=btn(sideName(i),()=>{setSide(i);if(mobile())collapse(false)});
  const dates=w.eras.map(e=>[e,w.eraNames?.[e]||e]);
  title.append(chooseSide,w.eras.length===1?node('span','lockedDate',dates[0][1]):
   select('Date on '+w.name,dates,w.defaultEra,year=>{
    if(state.points.length||state.pairing){refresh();throw Error('Finish or cancel the current drawing first.')}
    views[i].era=year;setSide(i,false);state.route=null;state.vertex=-1;refresh()
   }));
  const surface=node('div','surface');surface.tabIndex=0;surface.setAttribute('aria-label',w.name+' drawing area');
  const paint=node('canvas'),overlay=node('canvas');overlay.id='map-'+i;surface.append(paint,overlay);
  const foot=node('div','sheet-foot'),z=node('span','zoom'),scale=node('span','scale');
  const button=(name,fn,icon)=>btn(name+' · '+sideName(i),fn,'',icon,true);
  foot.append(button('Zoom out',()=>boards[i].zoomAt(1/1.45),'minus'),z,button('Zoom in',()=>boards[i].zoomAt(1.45),'plus'),
   button('Fit map',()=>boards[i].reset(),'fit'),button('Centre selection',()=>focus(),'find'),scale);
  section.append(title,surface,foot);$('sheets').append(section);sheets.push(section);
  const view={map:m,era:w.defaultEra,selected:null,tool:'select',path:[],handle:-1,grid:false,
   minZoom:.48,maxZoom:m.art.theme?.maxZoom||80,cacheMB:mobile()?40:88};
  views.push(view);
  const b=new AtlasBoard(paint,overlay,view);boards.push(b);
  b.onError=e=>{status(e.message);console.warn(e.message)};
  b.onOverlay=ctx=>ui.overlay?.(i,ctx);
  b.onPaint=()=>{
   z.textContent=round(b.zoom)+'×';
   const mpu=m.world.milesPerUnit;
   if(!mpu){scale.hidden=true;return}
   const ideal=Math.min(110,b.w*.3)*mpu/b.scale,pow=10**Math.floor(Math.log10(ideal));
   const miles=[1,2,5,10].map(v=>v*pow).filter(n=>n<=ideal).at(-1)||pow;
   scale.style.width=(miles*b.scale/mpu)+'px';scale.textContent=Number(miles.toPrecision(3))+' mi'
  }
 }
 function start(){
  if(!ui.propose||!$('pinWarning')||typeof AtlasAccuracy==='undefined'){
   const message='This launcher needs to be refreshed. Run the linked project’s open command, then reload this page. Your saved draft is unchanged.';
   status(message);$('sheets').replaceChildren(block(msg(message,'reading warning')));return
  }
  $('projectName').textContent=config.title;document.title=config.title+' · Linked maps';
  collapse(mobile());
  try{
   const saved=localStorage.getItem(sessionKey);
   if(saved)project.load(saved);
   $('autosave').textContent=saved?'Local draft restored':'Linked maps · Local'
  }catch(e){$('autosave').textContent='Use Save edits to keep changes';if(e.name!=='SecurityError')fail(e)}
  catalog.push(['select','Select'],['pan','Pan'],['place','Place'],['road','Road'],['river','River'],
   ['terrain','Terrain'],['label','Label'],['measure','Journey'],['layers','Layers']);
  for(const [id,title] of catalog){
   const b=btn(title,()=>tool(id),'',id);b.id='tool-'+id;$('tools').append(b)
  }
  for(const i of [0,1])sheet(i);
  for(const [id,fn] of Object.entries({
   undo:()=>history(false),redo:()=>history(true),save,review:()=>report(),open:()=>$('file').click(),
   preview:()=>preview(),help,credits,search:find,dismiss:close,closePanel:()=>collapse(true),
   inspector:()=>collapse(!document.body.classList.contains('collapsed')),cancel,finish:()=>ui.finish()
  }))$(id).onclick=()=>safe(fn);
  $('file').onchange=e=>safe(async()=>{
   const file=e.target.files[0];e.target.value='';if(!file)return;
   if(file.size>25000000)throw Error('Open an edits file up to 25 MB.');
   const candidate=new AtlasProject(config).load(await file.text());
   report(candidate,true)
  });
  $('modal').oncancel=e=>{e.preventDefault();close()};
  refresh();focus(state.id,true);
  for(const i of [0,1])ui.bind(i);
  ui.keys();
  window.addEventListener('hashchange',()=>safe(openPlacement));
  safe(openPlacement)
 }
 return {start,$,config,project,shelf,state,boards,views,ui,ink,net,xy,round,mobile,collapse,node,append,row,msg,block,label,options,select,field,check,btn,
  setHint,status,fail,toast,safe,close,modal,map,era,place,resolved,linked,counterpart,dateLink,sideName,dateName,active,focus,updateSelection,
  hasSymbol,setSide,choose,tool,cancel,refresh,apply,history,save,find}
})();
