'use strict';
(()=>{
 const {$,ui,ink,board,tool,el,button,iconButton,pressed,field,input,select,row,box,range,modal,close,
  redraw,amount,length,error,tell,commit,clearPath,choose,toggle,askDelete,copy,download,compact,rollback}=Studio;
 const {brushes,names,surfaces}=ink,{stamps,isLine}=AtlasDraft;
 const host=$('controls'),actions=$('panelActions'),title=$('panelTitle');
 const p=t=>el('p',t),head=t=>el('div',t,'subhead');
 const buttons=(...list)=>{const n=el('div',null,'buttons');n.append(...list);return n};
 const action=(title,run,key,go=false)=>button(title,run,key,'action'+(go?' primary':''));
 const percent=n=>Math.round(n*100)+'%';
 const palette=k=>ui.map.art.theme[k]||ink.theme[k];
 const paint=v=>v?.startsWith('$')?palette(v.slice(1)):v;
 const round=ink.round;
 function picked(){
  if(compact.matches)ui.collapsed=true;
  redraw(true)
 }
 function tile(name,type,active,run,spec){
  const b=button('',run,null,'tile'),c=el('canvas');
  b.title=name;b.dataset.choice=type;pressed(b,active);c.setAttribute('aria-hidden','true');
  AtlasBoard.preview(c,type,spec);b.append(c,el('span',name));return b
 }
 function coordinate(label,v,run){
  const c=input(round(v),n=>{if(Number.isFinite(n))run(n);else{c.value=v;tell('Enter a number.',true)}},'number');
  return field(label,c)
 }
 function swatch(label,value,run){
  const v=paint(value);
  return field(label,input(/^#[0-9a-f]{6}$/i.test(v)?v:'#416969',run,'color'))
 }
 function activeRange(label,value,min,max,step,set,format=String,edit=false){
  if(!edit)return range(label,value,min,max,step,set,format);
  return range(label,value,min,max,step,v=>{
   try{set(v);board.draw()}catch(e){rollback();error(e)}
  },format,v=>commit(()=>set(v)))
 }
 function brushesForm(s,id){
  const unit=ui.map.unit;
  const set=(k,v)=>{
   s[k]=v;
   if(id)ui.map.refresh(id);
   board.draw(!id)
  };
  host.append(activeRange('Brush radius',s.radius,5*unit,94*unit,unit,v=>set('radius',v),v=>round(v)+' u',!!id),
   activeRange('Detail size',s.size,.42*unit,2.1*unit,.02*unit,v=>set('size',v),v=>percent(v/unit),!!id),
   activeRange('Density',s.density,.2,2.4,.1,v=>set('density',v),percent,!!id));
  if(id){
   const def={mountain:'$rock',hill:'$hill',wood:'$wood',field:'#d5b568',marsh:'$river'}[s.tool];
   if(s.cuts?.length)host.append(action('Restore erased marks',()=>commit(()=>set('cuts',[])),'undo'));
   host.append(row(swatch('Tint',s.tint||def,v=>commit(()=>set('tint',v))),
    button('Reseed',()=>commit(()=>set('seed',ui.map.editor.next++)),null,'outline')))
  }else host.append(box('One motif per click',s.single,v=>{set('single',v);board.draw(true)}))
 }
 function lineForm(k,s,f){
  const style=f?{...ui.map.byId(f.id).layer.style,...(f.style||{})}:ui.lineStyle(k);
  const area=surfaces.includes(k),m=ui.map,unit=m.unit;
  const update=(key,v)=>{
   if(!s){ui.smooth[k]=v;board.draw(true);return}
   s[key]=v;m.refresh(f.id);
   if(isLine(k))m.sync()
  };
  const change=(name,v)=>{
   if(!f){(ui.style[k]??={})[name]=v;board.draw(true)}
   else (m.byId(f.id).value.style??={})[name]=v
  };
  const write=(key,v)=>s?commit(()=>change(key,v)):change(key,v);
  if(!s||s.nodes.length>=3)host.append(activeRange('Smoothing',s?s.smooth:ui.smooth[k],0,1,.05,v=>update('smooth',v),percent,!!s));
  host.append(activeRange(area?'Edge width':'Line width',style.width??2,.3*unit,12*unit,.1*unit,v=>change('width',v),round,!!s));
  const colour=swatch(area?'Outline':'Colour',style.stroke,v=>write('stroke',v));
  if(area){
   host.append(row(colour,swatch('Fill',style.fill,v=>write('fill',v))),
    activeRange('Opacity',style.opacity??1,.05,1,.05,v=>change('opacity',v),percent,!!s))
  }else{
   const dash=style.dash;
   const stroke=select([['solid','Solid'],['dash','Dashed'],['dot','Dotted']],dash?.length?dash[0]<dash[1]?'dot':'dash':'solid',
    v=>write('dash',(v==='dash'?[7,4]:v==='dot'?[1,6]:[]).map(n=>n*unit)));
   host.append(row(colour,field('Pattern',stroke)))
  }
  if(k==='road'||k==='river'){
   host.append(box(k==='road'?'Use for road journeys':'Navigable by boat',s?s.route:ui.route[k],v=>{
    if(s)commit(()=>{s.route=v;m.sync()});else ui.route[k]=v
   }))
  }
 }
 function terrain(){
  title.textContent='Terrain';
  const eraser=iconButton('erase','Erase painted terrain (E)',()=>{clearPath();ui.terrain=ui.terrain==='erase'?'wood':'erase';picked()});
  pressed(eraser,ui.terrain==='erase');actions.append(eraser);
  const grid=el('div',null,'tiles');
  for(const id of ['land','lake','wood','mountain','hill','field','marsh','area']){
   grid.append(tile(names[id],id,id===ui.terrain,()=>{clearPath();ui.terrain=id;picked()}))
  }
  const k=ui.terrain;
  host.append(grid,head(k==='erase'?'Terrain eraser':names[k]));
  if(k==='erase'){
   const u=ui.map.unit;
   host.append(range('Eraser radius',ui.brush.radius,4*u,94*u,u,v=>ui.brush.radius=v,round),
    p('Drag to clear trees, relief, farmland and reeds. Lock a layer to protect it. Use Select and Delete for other shapes.'))
  }else if(brushes.includes(k))brushesForm(ui.brush);
  else{
   host.append(p(k==='area'?'Draw a translucent region. Use Layers to control whether it opens in the reader.':
    'Click at least three corners or drag to trace the outline.'));
   lineForm(k)
  }
 }
 function routes(){
  const k=tool();title.textContent=names[k];
  const art=el('div',null,'swatch'),canvas=el('canvas');AtlasBoard.preview(canvas,k);art.append(canvas);
  host.append(art,p({road:'Snap to towns and roads to link them for travel. Lines that simply cross stay separate.',
   river:'Draw from source to mouth. Snap the last point to a main river to connect a tributary.',
   sea:'Start at one settlement and finish at another. The ends become ports in the journey planner.'}[k]),
   head('Drawing style'));
  lineForm(k);
  host.append(p('Click to mark bends, or drag to trace. Double-click or press Enter to finish. Hold Alt to bypass snapping.'))
 }
 // Optional local shelves stay outside the map. Only measure visible
 // thumbnails. Never copy a collection or its project metadata on save.
 const shelf=(()=>{
  const raw=$('symbolLibrary');
  if(!raw)return [];
  try{
   const data=JSON.parse(raw.textContent);
   if(!Array.isArray(data.symbols))throw Error('Expected a local symbol shelf.');
   return data.symbols.map(d=>({name:String(d.name),source:d}))
  }catch(e){error(e);return []}
 })();
 function stampList(target,active,chooseStamp){
  const keys=new Set(ui.imported),items=[...keys,...Object.values(stamps)];
  for(const [key,item] of Object.entries(ui.map.art.symbols)){
   if(!item?.drawing||items.some(s=>s.drawing===item.drawing||
     s.name===item.drawing.name&&JSON.stringify(item.drawing.tree)===JSON.stringify(s.drawing?.tree)))continue;
   items.unshift({...item,key,kind:'place',name:item.drawing.name})
  }
  const grid=el('div',null,'tiles'),count=shelf.length+items.length;
  const search=input(ui.query||'',null,'search');search.placeholder='Search '+count+' drawings…';
  search.setAttribute('aria-label','Search drawings');
  const more=action('More drawings',()=>render(false),'plus');
  const fold=t=>t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
  let matches,done;
  function render(reset){
   if(reset){
    const q=fold(search.value.trim());
    ui.query=search.value;
    matches=[...items,...shelf].filter(s=>fold(s.name).includes(q));done=0;grid.replaceChildren()
   }
   for(const item of matches.slice(done,done+20)){
    try{
     const spec=item.source?(item.measured??=importDrawing(item.source)):item;
     grid.append(tile(spec.name,spec.kind,active===spec||active?.drawing===spec.drawing,
      ()=>chooseStamp(spec),spec))
    }catch{grid.append(p('Unsupported drawing'))}
    done++
   }
   more.hidden=done>=matches.length;
   if(!matches.length)grid.append(p('No matching drawings.'))
  }
  search.oninput=()=>render(true);
  if(count>10)target.append(search);
  target.append(grid,more);render(true)
 }
 function places(){
  title.textContent='Places';
  const grid=el('div',null,'fields');
  const name=input(ui.placeName);name.placeholder='Name after placing';
  name.oninput=()=>ui.placeName=name.value;
  stampList(grid,ui.stamp,spec=>{
   ui.stamp=spec;ui.placeSize=spec.size??68;picked()
  });
  const symbol=action('Import symbols',()=>$('symbolFile').click(),'folder');
  host.append(symbol,field('Name',name),range('Symbol size',ui.placeSize,24,200,1,v=>ui.placeSize=v,v=>v+' px'),grid,
   p('Import Symbol Editor JSON. Only drawings used on the map are added to the project.'))
 }
 function relocate(id,axis,value){
  commit(m=>{
   const f=m.byId(id).value;
   const line=[f.x,f.y];line[axis]=value;
   m.move(id,board.clip(line))
  })
 }
 function details(item){
  const {value:v,shape:s,type}=item,id=v.id;
  const brush=s&&brushes.includes(s.tool);
  title.textContent=type==='place'?'Place':type==='label'?'Lettering':names[s?.tool]||'Feature';
  actions.append(iconButton('copy','Duplicate selection',copy),iconButton('delete','Delete selection',askDelete));
  if(!brush||v.name){
   const n=input(v.name||'',value=>commit(m=>m.rename(id,value)));
   n.id='itemName';host.append(field('Name',n))
  }
  if(type==='place'||type==='label'){
   const set=(k,val)=>{ui.map.byId(id).value[k]=val};
   host.append(row(coordinate('X',v.x,x=>relocate(id,0,x)),coordinate('Y',v.y,y=>relocate(id,1,y))));
   if(type==='place'){
    const a=ui.map.art,pin=AtlasKit.combinePacks(ui.map.world,a).resolve(id,ui.era);
    const key=v.icon||pin?.symbol,raw=a.symbols[key],spec=AtlasKit.renderer.symbol(key,a.symbols);
    const gallery=el('div',null,'fields');
    if(spec){
     const preview=el('div',null,'swatch'),c=el('canvas');
     AtlasBoard.preview(c,null,spec);preview.append(c);host.append(preview)
    }
    host.append(activeRange('Symbol size',v.iconSize||spec?.size||a.theme.iconSize||52,16,230,1,x=>set('iconSize',x),x=>x+' px',true),
     row(field('Kind',input(v.kind,x=>commit(()=>set('kind',x.trim())))),
      field('Priority',select([['1','Highest'],['2','High'],['3','Normal'],['4','Low'],['5','Lowest']],String(v.rank||3),x=>commit(()=>set('rank',+x))))),
     action('Change symbol',()=>{
      gallery.replaceChildren();
      stampList(gallery,raw,stamp=>{if(commit(m=>m.assign(v,stamp)))close()});
      modal('Choose a drawing',gallery,action('Import a symbol',()=>{close();$('symbolFile').click()},'folder'))
     },'place'));
    if(spec){
     const anchor=select([['original','Drawing anchor'],['base','Bottom centre'],['middle','Centre'],['left','Bottom left'],['right','Bottom right']],
      !v.anchor?'original':v.anchor[1]===.5?'middle':v.anchor[0]===0?'left':v.anchor[0]===1?'right':'base',
      k=>commit(()=>{if(k==='original')delete v.anchor;else v.anchor={base:[.5,1],middle:[.5,.5],left:[0,1],right:[1,1]}[k]}));
     host.append(field('Pin on drawing',anchor))
    }
    if(raw?.drawing)host.append(action('Save symbol JSON',()=>download(AtlasDraft.slug(v.name)+'.symbol.json',
     JSON.stringify({name:'Map symbols',symbols:[raw.drawing]}),'application/json'),'download'))
   }else{
    host.append(activeRange('Type size',v.size||18,10,56,1,x=>set('size',x),x=>x+' px',true),
     activeRange('Letter spacing',v.tracking||0,0,9,.2,x=>set('tracking',x),round,true),
     activeRange('Angle',v.angle||0,-90,90,1,x=>set('angle',x),x=>x+'°',true),
     row(swatch('Lettering',v.color||'$ink',x=>commit(()=>set('color',x))),
      swatch('Halo',v.halo||'$paper',x=>commit(()=>set('halo',x)))),
     row(box('Italic',v.italic,x=>commit(()=>set('italic',x))),
      box('Bold',v.weight==='bold',x=>commit(()=>set('weight',x?'bold':'normal')))))
   }
  }else if(s){
   if(isLine(s.tool))host.append(p(amount(length(v.points))+' · '+s.nodes.length+' control points'));
   if(ui.handle>=0&&s.nodes[ui.handle]){
    const i=ui.handle,n=s.nodes[i],linked=ui.map.byId(n[2])?.value.name;
    host.append(head('Handle '+(i+1)),row(coordinate('X',n[0],x=>commit(m=>m.move(id,board.clip([x,n[1]]),i))),
     coordinate('Y',n[1],y=>commit(m=>m.move(id,board.clip([n[0],y]),i)))));
    if(n[2])host.append(p('Linked to '+(linked||'another route point')+'. Moving it moves both.'));
    const ops=buttons(button('Remove point',()=>commit(m=>m.vertex(id,i,'remove'),()=>ui.handle=-1),null,'outline'));
    if(n[2])ops.append(button('Detach',()=>commit(m=>m.vertex(id,i,'detach')),null,'outline'));
    host.append(ops)
   }
   if(brush)brushesForm(s,id);
   else lineForm(s.tool,s,v);
   if(s.tool==='river')host.append(action('Reverse flow',()=>commit(m=>{s.nodes.reverse();m.refresh(id);m.sync();ui.handle=-1}),'undo'));
   if(s.tool==='road'||s.tool==='river'){
    const w=ui.map.world,points=s.nodes.map(n=>w.places.find(p=>p.id===n[2])?.name).filter(Boolean);
    const parent=w.rivers?.reaches?.[s.key]?.parent;
    if(points.length)host.append(p('Stops · '+points.join(' → ')));
    if(parent)host.append(p('Flows into '+w.rivers.reaches[parent].name+'.'))
   }
  }
  if(!brush){
   const d=el('textarea');d.value=v.description||'';d.onchange=()=>Studio.editField(()=>commit(m=>m.byId(id).value.description=d.value.trim()));
   host.append(field('Gazetteer description',d));
   if(ui.map.world.eras.length>1&&(!s||['area','land','lake','road'].includes(s.tool))){
    const dates=ui.map.world.eras,sel=select([['*','Every date'],...dates.map(d=>[d,ui.map.world.eraNames?.[d]||d])],
     v.available?.length===1?v.available[0]:'*',d=>commit(m=>{
      if(d==='*')delete v.available;else v.available=[d];
      if(s?.tool==='road')m.sync();
      if(d!=='*')ui.era=d
     }));
    host.append(field('Available on',sel))
   }
  }
  host.append(action('Done',()=>choose('select'),'check',true))
 }

 function reference(){
  title.textContent='Reference';
  const ref=ui.ref;
  host.append(action(ref?'Replace image':'Choose local image',()=>$('refFile').click(),'folder',true));
  if(ref){
   const ratio=v=>{ref.width=v/100*ref.original;board.draw()};
   host.append(p(ref.name),box('Show tracing image',ref.visible,on=>{ref.visible=on;board.draw()}),
    range('Opacity',ref.opacity,0,1,.01,v=>{ref.opacity=v;board.draw()},percent),
    range('Scale',100*ref.width/ref.original,5,500,1,ratio,x=>Math.round(x)+'%'),
    range('Rotation',ref.angle,-180,180,.1,v=>{ref.angle=v;board.draw()},x=>x+'°'),
    row(coordinate('Centre X',ref.x,v=>{ref.x=v;board.draw()}),coordinate('Centre Y',ref.y,v=>{ref.y=v;board.draw()})),
    buttons(button('Reset',()=>align(ref.name,ref.image)),button('Remove',()=>{ui.ref=null;redraw()},null,'danger')),
    p('Drag to register the image over your sheet, then choose a drawing tool. Hold Space to pan the whole map.'))
  }
  host.append(p('PNG, JPEG or WebP. This tracing sheet stays in this tab. The saved project and both exports omit the image.'))
 }
 function align(name,image){
  const [x,y,w,h]=ui.map.world.bounds,original=Math.min(w,h*image.width/image.height);
  ui.ref={name,image,visible:true,x:x+w/2,y:y+h/2,width:original,original,angle:0,opacity:.46};
  redraw()
 }
 $('refFile').onchange=async e=>{
  const f=e.target.files[0];e.target.value='';if(!f)return;
  if(!['image/png','image/jpeg','image/webp'].includes(f.type)||f.size>40e6)return error(Error('Choose a PNG, JPEG or WebP under 40 MB.'));
  const url=URL.createObjectURL(f);
  try{
   const image=new Image();image.src=url;await image.decode();align(f.name,image);
   if(compact.matches){ui.collapsed=true;redraw()}
  }catch{error(Error('Could not decode this reference image.'))}
  finally{URL.revokeObjectURL(url)}
 };
 function importDrawing(data){
  const drawing=AtlasKit.symbols.parseSymbol(JSON.stringify({symbols:[data]}));
  // Measure only the validated tree. Anchor translation is part of the art.
  const xml='<svg xmlns="http://www.w3.org/2000/svg" xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape">'+AtlasKit.symbols.artwork(drawing)+'</svg>';
  const svg=new DOMParser().parseFromString(xml,'image/svg+xml').documentElement;
  if(svg.localName!=='svg')throw Error('The drawing cannot be measured.');
  svg.style.cssText='position:fixed;left:-6000px;top:-6000px;visibility:hidden';
  document.body.append(svg);
  try{
   const {x,y,width,height}=svg.getBBox();
   if(!(width>0&&height>0&&Number.isFinite(width+height+x+y)))throw Error('The drawing has no visible extent.');
   const margin=Math.max(width,height)*.052;
   return {name:drawing.name,drawing,kind:'place',size:86,viewBox:[x-margin,y-margin,width+2*margin,height+2*margin]}
  }finally{svg.remove()}
 }
 $('symbolFile').onchange=async e=>{
  const files=Array.from(e.target.files);e.target.value='';
  if(!files.length)return;
  try{
   if(files.reduce((a,f)=>a+f.size,0)>25e6)throw Error('Import up to 25 MB of Symbol Editor JSON at a time.');
   const all=[];
   for(const f of files){
    const data=JSON.parse((await f.text()).replace(/^\uFEFF/,''));
    if(!Array.isArray(data?.symbols)||!data.symbols.length)throw Error('Choose a Symbol Editor JSON file.');
    for(const spec of data.symbols)all.push(importDrawing(spec))
   }
   ui.imported.unshift(...all);ui.query='';
   if(ui.selected&&ui.map.byId(ui.selected)?.type==='place'&&all.length===1){
    commit(m=>m.assign(m.byId(ui.selected).value,all[0]))
   }else{
    ui.stamp=all[0];ui.placeSize=ui.stamp.size;choose('place')
   }
   tell('Imported '+all.length+(all.length===1?' drawing.':' drawings.'))
  }catch(e){error(e)}
 };
 const kinds={land:'Coast & islands',lake:'Lakes',wood:'Woodland & relief',area:'Overlays',road:'Roads',
  river:'Rivers',sea:'Sea lanes',place:'Places',label:'Lettering'};
 function newLayer(role,selected){
  const n=input(),kind=select(Object.entries(kinds),role||'area',()=>{});
  kind.disabled=!!selected;
  const make=button('Create layer',()=>{
   if(commit(m=>{
    const key=m.createLayer(n.value,kind.value);
    if(selected)m.setLayer(selected,key);
    return key
   },key=>ui.layer=key)){close();tell('New '+kind.selectedOptions[0].label.toLowerCase()+' go to '+n.value+'.')}
  },'plus','primary');
  modal('New layer',field('Name',n),field('Drawing type',kind),
   p(selected?'Move this item and draw new items of its type on this layer.':'New items of this type will use the new layer. Choose another destination in the drawing controls.'),
   row(button('Cancel',close,null,'outline'),make));n.focus()
 }
 function layerField(k,item){
  const m=ui.map,role=m.role(k),named=!!item;
  if(!Object.hasOwn(kinds,role))return;
  const layers=m.layerChoices(role),group=role==='place'||role==='label';
  if(!item&&!layers.some(l=>m.editor.roles[l.id]))return;
  const list=layers.map(l=>[l.id,l.name||l.id]);
  if(group)list.unshift(['','Ungrouped']);
  const current=named?(item.layer?.id||item.value.layer||''):(m.editor.targets[role]||list[0]?.[0]||'');
  if(current&&!list.some(([k])=>k===current))list.unshift([current,current]);
  const choices=select(list,current,key=>commit(d=>{
   if(named)d.setLayer(item.value.id,key);
   else d.editor.targets[role]=key
  }));
  choices.setAttribute('aria-label',named?'Item layer':'Draw on layer');
  const add=iconButton('plus','New '+kinds[role].toLowerCase()+' layer',()=>newLayer(role,item?.value.id));
  const r=el('div',null,'line');r.append(choices,add);
  host.append(head(named?'Layer':'Draw on'),r)
 }
 function importSurvey(){
  const file=el('input');file.type='file';file.accept='.geojson,.json,application/geo+json,application/json';
  const name=input();name.placeholder='Survey name';
  file.onchange=()=>{if(!name.value&&file.files[0])name.value=file.files[0].name.replace(/\.geojson$|\.json$/i,'')};
  const extents=el('div',null,'tiles');
  const coordinates=['West','South','East','North'].map(k=>{
   const n=input('',null,'number');extents.append(field(k,n));return n
  });
  extents.hidden=true;
  const frame=select([['local','Drawing coordinates'],['geo','Longitude and latitude']],'local',k=>extents.hidden=k==='local');
  const go=button('Import layer',async()=>{
   const source=file.files[0];
   try{
    if(!source||source.size>12e6)throw Error('Choose a GeoJSON file up to 12 MB.');
    const data=JSON.parse((await source.text()).replace(/^\uFEFF/,''));
    const options=frame.value==='local'?{coordinates:'local'}:{bbox:coordinates.map(n=>n.valueAsNumber)};
    if(commit(m=>m.importSurvey(name.value,data,options),id=>ui.layer=id)){close();tell('Survey added as a separate layer.')}
   }catch(e){error(e)}
  },'folder','primary');
  modal('Import GeoJSON',field('Feature collection',file),field('Layer name',name),field('Coordinate frame',frame),extents,
   p('Artwork on a survey stays together as an overlay. Trace a road or river separately to allow journeys.'),
   row(button('Cancel',close,null,'outline'),go))
 }
 function layers(){
  title.textContent='Layers';
  actions.append(iconButton('plus','New layer',()=>newLayer(ui.map.role(tool()))),iconButton('close','Return to drawing controls',()=>toggle('layers')));
  const m=ui.map,list=el('div',null,'list');
  let active;
  const all=[...m.layers,...m.world.groups||[]];
  for(const l of all)if(l.id===ui.layer)active=l;
  for(const l of all.slice().reverse()){
   const n=el('div',null,'layer'),name=l.name||l.id;
   const locked=m.editor.locked.includes(l.id);
   const v=iconButton(l.visible===false?'hide':'show',(l.visible===false?'Show ':'Hide ')+name,()=>commit(()=>{
    l.visible=l.visible===false;
    if(!l.visible&&m.byId(ui.selected)?.layer?.id===l.id)ui.selected=null
   }));
   if(l.visible===false)v.className='off';
   const label=button(name,()=>{ui.layer=active===l?null:l.id;ui.panel(true)},null,'name');
   label.title=name;pressed(label,active===l);
   const lock=iconButton(locked?'locked':'unlocked',(locked?'Unlock ':'Lock ')+name,()=>commit(()=>{
    if(locked)m.editor.locked=m.editor.locked.filter(id=>id!==l.id);
    else{m.editor.locked.push(l.id);if(m.byId(ui.selected)?.layer?.id===l.id)ui.selected=null}
   }));
   pressed(lock,locked);n.append(v,label,lock);list.append(n);
   if(l===active){
    const i=m.layers.indexOf(l);
    const up=iconButton('up','Raise layer',()=>commit(m=>m.reorder(l.id,1)));
    const down=iconButton('down','Lower layer',()=>commit(m=>m.reorder(l.id,-1)));
    up.disabled=i<0||i===m.layers.length-1;down.disabled=i<=0;
    const rename=input(name,v=>commit(()=>{if(v.trim()){l.name=v.trim();label.textContent=l.name;label.title=l.name}}));
    rename.setAttribute('aria-label','Layer name');
    list.append(rename,
     activeRange('Opacity',l.opacity??1,0,1,.02,val=>l.opacity=val,percent,true),
     buttons(up,down,button('Find items',()=>{ui.filterLayer=l.id;toggle('find')})))
    if(l.features?.length&&l.features.every(f=>!f.d&&!f.path))list.append(action('Save GeoJSON',()=>{
     try{download(l.id+'.geojson',JSON.stringify(m.exportSurvey(l.id)),'application/geo+json')}catch(e){error(e)}
    },'download'));
    if(m.editor.roles[l.id]||m.editor.surveys?.[l.id])list.append(action('Remove layer',()=>{
     commit(d=>d.removeLayer(l.id),()=>ui.layer=null)
    },'delete'));
   }
  }
  host.append(p('Top layers draw last. Click a name for order and opacity. The eye sets opening visibility. Locks apply here only.'),list,
   action('Import GeoJSON',importSurvey,'folder'),head('Reader'),
   box('Place drawings',m.art.theme.showIcons!==false,v=>commit(()=>m.art.theme.showIcons=v)),
   box('Lettering',m.art.theme.showLabels!==false,v=>commit(()=>m.art.theme.showLabels=v)),
   box('Location pins',m.art.theme.showPins!==false,v=>commit(()=>m.art.theme.showPins=v)))
 }
 function find(focus=true){
  title.textContent='Find on map';
  const m=ui.map;
  const filter=input('',null,'search');filter.placeholder='Search the sheet…';filter.setAttribute('aria-label','Find on map');
  const panel=el('div',null,'list');
  const all=[...m.world.places,...m.world.labels,...m.layers.flatMap(l=>l.features.filter(f=>m.shapes[f.id]))];
  const choices=select([['','All objects'],['place','Places'],['label','Lettering'],...[...m.layers,...m.world.groups||[]].map(l=>[l.id,l.name||l.id])],
   ui.filterLayer||'',()=>show());
  choices.setAttribute('aria-label','Filter by layer');
  ui.filterLayer=null;
  function show(){
   panel.replaceChildren();
   for(const v of all){
    const item=m.byId(v.id),s=item.shape,k=names[s?.tool]||v.kind;
    const name=v.name||names[s?.tool]||v.id;
    if(choices.value&&![item.layer?.id,v.layer,item.type].includes(choices.value))continue;
    if(!(name+' '+k+' '+v.id).toLowerCase().includes(filter.value.toLowerCase()))continue;
    const active=m.editable(v.id)&&(!item.layer||m.visible(item.layer,ui.era))&&m.visible(v,ui.era);
    const b=button(name,()=>{
     choose('select',v.id);if(compact.matches)ui.collapsed=true;
     if(s){
      const [x,y,w,h]=AtlasDraft.boundsOf(s.nodes);board.center=[x+w/2,y+h/2];
      board.zoom=Math.max(1,Math.min(3,board.w/(board.fit*(w+150*m.unit)),board.h/(board.fit*(h+150*m.unit))))
     }else{board.center=[v.x,v.y];board.zoom=Math.max(2,board.zoom)}
     board.adjust();redraw()
    },null,'record');
    b.disabled=!active;
    b.append(el('small',(k||'item')+(active?'':' · hidden or locked')));
    panel.append(b)
   }
   if(!panel.children.length)panel.append(p('No editable items match.'))
  }
  filter.oninput=show;host.append(filter,choices,panel);
  show();if(focus)filter.focus()
 }
 function simple(){
  if(ui.tool==='select'){
   const v=ui.map.byId(ui.selected);
   if(v)return details(v);
   title.textContent='Select';
   host.append(p('Choose a place, label or stroke on the sheet to edit it. Use Find to pick overlapping items.'),
    action('Find on map',()=>toggle('find'),'find'),action('Layers',()=>toggle('layers'),'layers'),
    head('Draw'),action('Paint terrain',()=>choose('terrain'),'terrain'),action('Add places',()=>choose('place'),'place'))
  }else if(ui.tool==='label'){
   title.textContent='Label';
   const n=input(ui.labelName);n.placeholder='New label';n.oninput=()=>ui.labelName=n.value;
   host.append(field('Lettering',n),p('Click to set the centre of a label. Select it to change size, angle, spacing and ink.'))
  }else if(ui.tool==='measure'){
   title.textContent='Measure';
   host.append(p('Click points or drag a route. Finish the line to use its known distance as the scale for the map.'),
    head('Sheet scale'),p('100 map units · '+amount(100)),
    p('Use Preview → Journey to check travel along your roads and rivers.'));
   if(ui.finished)host.append(head('Measured line'),el('h3',amount(length(ui.path.map(q=>q.point)))),
    action('Clear measurement',()=>{clearPath();redraw()},'close'))
  }else{
   title.textContent='Pan';
   host.append(p('Drag to move the sheet. Use the wheel or pinch to zoom. Hold Space to pan with any drawing tool.'),
    action('Fit whole map',()=>board.reset(),'fit'))
  }
 }
 ui.panel=(keep=false)=>{
  const top=host.scrollTop;
  actions.replaceChildren();host.replaceChildren();
  if(ui.page==='layers')layers();
  else if(ui.page==='find')find(!keep);
  else if(ui.tool==='terrain')terrain();
  else if(ui.tool==='place')places();
  else if(ui.tool==='reference')reference();
  else if(isLine(ui.tool))routes();
  else simple();
  if(ui.page==='tools'){
   const item=ui.map.byId(ui.selected);
   layerField(item?.shape?.tool||item?.type||tool(),item)
  }
  host.scrollTop=keep?top:0
 };
 ui.panel()
})();
