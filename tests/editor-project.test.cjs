'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const Project=require('../editor/project.js'),coastPair=require('../editor/coast-pair.js');
const {open,atomic,digest,launcher}=require('../src/linked.cjs');
const travel=require('../src/travel.js');

const hill='spire-hill',ridge='Ridge road';
const move={type:'move',side:0,id:hill,point:[350,256],pair:true};
const facts={type:'facts',side:0,id:hill,era:'survey',pair:true,
 values:{name:'Spire Beacon',holder:'Harbour wardens',status:'Lit'},reason:'Survey log at Reedhaven'};
const xy=(project,side,id=hill)=>Project.xy(project.point(side,id));
const state=p=>digest([p.packs(),[...p.links],p.document(),p.report]);
const roundTrip=p=>{
 const fresh=new Project(p.config).load(p.json());
 assert.equal(state(fresh),state(p));return fresh
};
function distance(m){
 const t=travel.create(m.world,{mode:'road',era:'survey'});
 t.add('reedhaven');t.add(hill);return t.trip.distance
}

test('paired moves preserve survey differences, scale, attached roads and the two independent drawing offsets',()=>{
 const config=coastPair();config.maps[1].world.milesPerUnit=.4;
 const source=digest(config),p=new Project(config),before=state(p);
 const distances=p.maps.map(distance);
 const report=p.apply(move);
 assert.deepEqual(report.changes.map(c=>c.side),[0,1]);
 assert.deepEqual(xy(p,0),[350,256]);assert.deepEqual(xy(p,1),[348,248]);
 for(const [side,m] of p.maps.entries()){
  const i=side===0?4:3;
  assert.deepEqual(m.world.roads[ridge][i],xy(p,side));
  assert.deepEqual(m.byId('ridge-road').value.points[i],xy(p,side));
  assert(distance(m)>distances[side]);
  const delta=side===0?[10,4]:[5,2],box=config.maps[side].world.places.find(q=>q.id===hill).bounds;
  assert.deepEqual(p.point(side,hill).bounds,box.map((n,j)=>n+(delta[j]||0)))
 }
 const after=p.maps.map(distance),other=digest(p.maps[1].pack());
 p.apply({type:'offset',side:0,id:hill,offset:[-21,9]});
 p.apply({type:'size',side:0,id:hill,size:81});
 assert.deepEqual(p.resolve(0,hill,'survey').offset,[-21,9]);
 assert.equal(p.resolve(0,hill,'charter').iconSize,81);
 assert.deepEqual(p.maps.map(distance),after);assert.equal(digest(p.maps[1].pack()),other);
 roundTrip(p);
 for(let i=p.edits.length;i>0;i--)assert(p.undo());
 assert(!p.undo());
 assert.equal(state(p),before);assert.equal(digest(config),source)
});

test('a drawing can grow away from the bank at any scale without moving either pin or any road',()=>{
 const config=coastPair(),source=config.maps[0].world.places.find(p=>p.id===hill);
 source.anchor=[.92,.1];source.offset=[1,-4];
 const p=new Project(config),before=state(p),other=digest(p.maps[1].pack()),distances=p.maps.map(distance);
 const edit={type:'anchor',side:0,id:hill,era:'survey',anchor:[.05,.95]};
 for(const change of [{anchor:[-1,0]},{anchor:[0,1.1]},{anchor:[1]},{anchor:['1',0]},{anchor:[.5,NaN]},
  {anchor:undefined},{pair:true},{era:'missing'},{id:'missing'}]){
  assert.throws(()=>p.apply({...edit,...change}));assert.equal(state(p),before)
 }
 p.apply(edit);
 assert.deepEqual(p.resolve(0,hill,'survey').anchor,[.05,.95]);
 assert.deepEqual(p.resolve(0,hill,'charter').anchor,source.anchor);
 assert.deepEqual(p.resolve(0,hill,'survey').offset,[1,-4]);
 assert.deepEqual(p.maps.map(distance),distances);assert.deepEqual(xy(p,0),[340,252]);
 roundTrip(p);
 p.apply({...edit,anchor:null});assert.deepEqual(p.resolve(0,hill,'survey').anchor,source.anchor);
 assert(p.undo());assert(p.redo());assert(p.undo());
 const result=p.apply({...edit,era:'*',anchor:[0,1]});
 assert.match(result.changes[0].text,/replaces 1 dated/);
 for(const era of ['charter','survey'])assert.deepEqual(p.resolve(0,hill,era).anchor,[0,1]);
 assert.equal(p.point(0,hill).dates.survey.anchor,undefined);
 assert.equal(digest(p.maps[1].pack()),other);roundTrip(p);
 p.apply({...edit,era:'*',anchor:null});assert.equal(p.resolve(0,hill,'charter').anchor,undefined);
 assert.deepEqual(source.anchor,[.92,.1]);roundTrip(p);
 while(p.edits.length)assert(p.undo());assert.equal(state(p),before)
});

test('a refusal by the second chart preserves both charts, review notes and redo',()=>{
 const config=coastPair();
 config.maps[1].world.places.find(q=>q.id===hill).available=['charter'];
 const p=new Project(config);
 p.apply({type:'size',side:0,id:hill,size:62});p.undo();
 const before=state(p);
 assert.throws(()=>p.apply(facts),/unavailable/);
 assert.throws(()=>p.apply({...move,point:[929,252]}),/outside/);
 assert.equal(state(p),before);
 assert(p.redo());assert.equal(p.resolve(0,hill,'survey').iconSize,62);
 p.undo();p.apply({...move,pair:false});
 assert.deepEqual(xy(p,1),[343,246]);assert.equal(p.redo(),false);
 const one=new Project(coastPair());
 one.point(1,hill).dates.survey.x=345;
 assert.throws(()=>one.apply(move),/date-specific/);
 assert.deepEqual(xy(one,0),[340,252])
});

test('dated accounts, symbols and shield removals retain the other era and replay identically',()=>{
 const p=new Project(coastPair());
 assert.equal(p.apply(facts).reason,facts.reason);
 p.apply({type:'icon',side:0,id:hill,key:'castle',era:'survey',pair:true});
 p.apply({type:'shield',side:0,id:hill,key:'shield-star',era:'charter'});
 p.apply({type:'shield',side:1,id:'highmere',key:null,era:'survey',pair:true});
 for(const side of [0,1]){
  const survey=p.resolve(side,hill,'survey'),later=p.resolve(side,hill,'charter');
  for(const [key,value] of Object.entries(facts.values))assert.equal(survey[key],value);
  assert.equal(survey.icon,'castle');assert.equal(later.icon,'tower');
  assert.equal(later.name,'Spire Hill');assert.equal(later.holder,'Glasswater Guild');
  assert.equal(later.shield,side?'shield-wave':'shield-star');
  assert(!p.resolve(side,'highmere','survey').shield);
  assert.equal(p.resolve(side,'highmere','charter').shield,'shield-wave')
 }
 assert.deepEqual(p.maps[0].art.symbols.castle,p.maps[1].art.symbols.castle);
 assert.notEqual(p.maps[0].art.symbols.castle,p.maps[1].art.symbols.castle);
 const reopened=roundTrip(p);
 assert(reopened.undo());assert.equal(reopened.resolve(1,'highmere','survey').shield,'shield-wave');
 assert(reopened.redo());assert.equal(state(reopened),state(p))
});

test('placing a new fort on each survey requires an explicit match and keeps its date and drawing',()=>{
 const p=new Project(coastPair()),id='moor-gate';
 const add={type:'add',side:0,id,name:'Moor Gate',kind:'fort',point:[180,215],key:'castle',era:'survey'};
 p.apply(add);assert(!p.links.has(id));assert(!p.point(1,id));
 assert.throws(()=>p.apply({...add,side:1}),/in use/);
 assert.throws(()=>p.apply({...move,id}),/matching site/);
 const match={type:'pair',side:1,id,point:[183,216],era:'survey'};
 assert.throws(()=>p.apply({...match,era:'charter'}),/unavailable/);
 p.apply(match);assert(p.links.has(id));
 assert.equal(p.resolve(1,id,'survey').icon,'castle');assert.equal(p.resolve(1,id,'charter'),null);
 assert.equal(p.point(1,id).name,'Moor Gate');assert.equal(p.point(1,id).kind,'fort');
 assert.deepEqual(xy(p,0,id),[180,215]);assert.deepEqual(xy(p,1,id),[183,216]);
 p.undo();assert(!p.links.has(id));assert(!p.point(1,id));assert(!p.maps[1].art.symbols.castle);
 assert(p.redo());p.apply({...move,id,point:[183,217]});
 assert.deepEqual(xy(p,1,id),[186,218]);roundTrip(p)
});

test('a change file cannot broaden a survey-only place to every date on the other chart',()=>{
 const p=new Project(coastPair()),id='reef';
 p.apply({type:'add',side:0,id,name:'Reef',kind:'tower',point:[330,245],era:'survey'});
 const before=state(p),doc=p.document();
 doc.edits.push({type:'pair',side:1,id,point:[333,248],era:'*'});
 assert.throws(()=>p.load(doc),/shared date/);
 assert(!p.links.has(id));assert.equal(state(p),before)
});

test('an unassigned drawing cannot bypass artwork checks on creation or pairing',()=>{
 const p=new Project(coastPair()),id='reef',artwork={url:'media/port.svg'};
 const add={type:'add',side:0,id,name:'Reef',kind:'tower',point:[330,245],era:'survey'};
 assert.throws(()=>p.apply({...add,artwork}),/key/);
 assert(!p.point(0,id));assert.equal(p.edits.length,0);
 p.apply(add);
 const doc=p.document();
 doc.edits.push({type:'pair',side:1,id,point:[333,248],era:'survey',artwork});
 assert.throws(()=>p.load(doc),/key/);
 assert(!p.point(1,id));assert(!p.json().includes(artwork.url))
});

test('the drawing bridge installs a checked tree on both charts and rejects collisions or linked media',()=>{
 const p=new Project(coastPair()),{drawing,viewBox}=p.maps[0].art.symbols.castle;
 const artwork={drawing,viewBox},key='beacon-court';
 const op={type:'icon',side:0,id:hill,era:'charter',pair:true,key,artwork};
 p.apply(op);
 for(const [side,m] of p.maps.entries()){
  assert.equal(p.resolve(side,hill,'charter').icon,key);
  assert.equal(p.resolve(side,hill,'survey').icon,'tower');
  const item=m.art.symbols[key];
  assert.deepEqual(item.viewBox,viewBox);assert.equal(item.drawing.name,drawing.name);
  assert.equal(item.width,viewBox[2]);assert.equal(item.height,viewBox[3])
 }
 const before=state(p);
 assert.throws(()=>p.apply({...op,key:'tower'}),/already in use/);
 assert.throws(()=>p.apply({type:'icon',side:0,id:hill,era:'charter',key:'missing'}),/No drawing/);
 assert.throws(()=>p.apply({...op,artwork:{...artwork,url:'media/port.svg'}}),/Unexpected/);
 assert.throws(()=>p.apply({...op,artwork:{...artwork,viewBox:[0,0,-1,1]}}),/bounds/);
 const unsafe={...drawing,tree:[{tag:'script',attrs:{},children:[]}]};
 assert.throws(()=>p.apply({...op,artwork:{...artwork,drawing:unsafe}}),/Unsupported/);
 assert.equal(state(p),before);roundTrip(p)
});

test('terrain edits, labels and alternate route samplings survive deep undo, redo and a fresh rebuild',()=>{
 const config=coastPair();
 config.terrain=[{groups:[{id:'cliffs'},{id:'orchards'}]}];
 const p=new Project(config),initial=state(p);
 const route=(kind,key,index,point)=>p.apply({type:'route',side:0,pair:true,edit:{kind,key,action:'move',index,point}});
 route('road',ridge,5,[392,267]);route('river','brook',4,[441,139]);
 const routes=state(p);
 const paint={type:'paint',side:0,tool:'wood',name:'Glass wood',points:[[815,585],[857,593]],radius:16,size:1,density:1};
 const wood=p.apply(paint).id;assert(p.maps[0].shapes[wood]);
 p.apply({type:'erase',side:0,points:[[815,585]],radius:60,era:'survey'});
 assert(!p.maps[0].shapes[wood]);p.undo();assert(p.maps[0].shapes[wood]);p.redo();
 const id=p.apply({type:'paint',side:0,tool:'lake',points:[[28,50],[73,50],[73,90]],name:'Glass pool'}).id;
 const points=[[24,55],[68,58],[67,100]];
 p.apply({type:'shape',id,side:0,points});assert.deepEqual(p.maps[0].shapes[id].nodes,points);
 p.apply({type:'remove',id,side:0});
 p.apply({type:'label',side:1,id:'quay',point:[182,372],size:15,name:'The quay'});
 p.apply({type:'layer',side:0,id:'roads',visible:true,opacity:.6});
 assert.equal(p.maps[0].byId('ridge-road').layer.opacity,.6);
 assert.throws(()=>p.apply({type:'base',side:0,hide:['unknown']}),/background/);
 p.apply({type:'base',side:0,hide:['orchards','cliffs']});
 assert.deepEqual(p.maps[0].editor.background,['cliffs','orchards']);
 for(const [side,m] of p.maps.entries()){
  assert.deepEqual(m.world.roads[ridge][5-side],[392,267]);
  assert.deepEqual(m.byId('ridge-road').value.points,m.world.roads[ridge]);
  assert.deepEqual(m.world.rivers.reaches.brook.points[4],[441,139])
 }
 const result=state(p),count=p.edits.length;roundTrip(p);
 for(let i=count;i>2;i--)assert(p.undo());
 assert.equal(state(p),routes);assert(p.undo());assert(p.undo());assert.equal(state(p),initial);
 for(let i=0;i<count;i++)assert(p.redo());
 assert(!p.redo());
 assert.equal(state(p),result)
});

test('a foreign, stale or partly invalid change file cannot replace the active work',()=>{
 const p=new Project(coastPair());p.apply(move);
 const doc=p.document(),before=state(p);
 const invalid=[{format:'other'},{revision:'before'},{project:'other'},{maps:[]},
  {edits:[facts,{...move,point:[1,2,3]}]},{edits:[facts,{...facts,values:{x:5}}]},
  {edits:[{...move,side:2}]},{edits:[{...move,pair:'yes'}]},{edits:[{...move,reason:'x'.repeat(1201)}]},
  {edits:[{...facts,values:{name:' '}}]},{edits:[{...facts,values:{constructor:'unknown'}}]},
  {edits:[{type:'remove',side:0,id:hill}]},{edits:[{type:'label',side:0,id:hill,point:[5,5],name:'Other',size:10}]},
  {edits:[{type:'route',side:0,edit:{action:'move',kind:'road',key:ridge,index:1,point:[2,2],url:'media/ink.svg'}}]}];
 for(const change of invalid){
  assert.throws(()=>p.load({...doc,...change}));assert.equal(state(p),before)
 }
 const file=p.json();assert(!file.includes('"maps"'));assert(!file.includes('"symbols"'));
 assert.deepEqual(Project.parse('\uFEFF'+file),doc);
 doc.edits[0].point[0]=99;assert.equal(state(p),before)
});

function scratch(t){
 const root=fs.realpathSync(os.tmpdir()),dir=fs.mkdtempSync(path.join(root,'atlas-review-'));
 t.after(()=>{
  assert.equal(path.dirname(dir),root);assert.match(path.basename(dir),/^atlas-review-\w+$/);
  assert.equal(fs.realpathSync(dir),dir);assert(!fs.lstatSync(dir).isSymbolicLink());
  let bytes=0;
  for(const name of fs.readdirSync(dir)){
   assert.match(name,/^(?:ledger\.json(?:\.lock)?|\.(?:ledger\.json|occupied)\.[a-f0-9-]+\.tmp)$/);
   const file=path.join(dir,name),stat=fs.lstatSync(file);
   assert(stat.isFile());assert.equal(fs.realpathSync(file),file);
   bytes+=stat.size;fs.unlinkSync(file)
  }
  fs.rmdirSync(dir);assert(!fs.existsSync(dir));
  t.diagnostic('Removed '+bytes+' bytes of temporary ledger fixtures.')
 });
 const file=path.join(dir,'ledger.json');
 return {dir,file,read:()=>JSON.parse(fs.readFileSync(file,'utf8'))}
}

test('a review is read-only until its exact code is supplied and uses the reviewed snapshot',t=>{
 const {dir,file,read}=scratch(t),source=coastPair(),initial=digest(source);
 const session=open(source,file),edits=new Project(session.config);
 assert(!session.canUndo);assert.equal(session.count,0);
 assert.throws(()=>session.review(null),/no previous/i);
 assert.throws(()=>session.review(edits.json()),/empty/);
 edits.apply(move);
 const earlier=session.review(edits.document());
 edits.apply(facts);
 const proposal=edits.document(),review=session.review(proposal);
 assert.notEqual(earlier.token,review.token);
 assert.match(review.log,/Survey log at Reedhaven/);
 for(const {world} of source.maps)assert(review.log.includes(world.name));
 assert.throws(()=>review.accept(earlier.token),/review code/);
 assert.deepEqual(fs.readdirSync(dir),[]);
 // Callers can adjust a preview or reuse their proposal object. Neither
 // operation may rewrite the values authorized by the review code.
 proposal.edits[0].point[0]=500;review.staged.edits[0].point[0]=624;
 assert.equal(review.accept(review.token),review.revision);
 assert.deepEqual(read().current,[move,facts]);
 assert.throws(()=>earlier.accept(earlier.token),/Another review/);
 assert.deepEqual(fs.readdirSync(dir),['ledger.json']);
 const saved=open(source,file);
 assert.equal(saved.count,2);assert(saved.canUndo);
 assert.equal(saved.config.revision,review.revision);
 assert.deepEqual(xy(saved.applied,0),move.point);
 assert.throws(()=>saved.review(edits.json()),/base charts have changed/);
 const restore=saved.review(null);assert(restore.rollback);
 assert.equal(restore.accept(restore.token),source.revision);
 assert.deepEqual(read().current,[]);assert.deepEqual(read().previous,[move,facts]);
 assert.equal(state(open(source,file).applied),state(new Project(source)));
 assert.equal(digest(source),initial)
});

test('a second review extends the accepted charts and rollback replays one complete previous generation',t=>{
 const {file,read}=scratch(t),source=coastPair();delete source.revision;
 const first=open(source,file),p=new Project(first.config);
 const add={type:'add',side:0,id:'pines',name:'Pines',kind:'tower',point:[180,215],key:'tower',era:'*'};
 const pair={type:'pair',side:1,id:'pines',point:[181,219],era:'*'};
 p.apply(add);p.apply(pair);
 const a=first.review(p.json());a.accept(a.token);
 const second=open(source,file),q=new Project(second.config);
 assert(q.links.has('pines'));
 const shift={...move,id:'pines',point:[184,212]};
 q.apply(shift);
 const b=second.review(q.json());b.accept(b.token);
 const current=open(source,file);
 assert.deepEqual(read().previous,[add,pair]);assert.deepEqual(read().current,[add,pair,shift]);
 assert.deepEqual(xy(current.applied,1,'pines'),[185,216]);
 assert.equal(digest(current.applied.packs()),digest(q.packs()));
 const back=current.review(null);assert.equal(back.revision,a.revision);
 back.accept(back.token);
 assert.deepEqual(read().previous,[add,pair,shift]);assert.deepEqual(read().current,[add,pair]);
 assert.equal(digest(open(source,file).applied.packs()),digest(p.packs()));
 const changed=structuredClone(source);changed.maps[0].world.name='Later Glass Coast';
 assert.throws(()=>open(changed,file),/source has changed/);
 const edited=read();edited.previous[0].name='Different name';
 fs.writeFileSync(file,JSON.stringify(edited));
 assert.throws(()=>open(source,file),/outside the review tool/)
});

test('busy writers and failed replacements leave the ledger and existing lock alone',t=>{
 const {dir,file}=scratch(t),source=coastPair(),p=new Project(source);p.apply(move);
 const review=open(source,file).review(p.json()),lock=file+'.lock';
 fs.writeFileSync(lock,'',{flag:'wx'});
 assert.throws(()=>review.accept(review.token),{code:'EEXIST'});
 assert.deepEqual(fs.readdirSync(dir),['ledger.json.lock']);fs.unlinkSync(lock);
 review.accept(review.token);
 const before=fs.readFileSync(file,'utf8');
 const occupied=path.join(dir,'occupied');fs.mkdirSync(occupied);
 try{assert.throws(()=>atomic(occupied,'unwritten'))}
 finally{assert.equal(fs.realpathSync(occupied),occupied);fs.rmdirSync(occupied)}
 assert.equal(fs.readFileSync(file,'utf8'),before);
 assert.deepEqual(fs.readdirSync(dir),['ledger.json'])
});

test('the offline launcher preserves linked configuration and separates media roots from editor scripts',()=>{
 const config=coastPair();config.title='Glass Coast </script> survey';
 const shelf={items:[{name:'Beacon <tower>'}]};
 const html=launcher(config,{base:'media/land & sea/',assets:'../editor/',solo:'draw.html',shelf});
 assert(html.includes('<base href="media/land &amp; sea/">'));
 assert(html.includes('src="../editor/board.js"'));
 assert(html.includes('href="draw.html"'));
 for(const [id,value] of [['registered',config],['shelf',shelf]]){
  const json=html.split('type="application/json" id="'+id+'">')[1].split('</script>')[0];
  assert(!json.includes('<'));assert.deepEqual(JSON.parse(json),JSON.parse(JSON.stringify(value)))
 }
});
