'use strict';
(()=>{
 const {$,config,project,shelf,state:S,boards,views,ui,ink,net,xy,round,mobile,collapse,node,append,row,msg,block,label,select,field,check,btn,
  setHint,toast,safe,close,modal,map,era,place,resolved,linked,counterpart,dateLink,sideName,dateName,active,focus,updateSelection,
  hasSymbol,setSide,choose,tool,cancel,refresh,apply}=linkedAtlas;
 const {brushes,surfaces}=ink;
 const title=t=>node('h3','',t),heading=t=>node('h1','',t);
 const equal=(...children)=>append(node('div','row equal'),...children);
 const split=(...children)=>append(node('div','row split'),...children);
 const fold=(text,children,id,open=false)=>{
  const panel=append(node('details'),node('summary','',text),append(node('div','stack'),...children));
  panel.open=S.open===id||S.open==null&&open;
  panel.ontoggle=()=>{if(panel.open&&panel.isConnected)S.open=id};return panel
 };
 const segment=(choices,value,fn)=>{
  const div=node('div','segments');
  for(const [id,title] of choices){
   const b=btn(title,()=>fn(id));b.setAttribute('aria-pressed',id===value);div.append(b)
  }
  return div
 };
 const numeric=(name,value)=>{
  const f=field(name,value,'number');f.required=true;return f
 };
 const pairText=v=>v.map(n=>round(n)).join(' , ');
 const canMove=()=>linked()&&project.maps.every(d=>d.world.milesPerUnit>0);
 const movePair=()=>canMove()&&S.moveBoth;
 const editPair=()=>dateLink()&&S.editBoth;
 const isPath=()=>['river','road'].includes(S.tool);
 const candidateId=name=>{
  const id=map().id(name);
  if(!map(1-S.side).ids.has(id))return id;
  let j=2;
  while(project.maps.some(m=>m.ids.has(id+'-'+j)))j++;
  return id+'-'+j
 };
 const issue=(text)=>{throw Error(text)};
 function moveEdit(i,id,point,offset=false){
  return offset?{type:'offset',side:i,id,offset:point}:{type:'move',side:i,id,point,pair:project.links.has(id)&&S.moveBoth&&project.maps.every(m=>m.world.milesPerUnit>0)}
 }
 function inputs(before,unit,fn){
  const [x,y]=before.map((n,i)=>numeric((i?'Y':'X')+unit,n));
  const buttons=equal(label('X'+unit,x),label('Y'+unit,y));
  const submit=btn('Apply',()=>fn([x.valueAsNumber,y.valueAsNumber]),'border');
  buttons.append(submit);buttons.style.alignItems='end';submit.style.flex='0 0 auto';
  for(const v of [x,y])v.onkeydown=e=>{if(e.key==='Enter')submit.click()};
  return buttons
 }
 function anchorPanel(p){
  const [x,y]=(p.anchor||map().art.symbols[p.icon]?.anchor||[.5,1]).map((v,i)=>{
   const f=numeric(i?'Anchor from top (%)':'Anchor from left (%)',Number((v*100).toFixed(6)));
   f.min='0';f.max='100';return f
  });
  const presets=[['','Custom point']];
  for(const [j,h] of ['Top','Middle','Bottom'].entries())for(const [i,w] of ['left','centre','right'].entries())
   presets.push([[i*50,j*50].join(','),h+' '+w]);
  const key=()=>[x.value,y.value].join(',');
  const preset=select('Anchor point',presets,'',v=>{
   if(v)[x.value,y.value]=v.split(',')
  });
  const reflect=()=>{preset.value=presets.some(([k])=>k===key())?key():''};
  x.oninput=y.oninput=reflect;reflect();
  const scope=select('Anchor date',[[era(),'This date · '+dateName(S.side)],['*','All dates on this chart']],era());
  const submit=anchor=>{
   S.open='anchor';
   apply({type:'anchor',side:S.side,id:S.id,era:scope.value,anchor})
  };
  const set=btn('Set anchor',()=>submit([x.valueAsNumber/100,y.valueAsNumber/100]),'primary');
  for(const el of [x,y])el.onkeydown=e=>{if(e.key==='Enter')set.click()};
  return fold('Drawing anchor',[
   msg('Choose where the pin touches the drawing as it scales. Left anchors put the picture to the right of the pin. Pixel offsets still apply.'),
   label('Anchor point',preset),equal(label('From left (%)',x),label('From top (%)',y)),
   label('Apply to',scope),msg('Choosing all dates replaces dated anchors on this chart. Reset restores the inherited position.'),
   equal(set,btn('Reset anchor',()=>submit(null),'border'))
  ],'anchor')
 }
 function pinPanel(p){
  const drawing=S.dragMode==='offset',pos=drawing?p.offset||[0,0]:xy(p);
  const scope=canMove();
  const sections=[segment([['move','Move site'],['offset','Move drawing']],S.dragMode,v=>{S.dragMode=v;refresh()})];
  sections.push(inputs(pos,drawing?' (px)':'',point=>apply(moveEdit(S.side,S.id,point,drawing))));
  if(drawing){
   const size=numeric('Drawing size',p.iconSize??map().art.theme.iconSize??64);
   const group=equal(label('Size in pixels',size),btn('Set size',()=>apply({side:S.side,id:S.id,type:'size',size:size.valueAsNumber}),'border'));
   group.style.alignItems='end';
   sections.push(group,btn('Return drawing to its pin',()=>apply(moveEdit(S.side,S.id,[0,0],true)),'wide border','undo'),
    msg('Drawing adjustments affect this chart only. Journeys use the original pin.'),anchorPanel(p))
  }else{
   if(scope)sections.push(check('Move site on both maps',S.moveBoth,v=>{S.moveBoth=v;refresh()}));
   const other=1-S.side,q=place(other);
   if(scope&&S.moveBoth){
    sections.push(append(node('div','reading'),node('strong','',sideName(other)+' · '+pairText(xy(q))),
     node('small','',counterpart()?'Same ground distance from its own pin. All dates.':'The other date does not show this site. Its geographical position still changes.')))
   }else if(!linked()&&!q){
    const from=S.side,date=ui.sharedDate(from,S.id);
    if(!date)sections.push(msg('This site has no date in common with '+sideName(other)+'.'));
    else if(map(other).ids.has(S.id))sections.push(msg('This ID belongs to another feature on the second chart.'));
    else sections.push(msg('Check a suggested position or choose the point yourself.'),
     btn('Place on '+sideName(other),()=>{if(ui.propose(from,S.id))refresh()},'border wide','place'))
   }else sections.push(msg('Only the site on this chart moves. All dates.'))
  }
  return block(...sections)
 }
 function drawingPreview(spec,text,onClick){
  const canvas=node('canvas'),b=btn(text,onClick);
  b.prepend(canvas);
  if(Array.isArray(spec))spec={viewBox:[-32,-42,64,44],paths:spec.map((d,i)=>({d,fill:i?'$accent':'$paper',stroke:'$ink',width:1.55}))};
  if(spec)AtlasBoard.preview(canvas,null,spec);
  else{
   const c=canvas.getContext('2d');canvas.width=214;canvas.height=112;
   c.font='46px Georgia';c.fillStyle='#496861';c.fillText('+',94,68)
  }
  return b
 }
 function prepared(data){
  const drawing=AtlasKit.symbols.parseSymbol(JSON.stringify({symbols:[data]}));
  const xml='<svg xmlns="http://www.w3.org/2000/svg" xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape">'+AtlasKit.symbols.artwork(drawing)+'</svg>';
  const svg=new DOMParser().parseFromString(xml,'image/svg+xml').documentElement;
  if(svg.localName!=='svg')issue('Invalid drawing.');
  svg.style.cssText='position:fixed;left:-6000px;top:-6000px;visibility:hidden';
  document.body.append(svg);
  try{
   const {x,y,width,height}=svg.getBBox();
   if(!(width>0&&height>0&&Number.isFinite(width+height+x+y)))issue('The drawing has no visible extent.');
   const pad=Math.max(width,height)*.052;
   return {drawing,viewBox:[x-pad,y-pad,width+pad*2,height+pad*2]}
  }finally{svg.remove()}
 }
 const readable=key=>key.replace(/^(icon|arms|shield|stamp)-/,'').replace(/[-_]/g,' ').replace(/(^| )\w/g,x=>x.toUpperCase());
 const shieldKeys=(m)=>{
  const result=new Set();
  for(const item of Object.values(m.art.shields||{}))for(const id of typeof item==='string'?[item]:Object.values(item))result.add(id);
  for(const p of m.world.places)for(const obj of [p,...Object.values(p.dates||{})])if(obj.shield)result.add(obj.shield);
  return result
 };
 function palette(type){
  const arms=type==='shield',adding=type==='place',art=map().art;
  const keys=shieldKeys(map());
  const candidates=Object.keys(art.symbols).filter(key=>arms===(keys.has(key)||/^(arms|shield)-/.test(key))).sort();
  const input=field('Filter drawings','','search');input.placeholder='Find a drawing';
  const list=node('div','palette'),wrap=node('div','stack'),controls=node('div','pinned stack');
  const source=select('Drawing library',[['deck','On this map'],['built','Glass Coast kit'],...(shelf.length?[['shelf','Local symbol shelf']]:[])],'deck',()=>{input.value='';repaint()});
  const instructions=msg(adding?'This drawing will be used for the next site.':(editPair()?'Both maps':'Only '+sideName(S.side))+' · '+dateName(S.side));
  controls.append(equal(input,source),instructions);wrap.append(controls,list);
  function assign(key,artwork){
   if(adding){S.newKey=key;S.newArt=artwork;close();refresh();return}
   apply({type,side:S.side,id:S.id,era:era(),pair:editPair(),key,...artwork?{artwork}:{}});
   close()
  }
  function use(d){
   const artwork=prepared(d);let key='editor-'+AtlasDraft.slug(d.name).slice(0,100),n=0;
   while(project.maps.some(m=>Object.hasOwn(m.art.symbols,key)))key='editor-'+AtlasDraft.slug(d.name).slice(0,100)+'-'+(++n);
   assign(key,artwork)
  }
  let imported=[];
  function repaint(){
   const q=input.value.trim().toLowerCase();list.replaceChildren();
   const entries=source.value==='deck'?candidates.map(key=>[readable(key),key]):
    (source.value==='built'?Object.values(AtlasDraft.stamps).map(o=>o.drawing):source.value==='imported'?imported:shelf).map(s=>[s.name,null,s]);
   const filtered=entries.filter(([name,key])=>(name+' '+(key||'')).toLowerCase().includes(q));
   let page=0;
   function more(){
    for(const [name,key,drawing] of filtered.slice(page,page+36)){
     const spec=drawing?prepared(drawing):art.symbols[key];
     const b=drawingPreview(spec,name,()=>drawing?use(drawing):assign(key));b.title=key||name;list.append(b)
    }
    page+=36;
    if(page<filtered.length){
     const b=btn('More drawings',()=>{b.remove();more()},'border','down');list.append(b)
    }
   }
   more();if(!list.childElementCount)list.append(msg('No matching drawings.'))
  }
  input.oninput=repaint;
  $('drawingFile').onchange=e=>safe(async()=>{
   const f=e.target.files[0];e.target.value='';if(!f)return;
   if(f.size>25000000)issue('Open up to 25 MB of Symbol Editor JSON.');
   const value=JSON.parse((await f.text()).replace(/^\uFEFF/,''));
   if(!Array.isArray(value.symbols)||!value.symbols.length)issue('Choose a Symbol Editor JSON file.');
   imported=value.symbols.map(d=>AtlasKit.symbols.parseSymbol(JSON.stringify({symbols:[d]})));
   if(!source.querySelector('[value=imported]'))source.add(new Option('Imported','imported'));
   source.value='imported';input.value='';repaint()
  });
  const commands=[btn('Open symbol JSON',()=>$('drawingFile').click(),'border','folder')];
  if(arms)commands.push(btn('Remove shield',()=>assign(null),'red border'));
  modal(arms?'Choose a shield':'Choose a drawing',[wrap],commands);
  repaint();input.focus()
 }
 function site(){
  const p=resolved(),id=S.id;
  setHint(S.dragMode==='offset'?'Drag the drawing to adjust this chart. The pin stays fixed.':'Drag a site to move its pin. Drag open ground to pan.');
  if(!p){
   const other=place(1-S.side);
   const selection=map().byId(id);
   if(selection?.type==='label')return labelPanel(selection.value);
   if(selection?.shape)return shapePanel(selection);
   return [block(heading(sideName(S.side)),msg(place()?'This site is unavailable on the selected date.':other?'The selected place is on '+sideName(1-S.side)+'.':'Select a site to adjust geography, artwork or dated information.',''),
    btn('Find a place',linkedAtlas.find,'primary wide','find'),
    btn('Add a place',()=>tool('place'),'border wide','place'))]
  }
  const header=block(split(node('span','pill'+(linked()?'':' muted'),linked()?'Linked site':'One chart'),btn('Centre',()=>focus(),'','find')),
   heading(p.name),msg([p.kind,p.holder].filter(Boolean).join(' · ')));
  if(p.placementReview)header.append(msg('Check placement · '+p.placementReview,'reading warning'));
  const edits=block(split(title('On this date'),node('small','',dateName(S.side))));
  if(dateLink())edits.append(check('Update both maps',S.editBoth,v=>{S.editBoth=v;refresh()}));
  else edits.append(msg(linked()?'Different dates. Changes stay on this chart.':'Changes stay on this chart.'));
  const pics=node('div','pictures');
  pics.append(drawingPreview(map().art.symbols[p.icon],'Drawing',()=>palette('icon')),drawingPreview(map().art.symbols[p.shield],'Shield',()=>palette('shield')));
  edits.append(pics);
  const fields={};
  for(const [k,name] of [['name','Name'],['holder','Holder'],['status','Status'],['description','Description'],['note','Note']]){
   const f=field(name,p[k]||'',['description','note'].includes(k)?'textarea':'text');fields[k]=label(name,f)
  }
  const save=btn('Update details',()=>{
   const values={};
   for(const [k,el] of Object.entries(fields)){
    const value=el.lastChild.value.trim();
    if(value!==(p[k]||''))values[k]=value
   }
   if(!Object.keys(values).length)issue('Change one of the fields first.');
   S.open='facts';apply({type:'facts',side:S.side,id,era:era(),pair:editPair(),values})
  },'border wide');
  const info=fold('Place details',[...Object.values(fields),save,msg('Only edited fields are copied. Source links are preserved.')],'facts');
  edits.append(info);
  return [header,pinPanel(p),edits,block(fold('Journey check',journeyFields(S.side),'trip'))]
 }
 function pathRows(i=S.side){
  if(S.mode==='channel')return i!==S.side?[]:(ui.channels?.[i]||[]).filter(r=>r.available.includes(era(i)));
  return (ui.paths[i]||[]).filter(r=>r.kind===S.tool&&r.available.includes(era(i)))
 }
 function route(i=S.side){
  return pathRows(i).find(r=>r.key===S.route)
 }
 function routeOp(edit,callback){
  if(S.mode==='channel')edit={...edit,kind:'channel'};
  const pair=S.mode!=='channel'&&S.pathBoth&&(edit.action==='add'||!!route(1-S.side));
  apply({type:'route',side:S.side,pair,edit},callback)
 }
 function pickPath(key,fit=true){
  S.route=key;S.vertex=-1;
  if(fit)for(const i of [S.side,1-S.side]){
   const r=route(i);if(!r)continue;
   const [x,y,w,h]=AtlasDraft.boundsOf(r.points),b=boards[i];
   b.setView({x:x+w/2,y:y+h/2,zoom:Math.min(b.w/(w||1),b.h/(h||1))*.81/b.fit})
  }
  refresh()
 }
 function pathPanel(){
  const channel=S.mode==='channel',kind=channel?'channel':S.tool,isRoad=kind==='road',word=kind,current=route(),drawing=S.mode==='draw';
  const lines=pathRows(),other=1-S.side;
  const modes=[['edit',isRoad?'Edit path':'Navigable'],['draw','New '+S.tool]];
  if(!isRoad&&config.channels?.[S.side]?.length)modes.splice(1,0,['channel','Map ink']);
  const panel=block(heading(isRoad?'Roads':'Rivers'),segment(modes,S.mode,v=>{
   if(S.points.length)issue('Finish or cancel the current path first.');
   S.mode=v;S.route=null;S.vertex=-1;
   if(v==='draw')S.pathBoth=false;
   else S.pathBoth=true;
   refresh()
  }));
  setHint(drawing?'Click to add points. Enter finishes. Escape cancels.':'Select a '+word+'. Drag a bend, or click the selected line to add a bend.');
  if(drawing){
   const f=field('Path name',S.newPath);f.placeholder=isRoad?'Road name':'River name';f.oninput=()=>S.newPath=f.value;
   panel.append(label('Name',f),msg(isRoad?'Snap to a site or road to join the travel network. Crossing a road alone creates no junction.':'Draw downstream. End on a channel to make a tributary. A navigable river applies to all dates.',''),
    check('Snap to stops and paths',S.snap,v=>S.snap=v),check('Draw on both maps',S.pathBoth,v=>S.pathBoth=v));
   if(isRoad&&map().world.eras.length>1)panel.append(label('Availability',select('Road dates',[['*','All dates'],[era(),dateName(S.side)]],S.roadDate||'*',v=>S.roadDate=v)));
   panel.append(msg('For both charts, snap to a shared stop or matching path. Check the bends on each one.'),
    btn('Start drawing',()=>{if(mobile())collapse(true);active().overlay.focus()},'wide border','pencil'));
   return [panel]
  }
  const names=new Set();
  panel.append(select('Choose a '+word,[['','Select a '+word],...lines.map(r=>{
   const name=names.has(r.name)?r.name+' · '+r.key:r.name;names.add(r.name);return [r.key,name]
  })],S.route||'',v=>pickPath(v)));
  if(channel)panel.append(msg('Map ink reshapes a channel on this chart. It carries no boat traffic.','reading'));
  if(!current)return [panel,block(msg(lines.length?lines.length+' paths on this date. Choose one above or click it on the map.':'No recorded paths for this mode and date.','reading'),
   channel?null:msg('These lines affect travel. Only surveyed connections join the network.'))];
  const {key,points,locked,junctions}=current,i=S.vertex;
  const shared=!!route(other);
  const items=[panel];
  panel.append(msg(points.length+' points · '+locked.length+' fixed · '+junctions.length+' junctions'));
  if(shared)panel.append(check('Edit on both maps',S.pathBoth,v=>{S.pathBoth=v;refresh()}),
   msg(sideName(other)+' has '+route(other).points.length+' points. Equivalent bends are matched between stops.'));
  else if(!channel)panel.append(msg('No matching path on the other chart at this date.','reading'));
  const opts=points.map((p,j)=>[j,(j+1)+' · '+pairText(p)+(locked.includes(j)?' · fixed':junctions.includes(j)?' · junction':'')]);
  const handle=block(title('Control points'),select('Select a point',[[-1,'Click a bend or choose a point'],...opts],i,v=>{
   S.vertex=Number(v);
   const p=points[S.vertex];if(p)active().setView({x:p[0],y:p[1],zoom:Math.max(active().zoom,3)});refresh()
  }));
  if(points[i]){
   if(locked.includes(i))handle.append(msg(channel?'A surveyed junction or an adjacent protected reach holds this point fixed.':'Fixed to a stop. Move the site with Select. Surveyed landing points stay on the water.','reading'));
   else{
    handle.append(inputs(points[i],'',point=>routeOp({kind,key,action:'move',index:i,point})));
    if(i>0&&i<points.length-1&&!junctions.includes(i))handle.append(btn('Remove point',()=>routeOp({kind,key,action:'remove',index:i},()=>S.vertex=-1),'border red','delete'));
    if(junctions.includes(i))handle.append(msg('All attached branches follow this junction.'))
   }
  }
  items.push(handle);
  if(channel)return items;
  const name=field('Route name',current.name),siteList=map().world.places.filter(p=>AtlasProject.visible(p,era())&&p.route!==false).map(p=>[p.id,p.name]).sort((a,b)=>a[1].localeCompare(b[1]));
  const sites=select('Attach site',siteList,place()?.id||siteList[0]?.[0]);
  items.push(block(fold('Name and stops',[name,
   btn('Rename '+word,()=>routeOp({kind,key,action:'rename',name:name.value.trim()},()=>{if(isRoad)S.route=name.value.trim()}),'wide border'),
   label('Stop near this path',sites),btn('Connect stop',()=>routeOp({kind,key,action:'stop',place:sites.value}),'wide border'),
   msg(isRoad?'Use a place already on or close to the road.':'A nearby stop gets a separate landing. Its shore approach is excluded from boat travel.')],'stops')));
  items.push(block(btn('Test journeys',()=>tool('measure'),'border wide','measure')));
  return items
 }
 function finish(){
  if(S.tool==='terrain'){
   apply({type:'paint',side:S.side,tool:S.brush,points:S.points.map(p=>p.point)},r=>{
    S.points=[];S.id=r.id;S.tool='select'
   });return
  }
  if(!isPath()||S.mode!=='draw')return;
  const kind=S.tool,name=S.newPath.trim(),key=kind==='road'?name:AtlasDraft.slug(name);
  if(!name){collapse(false);issue('Name your '+kind+' first.')}
  const links=[];
  const points=S.points.map(({point,snap},index)=>{
   if(snap?.place)links.push({index,place:snap.place});
   if(snap?.key)links.push({index,key:snap.key});
   return point
  });
  const available=kind==='road'&&S.roadDate&&S.roadDate!=='*'?[S.roadDate]:null;
  routeOp({kind,key,action:'add',name,points,links,...available?{available}:{}},()=>{
   S.mode='edit';S.points=[];S.route=key;S.vertex=-1;S.newPath=''
  })
 }
 function shapePanel({shape,id,value}){
  setHint(surfaces.includes(shape.tool)?'Drag a corner to reshape this area.':'Use Terrain to paint or erase individual marks.');
  const remove=btn('Remove '+ink.names[shape.tool].toLowerCase(),()=>apply({side:S.side,type:'remove',id:value.id},()=>S.id=null),'border red wide','delete');
  return [block(heading(value.name||ink.names[shape.tool]),msg(shape.nodes.length+' controls · '+sideName(S.side)),
   btn('Paint terrain',()=>tool('terrain'),'primary wide','terrain'),remove)]
 }
 function brush(){
  const u=config.terrain?.[S.side]?.brushUnit??map().unit;
  return {radius:S.radius*u,size:S.size*u,density:S.density}
 }
 function slider(text,key,min,max,step){
  const f=field(text,S[key],'range');
  f.min=min;f.max=max;f.step=step;f.value=S[key];
  const n=node('span','',S[key]);
  const result=append(node('label'),split(node('span','',text),n),f);
  f.oninput=()=>{S[key]=f.valueAsNumber;n.textContent=S[key];views[S.side].brush=brush();active().draw(true)};
  return result
 }
 function terrainPanel(){
  const palette=node('div','palette small');
  const area=surfaces.includes(S.brush);
  for(const tool of [...brushes,...surfaces,'erase']){
   const b=btn(ink.names[tool]||'Eraser',()=>{
    if(S.points.length)issue('Finish or cancel the area before changing brush.');
    S.brush=tool;refresh();if(mobile())collapse(true)
   });
   if(tool==='erase')b.prepend(penIcon('erase'));
   else{const c=node('canvas');AtlasBoard.preview(c,tool);b.prepend(c)}
   b.setAttribute('aria-pressed',S.brush===tool);palette.append(b)
  }
  setHint(area?'Click to draw the outline. Enter closes the area.':'Drag to paint. Hold space to pan.');
  const items=[block(heading('Terrain'),palette)];
  if(!area)items.push(block(slider('Radius','radius',2,100,1),...S.brush==='erase'?[]:[slider('Mark size','size',.2,3,.1),slider('Density','density',.2,2,.1)]));
  if(!area&&S.brush!=='erase'&&(config.terrain?.[S.side]?.land||config.terrain?.[S.side]?.landLayer))
   items.push(block(check('Keep paint on dry land',S.clip!==false,v=>{S.clip=v;refresh()})));
  items.push(block(msg('Painting and erasing affect this chart on all dates. The eraser cuts editable brush strokes. Manage original background groups in Layers.','reading'),
   btn('Edit layers',()=>tool('layers'),'border wide','layers')));
  return items
 }
 function layerPanel(){
  setHint('Layer visibility and opacity apply to this chart only.');
  const i=S.side,b=views[i];
  const toggles=block(heading('Layers'),check('Show grid in editor',b.grid,v=>{b.grid=v;active().draw()}));
  if(map().art.tiles||map().art.sheet)toggles.append(check('Preview background',b.showTerrain!==false,v=>{b.showTerrain=v;active().draw()}));
  const result=[toggles];
  const groups=config.terrain?.[i]?.groups||[];
  if(groups.length){
   const hide=new Set(map().editor.background||[]);
   const list=groups.map(g=>check(g.label,!hide.has(g.id),visible=>{
    if(visible)hide.delete(g.id);else hide.add(g.id);
    children()
   }));
   function children(){
    groups.forEach((g,j)=>{
     if(!g.parent)return;
     const f=list[j].querySelector('input');list[j].style.marginLeft='18px';
     f.disabled=hide.has(g.parent);f.checked=!f.disabled&&!hide.has(g.id)
    })
   }
   children();
   result.push(block(fold('Rebuild background',[
    msg('Choose the original terrain groups to keep. Changes appear after the local builder remakes the affected tiles.','reading warning'),
    ...list,btn('Queue background change',()=>{S.open='base';apply({type:'base',side:i,hide:[...hide]})},'border wide','check')
   ],'base')))
  }
  const items=[];
  for(const l of [...map().layers,...map().world.groups||[]].reverse()){
   const opacity=l.opacity??1;
   const set=(visible,opacity)=>apply({side:i,type:'layer',id:l.id,visible,opacity});
   const toggle=check(l.name||l.id,l.visible!==false,v=>set(v,opacity),!!l.available&&!l.available.includes(era()));
   const f=field('Opacity of '+(l.name||l.id),opacity,'range');f.min=0;f.max=1;f.step=.05;f.value=opacity;
   f.onchange=()=>safe(()=>set(l.visible!==false,f.valueAsNumber));f.style.width='65px';
   toggle.style.maxWidth='72%';items.push(split(toggle,f))
  }
  result.push(block(title('Map layers'),msg('Visibility and opacity are saved as edits.'),...items));
  return result
 }
 function dates(){
  return label('Availability',select('Place dates',[['*','Every date'],...map().world.eras.map(v=>[v,map().world.eraNames?.[v]||v])],
   S.newDate,v=>S.newDate=v))
 }
 function placePanel(){
  if(S.pairing)return ui.pairDetails();
  setHint('Click to place the site. Check the suggested position on the other chart when available.');
  const name=field('New place name',S.newName);
  name.placeholder='Site name';name.oninput=()=>S.newName=name.value;
  const kind=select('Type',['castle','town','city','village','port','tower','fort','ruin','landmark'],S.kind,v=>{
   S.kind=v;S.newKey=['icon-'+v,v].find(k=>hasSymbol(S.side,k));S.newArt=null;refresh()
  });
  const image=S.newArt||map().art.symbols[S.newKey],button=drawingPreview(image,image?'Change drawing':'Choose a drawing',()=>palette('place'));
  return [block(heading('New place'),label('Name',name),label('Type',kind),dates(),append(node('div','pictures'),button),
   btn('Place on map',()=>{if(!S.newName.trim()){name.focus();return}if(mobile())collapse(true);active().overlay.focus()},'wide primary','place')),
   block(msg('On a shared date, nearby landmarks can suggest a matching position on the other map. You decide whether to place it.','reading'))]
 }
 function labelPanel(existing){
  setHint(existing?'Drag the label to move it.':'Click to put lettering on this chart.');
  const f=field('Label text',existing?.name||S.newName),size=numeric('Letter size',existing?.size||S.labelSize||18);
  if(!existing){
   f.oninput=()=>{S.newName=f.value;views[S.side].labelName=f.value};
   size.oninput=()=>S.labelSize=size.valueAsNumber
  }
  const panel=block(heading(existing?'Edit label':'New label'),label('Text',f),label('Size in pixels',size));
  if(existing)panel.append(btn('Update label',()=>apply({side:S.side,type:'label',id:S.id,name:f.value.trim(),size:size.valueAsNumber,point:xy(existing)}),'primary wide'),
   btn('Delete label',()=>apply({side:S.side,type:'remove',id:S.id},()=>S.id=null),'border red wide'));
  else panel.append(btn('Place label',()=>{if(!S.newName.trim()){f.focus();return}if(mobile())collapse(true)},'primary wide','label'));
  return [panel]
 }
 function addAt(point){
  const name=S.newName.trim(),side=S.side;
  if(!name){collapse(false);issue('Enter a name before placing it on the map.')}
  if(S.pairing){ui.moveProposed(point);return}
  const id=candidateId(name);
  const op=S.tool==='label'?{type:'label',side,id,name,point,size:S.labelSize??18}:
   {type:'add',side,id,name,point,era:S.newDate,kind:S.kind,...S.newKey?{key:S.newKey}: {},...S.newKey&&S.newArt?{artwork:S.newArt}:{}};
  apply(op,()=>{
   if(op.era&&op.era!=='*')views[side].era=op.era;
   S.pairing=null;S.id=id;S.tool='select';S.newName='';S.newKey=null;S.newArt=null;
   S.dragMode='move';
   if(op.type==='add')ui.propose(side,id,true)
  })
 }
 function calculate(w,mode,year,ids){
  const planner=AtlasKit.travel.create(w,{era:year,mode});
  if(!planner.modes.includes(mode))return {message:'No '+mode+' network for this map.'};
  const choices=planner.choices();
  if(!ids?.[0]||!ids?.[1])return {choices,message:'Select two stops.'};
  if(ids[0]===ids[1])return {choices,message:'Choose two different stops.'};
  try{
   if(ids.some(id=>!choices.some(p=>p.id===id)))return {choices,message:'A stop is unavailable on this chart or date.'};
   for(const id of ids)planner.add(id);
   const trip=planner.trip;
   if(!trip.valid||trip.incomplete)return {choices,message:'No complete journey between these stops.'};
   const days=trip.days==null?'':' · '+round(trip.days)+' days';
   const distance=(trip.approximate?'≈ ':'')+round(trip.distance)+' '+trip.unit;
   return {choices,trip,lines:trip.legs.flatMap(l=>l.lines),message:trip.legs[0]?.local?'Local transfer':distance+days}
  }catch(e){return {choices,message:e.message}}
 }
 const results=[];
 function recalculate(){
  ui.paths=project.maps.map(d=>net.list(d.pack()));
  if(S.mode==='channel'){
   ui.channels??=[];
   ui.channels[S.side]=AtlasChannels.list(map().pack(),config.channels?.[S.side]||[])
  }
  for(const [i,d] of project.maps.entries()){
   // Delay graph construction while painting and drawing paths.
   if(!['measure','select'].includes(S.tool))continue;
   results[i]=calculate(d.world,S.tripMode,era(i),S.trips[i]);
   if(project.edits.length&&results[i].trip){
    const base=calculate(config.maps[i].world,S.tripMode,era(i),S.trips[i]);
    if(base.trip)results[i].original=base.trip.distance
   }
  }
 }
 function journeyFields(i){
  const result=results[i],list=result?.choices;
  if(!list)return [msg(result?.message||'No journey available.','reading')];
  const fields=['From','To'].map((name,j)=>{
   const opts=[['','Select a stop'],...list.map(p=>[p.id,p.name])];
   const input=select(name+' · '+sideName(i),opts,S.trips[i][j]||'',value=>{
    S.trips[i][j]=value;
    if(S.linkTrips!==false)S.trips[1-i][j]=project.links.has(value)&&results[1-i].choices?.some(p=>p.id===value)?value:'';
    S.open='trip';refresh()
   });
   return label(name,input)
  });
  const box=append(node('div','reading'),node('strong','',result.message));
  const trip=result.trip,leg=trip?.legs[0];
  if(leg&&!leg.local&&trip.days!=null){
   const method={foot:'On foot',horse:'Horse',wagon:'Wagon',army:'Army',ship:'Ship',boat:'River boat'}[leg.method];
   const pace=leg.up?leg.rate+' down / '+leg.up+' up':leg.rate;
   box.append(node('small','',method+' · '+pace+' '+trip.unit+'/day'))
  }
  if(trip?.excluded>.01)box.append(node('small','',round(trip.excluded)+' '+trip.unit+' of approaches and gaps excluded'));
  if(result.original!=null){
   const diff=round(result.trip.distance-result.original);
   box.append(node('small','',diff?'Before '+round(result.original)+' '+trip.unit+' · '+(diff>0?'+':'')+diff+' '+trip.unit:'Distance unchanged'))
  }
  return [...fields,box]
 }
 function measure(){
  setHint('Compare the journeys on the two charts. Each uses its own travel network and date.');
  return [block(heading('Journey check'),segment([['road','Road'],['river','River'],['sea','Sea'],['direct','Direct']],S.tripMode,v=>{
    S.tripMode=v;S.trips=[[],[]];refresh()
   }),check('Match shared stops',S.linkTrips!==false,v=>{S.linkTrips=v;refresh()})),
   ...[0,1].map(i=>block(title(sideName(i)),msg(dateName(i)),...journeyFields(i))),
   block(btn('Fit journeys',()=>{
    for(const [i,r] of results.entries())if(r.lines?.length){
     const [x,y,w,h]=AtlasDraft.boundsOf(r.lines.flat()),b=boards[i];
     b.setView({x:x+w/2,y:y+h/2,zoom:Math.min(b.w/(w||1),b.h/(h||1))*.83/b.fit})
    }
    if(mobile())collapse(true)
   },'border wide','fit'))]
 }
 function controls(){
  if(isPath())return pathPanel();
  if(S.tool==='terrain')return terrainPanel();
  if(S.tool==='place')return placePanel();
  if(S.tool==='label')return labelPanel();
  if(S.tool==='layers')return layerPanel();
  if(S.tool==='measure')return measure();
  if(S.tool==='pan'){
   setHint('Drag either map to pan. Scroll or pinch to zoom.');
   return [block(heading('Pan'),msg('Each map keeps its own view.'),btn('Select a place',()=>tool('select'),'wide border','select'))]
  }
  return site()
 }
 Object.assign(ui,{controls,brush,pathRows,route,routeOp,isPath,pickPath,finish,recalculate,moveEdit,movePair,addAt,results})
})();
