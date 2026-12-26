'use strict';
const Studio=(()=>{
 const $=id=>document.getElementById(id);
 const {ink,isLine,stamps,slug}=AtlasDraft;
 const names={select:'Select',pan:'Pan',terrain:'Terrain',place:'Places',road:'Road',river:'River',sea:'Sea lane',label:'Label',measure:'Measure',reference:'Reference'};
 const shortcuts={v:'select',h:'pan',t:'terrain',p:'place',r:'road',w:'river',b:'sea',l:'label',m:'measure',i:'reference'};
 const compact=matchMedia('(max-width:760px)');
 const drawer=matchMedia('(max-width:760px) and (min-width:591px), (max-width:590px) and (max-height:569px)');
 const ui={map:AtlasDraft.sample(),era:'survey',page:'tools',tool:'terrain',terrain:'wood',grid:false,snap:true,
  path:[],trail:null,hover:null,selected:null,handle:-1,stamp:stamps.castle,placeSize:stamps.castle.size,
  imported:[],placeName:'',labelName:'',smooth:{road:0,sea:.75,river:.88,land:.64,lake:.86,area:0},
  style:{},route:{road:true,river:true},history:[],future:[],dirty:false,canStore:true,
  collapsed:drawer.matches,ref:null};
 const board=new AtlasBoard($('sheet'),$('drawing'),ui);
 ui.brush=ui.map.brush;
 const el=(tag,text,cl)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cl)n.className=cl;return n};
 function button(name,run,icon,cl=''){
  const b=el('button',null,cl);b.type='button';b.onclick=run;
  if(icon)b.append(penIcon(icon));if(name)b.append(el('span',name));return b
 }
 function iconButton(key,title,run){
  const b=button('',run,key);b.title=title;b.setAttribute('aria-label',title);return b
 }
 function pressed(b,on){b.setAttribute('aria-pressed',String(!!on))}
 function field(label,control){
  const l=el('label',null,'field');l.append(el('span',label),control);return l
 }
 function editField(fn){
  // Keep the neighbouring input under a pointer when a text field
  // commits on blur. The control pane can stay in place for this change.
  ui.fieldChange=true;
  try{return fn()}finally{ui.fieldChange=false}
 }
 function input(value='',change,type='text'){
  const n=el('input');n.type=type;n.value=value;n.autocomplete='off';
  if(change)n.onchange=()=>{
   const run=()=>change(type==='number'?n.valueAsNumber:n.value,n);
   if(type==='text'||type==='number')editField(run);else run()
  };
  if(type==='text')n.maxLength=180;
  if(type==='number')n.step='any';
  return n
 }
 function select(items,key,change){
  const n=el('select');
  for(const [id,title] of items)n.add(new Option(title,id));
  n.value=key;n.onchange=()=>change(n.value);return n
 }
 function row(...children){const n=el('div',null,'row');n.append(...children);return n}
 function box(label,on,run){
  const c=input('',()=>run(c.checked),'checkbox');c.checked=on;
  const n=el('label',null,'check');n.append(c,el('span',label));return n
 }
 function range(label,value,min,max,step,live,format=String,done){
  const ctrl=input(value,null,'range');Object.assign(ctrl,{min,max,step,value});
  ctrl.setAttribute('aria-label',label);
  const title=el('span',label),out=el('output',format(value)),wrap=el('label',null,'range');
  title.append(out);wrap.append(title,ctrl);
  ctrl.oninput=()=>{out.textContent=format(+ctrl.value);live(+ctrl.value)};
  if(done)ctrl.onchange=()=>done(+ctrl.value);
  return wrap
 }
 const status=(msg,warning=false)=>{$('storage').textContent=msg;$('storage').classList.toggle('warn',warning)};
 let timeout;
 function tell(text,error=false){
  clearTimeout(timeout);
  const b=$('message');b.hidden=false;b.classList.toggle('error',error);b.textContent=text;
  timeout=setTimeout(()=>{b.hidden=true},error?5500:2700)
 }
 function error(e){
  const msg=e.message||String(e);
  if($('modal').open){
   let warn=$('content').querySelector('.error');
   if(!warn){warn=el('p',null,'error');warn.setAttribute('role','alert');$('content').append(warn)}
   warn.textContent=msg;warn.scrollIntoView({block:'nearest'})
  }else tell(msg,true)
 }
 const tool=()=>ui.tool==='terrain'?ui.terrain:ui.tool;
 ui.lineStyle=k=>{
  if(k==='measure')return {stroke:'#ae3828',width:2.4,screen:true};
  const base=ink.styles[k]||{},s=ui.map.unit;
  return {...base,width:ink.round((base.width??1)*s),...(base.dash?{dash:base.dash.map(n=>ink.round(n*s))}:{}),...ui.style[k]}
 };
 function length(line){return line.slice(1).reduce((sum,p,i)=>sum+ink.distance(p,line[i]),0)}
 function amount(units){
  const scale=ui.map.world.milesPerUnit;
  return ((scale||1)*units).toLocaleString('en-US',{maximumFractionDigits:2})+(scale?' mi':' units')
 }
 function hint(){
  const k=tool();
  if(ui.path.length)return k==='measure'?'Click to extend. Finish to calibrate the scale.':'Click to add bends. Double-click or press Enter to finish.';
  if(ui.selected&&ui.tool==='select'){
   const s=ui.map.shapes[ui.selected];
   return s?'Drag handles to reshape. Double-click a segment to add a handle.':'Drag to move. Use the controls to edit this item.'
  }
  if(k==='erase')return 'Drag to clear painted terrain. Locked layers are protected.';
  if(ink.brushes.includes(k))return 'Click to stamp or drag to paint. Hold Space to pan.';
  if(ink.surfaces.includes(k))return 'Drag an outline or click its corners. Finish closes the shape.';
  return {place:'Click to place a symbol. Choose Select to move it.',label:'Click the map to add lettering.',
   select:'Select a place, label or stroke to edit it. Drag empty water to pan.',pan:'Drag to pan. Scroll to zoom at the pointer.',
   road:'Click a place or road to join it. Drag or click to draw.',
   river:'Draw downstream. End on a river to join it.',sea:'Start and finish at different ports.',
   measure:'Click or drag a route to measure. Finish to set the scale.',
   reference:'Drag your reference to align it. Hold Space to pan.'}[k]||''
 }
 function live(){
  const {path,trail,hover}=ui;
  const k=tool(),active=path.length>0;
  $('pathActions').hidden=!active;
  if(active){
   const ps=path.map(q=>q.point);
   if(hover&&!ui.finished)ps.push(hover.point);
   if(trail)ps.push(...trail);
   $('distance').textContent=amount(length(ink.curve(ps,ui.smooth[k])));
   $('finish').disabled=path.length<(k==='measure'?2:AtlasDraft.min(k));
   $('finish').textContent=ui.finished?'Set scale':'Finish'
  }
  $('coords').textContent=hover&&AtlasBoard.inside(hover.point,ui.map.world.bounds)?hover.point.map(n=>Math.round(n)).join(' , '):'';
  $('hint').textContent=hint()
 }
 board.onPaint=()=>{$('zoom').textContent=Math.round(board.zoom*100)+'%'};
 function chrome(){
  const w=ui.map.world;
  $('mapName').textContent=w.name;
  $('date').hidden=w.eras.length<2;
  $('date').replaceChildren(...w.eras.map(k=>new Option((compact.matches&&w.compactEraNames?.[k])||w.eraNames?.[k]||k,k)));$('date').value=ui.era;
  $('undo').disabled=!ui.history.length&&!ui.path.length;$('redo').disabled=!ui.future.length||!!ui.path.length;
  for(const b of $('tools').children)pressed(b,b.dataset.tool===ui.tool);
  for(const k of ['snap','grid'])pressed($(k),ui[k]);
  for(const k of ['layers','find'])pressed($(k),ui.page===k&&!ui.collapsed);
  document.body.classList.toggle('collapsed',ui.collapsed);
  $('drawing').style.cursor=ui.tool==='select'?'default':['pan','reference'].includes(ui.tool)?'grab':'crosshair';
  live()
 }
 function redraw(keep=false){
  chrome();ui.panel?.(keep);board.draw()
 }
 function clearPath(){
  ui.path=[];ui.trail=null;ui.hover=null;ui.finished=false;
  chrome();board.draw(true)
 }
 function choose(k,selected=null,expand=true){
  ui.gestureCancel?.();clearPath();
  ui.tool=k;ui.page='tools';ui.selected=selected;ui.handle=-1;
  if(expand)ui.collapsed=k==='pan'||(drawer.matches&&['select','road','river','sea','measure'].includes(k)&&!selected);
  redraw();
  $('tools').querySelector('[data-tool="'+k+'"]')?.scrollIntoView({block:'nearest',inline:'nearest'})
 }
 function toggle(page){
  if(ui.page===page&&!ui.collapsed){ui.page='tools';ui.collapsed=drawer.matches}
  else {ui.page=page;ui.collapsed=false}
  redraw()
 }
 const key='atlas.map-editor.v1.'+location.pathname;
 let current=ui.map.json(),timer,saved=current,recovery;
 function persist(){
  clearTimeout(timer);
  try{
   localStorage.setItem(key,current);ui.canStore=true;
   if(ui.dirty)status('Draft saved locally')
  }catch{ui.canStore=false;status('Download to keep changes',true)}
 }
 function changed(){
  ui.dirty=current!==saved;
  $('recover').hidden=true;
  status(ui.dirty?'Editing locally':'Project saved');
  clearTimeout(timer);timer=setTimeout(persist,400);
  if(ui.fieldChange){chrome();board.draw()}else redraw(true)
 }
 function remember(history,text,id){
  history.push({text,id});
  let bytes=0;
  for(let i=history.length-1;i>=0;i--){
   bytes+=history[i].text.length;
   if((bytes>24000000||history.length-i>55)&&i<history.length-1){history.splice(0,i+1);break}
  }
 }
 function restoreText(text){
  ui.map=new AtlasDraft(JSON.parse(text));
  if(!ui.map.world.eras.includes(ui.era))ui.era=ui.map.era
 }
 function commit(fn,after){
  const selected=ui.selected;
  try{
   const result=fn(ui.map);
   ui.map.check();
   const next=ui.map.json();
   if(next!==current){
    remember(ui.history,current,selected);ui.future.length=0;current=next;
    if(after)after(result);
    changed()
   }else if(!ui.fieldChange)redraw(true);
   return true
  }catch(e){restoreText(current);ui.selected=selected;redraw(true);error(e);return false}
 }
 function undo(redo=false){
  if(ui.path.length){if(!redo){ui.path.pop();ui.finished=false;chrome();board.draw(true)}return}
  ui.gestureCancel?.();
  const item=(redo?ui.future:ui.history).pop();if(!item)return;
  remember(redo?ui.history:ui.future,current,ui.selected);
  current=item.text;restoreText(current);
  ui.selected=ui.map.byId(item.id)?item.id:null;ui.handle=-1;
  if(ui.selected)ui.tool='select';
  ui.page='tools';changed()
 }
 function download(name,content,type){
  const a=el('a');a.href=URL.createObjectURL(new Blob([content],{type}));a.download=name;
  document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
 }
 function save(){
  if(document.activeElement?.matches('#controls input, #controls textarea'))document.activeElement.blur();
  if(ui.path.length||ui.trail){tell('Finish or cancel the current stroke before saving.',true);return}
  download('map.json',current,'application/json');saved=current;ui.dirty=false;persist();status('Project downloaded');
  tell('Downloaded map.json · Reopen it with Open.')
 }
 function modal(title,...body){
  $('modalHeading').textContent=title;$('content').replaceChildren(...body);
  if(!$('modal').open)$('modal').showModal()
 }
 const close=()=>$('modal').close();
 function option(title,note,icon,run){
  const b=button('',run,icon,'option'),text=el('span',title);
  text.append(el('small',note));b.append(text);return b
 }
 function load(map,restored=false){
  close();clearPath();ui.gestureCancel?.();ui.map=map;ui.era=map.era;ui.brush=map.brush;
  ui.history=[];ui.future=[];ui.selected=null;ui.style={};ui.ref=null;ui.placeName='';ui.labelName='';
  $('recover').hidden=true;
  current=map.json();saved=restored?'':current;ui.dirty=restored;
  ui.stamp=stamps.castle;ui.placeSize=ui.stamp.size;ui.query='';ui.layer=null;
  const sea=map.layers.find(l=>l.id==='paper')?.features[0]?.style?.fill==='$ocean';
  ui.terrain=sea&&!map.layers.some(l=>l.id==='coast')?'land':'wood';
  status(restored?'Draft restored':'');board.images.clear();board.reset();choose('terrain');
  if(drawer.matches){ui.collapsed=true;redraw()}
 }
 function replace(map,restored=false){
  if(!ui.dirty&&!ui.path.length)return load(map,restored);
  modal('Replace the current map?',el('p','There are edits or unfinished strokes in this tab. Save the project first if you want to keep them.'),
   row(button('Cancel',close,null,'outline'),button('Replace',()=>load(map,restored),null,'primary')))
 }
 function create(){
  const name=input('Untitled map'),w=input(930,null,'number'),h=input(680,null,'number'),scale=input('',null,'number');scale.placeholder='Unknown';
  const base=select([['sea','Sea with waves'],['land','Parchment']], 'sea',()=>{});
  const form=el('form',null,'fields'),submit=button('Create map',null,'new','primary action');submit.type='submit';
  form.append(field('Map name',name),row(field('Width',w),field('Height',h)),row(field('Base sheet',base),field('Miles per unit',scale)),
   el('p','Dimensions are in drawing units. You can set the scale later with Measure.'),submit);
  form.onsubmit=e=>{
   e.preventDefault();
   try{replace(AtlasDraft.blank({name:name.value,width:+w.value,height:+h.value,scale:scale.value?+scale.value:null,paper:base.value==='land'}))}
   catch(err){error(err)}
  };
  modal('New map',form,option('Open a fresh Glass Coast','Start with the illustrated example.','terrain',()=>replace(AtlasDraft.sample())));
  name.select()
 }

 function settings(){
  const m=ui.map,w=m.world,n=input(w.name),scale=input(w.milesPerUnit??'',null,'number');scale.placeholder='Unknown';
  const date=select(w.eras.map(d=>[d,w.eraNames?.[d]||d]),w.defaultEra,()=>{});
  const credits=el('textarea');credits.rows=4;credits.value=(w.credits||[]).join('\n');
  const theme=['land','ocean','ink','wood','river','road'].map(k=>input(m.art.theme[k]||ink.theme[k],null,'color'));
  const paints=el('div',null,'tiles');
  theme.forEach((v,i)=>{const label=['Land','Water','Ink','Forest','River','Road'][i];paints.append(field(label,v))});
  const apply=button('Apply',()=>{
   if(!n.value.trim())return error(Error('Enter a map name.'));
   const ok=commit(d=>{
    d.world.name=n.value.trim();d.world.milesPerUnit=scale.value?+scale.value:null;
    d.world.defaultEra=date.value;d.world.credits=credits.value.split('\n').filter(Boolean);
    ['land','ocean','ink','wood','river','road'].forEach((k,i)=>d.art.theme[k]=theme[i].value)
   });
   if(ok)close()
  },'check','primary');
  modal('Map settings',field('Map name',n),row(field('Miles per unit',scale),field('Opening date',date)),
   el('p',w.bounds[2]+' × '+w.bounds[3]+' units · Calibrate a known distance with Measure.'),
   paints,field('Credits · one per line',credits),row(button('Cancel',close,null,'outline'),apply))
 }
 function calibrate(){
  const len=length(ui.path.map(t=>t.point));
  if(!len)return error(Error('Choose points some distance apart.'));
  const miles=input('',null,'number');
  const confirm=button('Set scale',()=>{
   if(!(miles.valueAsNumber>0))return error(Error('Enter a positive distance in miles.'));
   if(commit(m=>m.world.milesPerUnit=miles.valueAsNumber/len)){close();clearPath();tell('Scale updated for every journey.')}
  },'measure','primary');
  modal('Calibrate scale',el('p','This line measures '+ink.round(len)+' map units. Enter its known distance to update the whole map.'),
   field('Known miles',miles),row(button('Cancel',close,null,'outline'),confirm));miles.focus()
 }
 let pngSymbols=!!$('symbolLibrary');
 async function distribute(kind){
  try{
   if(ui.path.length||ui.trail)throw Error('Finish or cancel the current drawing first.');
   const m=ui.map;
   m.check();
   const name=slug(m.world.name);
   if(kind==='png')download(name+'.png',await exportPNG(AtlasKit,m,ui.era),'image/png');
   else if(kind==='svg')download(name+'.svg',AtlasKit.svg(m.world,m.art,{era:ui.era}),'image/svg+xml');
   else{
    const pack=m.pack();
    if(kind==='preview')pack.world={...pack.world,defaultEra:ui.era};
    else if(pngSymbols)pack.art=await readerPictures(AtlasKit,pack.art);
    const reader=offlineReader(AtlasKit,pack);
    if(kind==='preview'){
     const frame=el('iframe');frame.title='Interactive reader preview';
     frame.setAttribute('sandbox','allow-scripts allow-downloads');frame.srcdoc=reader;
     $('proof').showModal();$('proof').append(frame)
    }else download(name+'.html',reader,'text/html')
   }
   close()
  }catch(e){error(e)}
 }
 function exportsDialog(){
  const w=ui.map.world;
  modal('Export map',
   option('Interactive reader · HTML','One offline file with search, layers, dates and journeys.','show',()=>distribute('html')),
   box('Use PNG copies of Symbol Editor drawings in HTML',pngSymbols,v=>pngSymbols=v),
   option('Layered drawing · SVG','Editable artwork for '+(w.eraNames?.[ui.era]||ui.era)+', with named Inkscape layers.','layers',()=>distribute('svg')),
   option('Project · map.json','Keep drawing controls, styles and route connections. Open here or use the file builder.','save',()=>{close();save()}),
   option('Flat image · PNG','Current date at 3,000 pixels on the long side. No interactive data.','reference',()=>distribute('png')),
   el('p','Check credits, dates and hidden layers before sharing. A reader exposes its geography, images and other vector paths. PNG copies omit the original symbol trees. Tracing references and undo history stay local.'))
 }
 function help(){
  modal('Drawing a map',el('h3','Start on paper or trace a reference'),
   el('p','New creates a blank sheet. Reference loads a local image for tracing. Use Terrain to outline a coast, then drag a brush across the land.'),
   el('p','With Places, click to stamp a town. Draw a road between two towns. A red ring confirms a connection. Trace rivers downstream, finishing on another channel for a confluence.'),
   el('p','Select a shape and drag its handles. Double-click an edge to add a handle. Use Delete to remove a handle, Escape to leave the selection.'),
   el('h3','Shortcuts'),
   el('p','V select · H pan · T terrain · E eraser · P places · R road · W river · B sea lane · L label · M measure · I reference · K layers · / search'),
   el('p','Scroll or pinch to zoom. Hold Space to pan or Alt to bypass snapping. Enter finishes a path. Backspace removes a point. Ctrl+Z undoes and Ctrl+S downloads an editable project.'),
   el('p','Save important work as map.json. Local recovery keeps one draft in this browser when storage is available. Reference images and unused imported symbols last only for this tab.'),
   button('Back to drawing',close,'check','action primary'))
 }
 function askDelete(){
  const id=ui.selected;if(!id)return;
  const item=ui.map.byId(id);
  const ok=commit(m=>m.remove(id),()=>{ui.selected=null;ui.handle=-1});
  if(ok)tell('Removed '+(item.value.name||ink.names[item.shape.tool])+'. Undo restores it.')
 }
 function copy(){
  if(!ui.selected)return;
  commit(m=>m.duplicate(ui.selected,[26/board.scale,22/board.scale]),id=>{ui.selected=id;ui.handle=-1})
 }
 function setDate(){
  ui.era=$('date').value;ui.selected=null;ui.handle=-1;clearPath();redraw()
 }
 async function file(e){
  const f=e.target.files[0];e.target.value='';if(!f)return;
  try{
   if(f.size>5e7)throw Error('Choose a map project no larger than 50 MB.');
   const map=AtlasDraft.open(await f.text());map.check();replace(map)
  }catch(e){error(e)}
 }
 $('new').onclick=create;$('open').onclick=()=>$('projectFile').click();$('projectFile').onchange=file;
 $('save').onclick=save;$('export').onclick=exportsDialog;$('preview').onclick=()=>distribute('preview');
 function endPreview(){
  // Detach the browsing context before hiding the modal. Navigating a
  // hidden, sandboxed srcdoc frame can swallow the next pointer movement.
  $('proof').querySelector('iframe')?.remove();$('proof').close()
 }
 $('return').onclick=endPreview;$('proof').oncancel=e=>{e.preventDefault();endPreview()};
 $('settings').onclick=settings;$('date').onchange=setDate;$('close').onclick=close;$('help').onclick=help;
 $('expand').onclick=()=>{ui.collapsed=false;redraw(true)};$('collapse').onclick=()=>{ui.collapsed=true;chrome()};
 $('undo').onclick=()=>undo();$('redo').onclick=()=>undo(true);
 for(const id of ['layers','find'])$(id).onclick=()=>toggle(id);
 for(const id of ['snap','grid'])$(id).onclick=()=>{ui[id]=!ui[id];chrome();board.draw()};
 $('plus').onclick=()=>board.zoomAt(1.25);$('minus').onclick=()=>board.zoomAt(.8);
 $('fit').onclick=$('zoom').onclick=()=>board.reset();
 $('back').onclick=()=>undo();$('cancel').onclick=clearPath;
 for(const [key,name] of Object.entries(names)){
  const b=button(name,()=>choose(key),key);
  b.title=name+' ('+Object.keys(shortcuts).find(k=>shortcuts[k]===key).toUpperCase()+')';
  b.dataset.tool=key;b.id='tool-'+key;$('tools').append(b)
 }
 drawer.addEventListener('change',()=>{ui.collapsed=drawer.matches;redraw(true)});
 compact.addEventListener('change',()=>redraw(true));
 window.addEventListener('pagehide',()=>{if(ui.dirty)persist()});
 window.addEventListener('beforeunload',event=>{
  if(ui.dirty)persist();
  if(ui.dirty&&!ui.canStore||ui.path.length>0){event.preventDefault();event.returnValue=true}
 });
 try{
  const json=localStorage.getItem(key);
  if(json&&json!==current){
   recovery=AtlasDraft.open(json);
   $('recover').hidden=false;$('draftName').textContent=recovery.world.name;
   $('restore').onclick=()=>replace(recovery,true);$('dismiss').onclick=()=>{$('recover').hidden=true}
  }
 }catch{status('Use Save project',true)}
 redraw();
 return {$,ui,ink,board,tool,el,button,iconButton,pressed,field,input,editField,select,row,box,range,modal,close,option,
  chrome,redraw,live,amount,length,error,tell,commit,clearPath,choose,toggle,undo,save,help,calibrate,
  askDelete,copy,download,compact:drawer,shortcuts,rollback:()=>restoreText(current)}
})();
