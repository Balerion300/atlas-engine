'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const Project=require('../editor/project.js'),coastPair=require('../editor/coast-pair.js');
const {open,rebase,digest,inputs}=require('../src/linked.cjs');

const hill='spire-hill';
const move={type:'move',side:0,id:hill,point:[350,256],pair:true};
const account={type:'facts',side:0,id:hill,era:'charter',values:{holder:'Beacon wardens'},reason:'Charter copy'};
const site=(config,id=hill,side=0)=>config.maps[side].world.places.find(p=>p.id===id);
const fresh=source=>({...structuredClone(source),revision:'survey-2'});
const read=file=>fs.readFileSync(file,'utf8');
const save=review=>assert.equal(review.accept(review.token),review.revision);
function propose(session,...edits){
 const project=new Project(session.config);
 for(const edit of edits)project.apply(edit);
 return session.review(project.json())
}
function scratch(t){
 const root=fs.realpathSync(os.tmpdir()),dir=fs.mkdtempSync(path.join(root,'atlas-rebase-'));
 const file=path.join(dir,'ledger.json');
 t.after(()=>{
  assert.equal(path.dirname(dir),root);assert.match(path.basename(dir),/^atlas-rebase-\w+$/);
  assert.equal(fs.realpathSync(dir),dir);assert(!fs.lstatSync(dir).isSymbolicLink());
  const files=fs.readdirSync(dir);
  let bytes=0;
  for(const name of files){
   assert.match(name,/^(?:ledger\.json(?:\.lock)?|\.ledger\.json\.[a-f0-9-]+\.tmp)$/);
   const entry=path.join(dir,name),stat=fs.lstatSync(entry);
   assert(stat.isFile());assert.equal(fs.realpathSync(entry),entry);
   bytes+=stat.size;fs.unlinkSync(entry)
  }
  fs.rmdirSync(dir);assert(!fs.existsSync(dir));
  t.diagnostic('Removed '+bytes+' bytes of temporary rebase fixtures.');
  assert(files.every(name=>name==='ledger.json'),'A lock or intermediate file was left behind.')
 });
 return file
}

test('a separately approved rebase preserves unrelated corrections and the previous generation',t=>{
 const file=scratch(t),source=coastPair(),next=fresh(source);
 assert.throws(()=>rebase(next,file),/accepted ledger/);assert(!fs.existsSync(file));
 const first=propose(open(source,file),move);save(first);
 const second=propose(open(source,file),account);save(second);
 const prior=open(source,file),oldRestore=prior.review(null);
 const before=read(file);
 site(next,'saltbell').description='Pilot records revised.';
 assert.throws(()=>open(next,file),/source has changed/);
 assert.throws(()=>rebase(source,file),/new source revision/);
 const review=rebase(next,file),sameReview=rebase(structuredClone(next),file);
 assert.equal(review.token,sameReview.token);assert.notEqual(review.token,second.token);
 assert.match(review.log,/Rebase 2/);assert.match(review.log,/Charter copy/);
 assert.match(review.log,/available for rollback/);
 assert.equal(review.staged.resolve(0,hill,'charter').holder,'Beacon wardens');
 assert.equal(review.staged.point(0,'saltbell').description,'Pilot records revised.');
 assert.deepEqual(Project.xy(review.staged.point(1,hill)),[353,250]);
 assert.throws(()=>review.accept(oldRestore.token),/review code/);
 assert.equal(read(file),before);
 review.staged.edits[0].point[0]=431;
 save(review);
 assert.throws(()=>save(sameReview),/Another review/);
 assert.throws(()=>save(oldRestore),/Another review/);
 assert.throws(()=>open(source,file),/source has changed/);
 const session=open(next,file);
 assert.equal(session.config.revision,review.revision);assert.notEqual(session.config.draftKey,prior.config.draftKey);
 assert.deepEqual(session.applied.edits,[move,account]);assert(session.canUndo);
 save(session.review(null));
 const restored=open(next,file);
 assert.deepEqual(restored.applied.edits,[move]);
 assert.equal(restored.applied.point(0,'saltbell').description,'Pilot records revised.');
 assert.equal(restored.applied.resolve(0,hill,'charter').holder,'Glasswater Guild')
});

test('browser recovery and review codes change even when restoring the original survey',t=>{
 const file=scratch(t),source=coastPair(),original=open(source,file);
 assert.equal(original.config.draftKey,source.revision);
 const first=propose(original,move);save(first);
 const saved=open(source,file);assert.equal(saved.config.draftKey,open(source,file).config.draftKey);
 save(saved.review(null));
 const restored=open(source,file);assert.equal(restored.config.revision,source.revision);
 const again=propose(restored,move);
 assert.notEqual(again.token,first.token);assert.throws(()=>again.accept(first.token),/review code/);
 save(again);const repeated=open(source,file);
 assert.equal(repeated.config.revision,saved.config.revision);
 const keys=[original,saved,restored,repeated].map(s=>s.config.draftKey);
 assert(keys.every(Boolean));assert.equal(new Set(keys).size,keys.length)
});

test('guard the registered charts, survey point, dated source fields, art and link membership',t=>{
 const file=scratch(t),source=coastPair();
 const icon={type:'icon',side:0,id:hill,key:'fort',era:'survey'};
 save(propose(open(source,file),move,account,icon));
 const before=read(file),ledger=JSON.parse(before);
 assert.equal(ledger.format,'atlas-ledger/2');
 assert(!before.includes('Keepers of the Beacon'));assert(!before.includes('"features"'));
 assert(Object.values(ledger.guards.current).every(v=>/^[a-f0-9]{64}$/.test(v)));
 const conflicts=[
  c=>{c.maps[1].world.id=c.maps[1].art.world='other-chart'},
  c=>c.maps.reverse(),
  c=>c.maps[0].world.milesPerUnit*=2,
  c=>c.maps[1].world.bounds[0]-=1,
  c=>site(c,hill,1).x+=1,
  c=>site(c).dates.charter.holder='Different wardens',
  c=>c.maps[0].art.shields[hill].survey='shield-wave',
  c=>c.maps[0].art.symbols.fort=structuredClone(c.maps[0].art.symbols.tower),
  c=>c.links=c.links.filter(k=>k!==hill)
 ];
 for(const change of conflicts){
  const next=fresh(source);change(next);
  assert.throws(()=>rebase(next,file),/Rebase conflict/);
  assert.equal(read(file),before)
 }
 const damaged=JSON.parse(before);delete damaged.guards.current[Object.keys(damaged.guards.current)[0]];
 fs.writeFileSync(file,JSON.stringify(damaged));
 assert.throws(()=>rebase(fresh(source),file),/outside the review tool/)
});

test('an anchor protects its original drawing during review and rebase',t=>{
 const file=scratch(t),source=coastPair(),anchor={type:'anchor',side:0,id:hill,era:'*',anchor:[.93,.12]};
 save(propose(open(source,file),anchor));
 assert.deepEqual(open(source,file).applied.resolve(0,hill,'survey').anchor,anchor.anchor);
 const changed=fresh(source);
 changed.maps[0].art.symbols.tower.anchor=[.6,.8];
 assert.throws(()=>rebase(changed,file),/Rebase conflict/);
 const unrelated=fresh(source);
 site(unrelated,hill,1).anchor=[0,.2];
 save(rebase(unrelated,file));
 const revised=open(unrelated,file);
 assert.deepEqual(revised.applied.resolve(0,hill,'charter').anchor,anchor.anchor);
 assert.deepEqual(revised.applied.resolve(1,hill,'charter').anchor,[0,.2]);
 save(revised.review(null));assert.equal(open(unrelated,file).count,0)
});

test('the original road and river handles and the painted tributary remain registered',t=>{
 const file=scratch(t),source=coastPair(),road='Ridge road';
 const route=(kind,key,index,point)=>({type:'route',side:0,pair:kind!=='channel',edit:{kind,key,action:'move',index,point}});
 const edits=[route('road',road,5,[392,267]),route('river','brook',4,[441,139]),
  route('channel','streams/id/east-fork',2,[540,223])];
 save(propose(open(source,file),...edits));
 const checks=[
  m=>m.world.roads[road][1][0]++,
  m=>m.editor.shapes['ridge-road'].nodes[2][1]++,
  m=>m.editor.shapes.brook.nodes[4][1]++,
  m=>m.world.rivers.reaches.brook.points[3][0]++,
  m=>m.world.layers.find(l=>l.id==='streams').features[1].points[8][0]++,
  m=>m.editor.shapes['east-fork'].nodes[1][0]++
 ];
 for(const change of checks){
  const next=fresh(source);change(next.maps[0]);
  assert.throws(()=>rebase(next,file),/Rebase conflict/)
 }
 const next=fresh(source);
 site(next,'highmere').description='Amended harbour notes.';
 const review=rebase(next,file);save(review);
 assert.deepEqual(open(next,file).applied.edits,edits)
});

test('a move also guards the road attached to that place even without an explicit road edit',t=>{
 const file=scratch(t),source=coastPair();save(propose(open(source,file),move));
 const next=fresh(source);
 next.maps[0].editor.shapes['ridge-road'].nodes[1][1]+=2;
 assert.throws(()=>rebase(next,file),/road Ridge road/)
});

test('a revised brush scale, shoreline or label cannot silently change a painted edit',t=>{
 const file=scratch(t),source=coastPair();
 source.terrain=[{landLayer:'coast',insertBefore:'streams',brushUnit:1}];
 const overlay={type:'paint',side:0,tool:'area',name:'Orchard',
  points:[[300,210],[335,200],[360,227]],smooth:0};
 const label={type:'label',side:0,id:'hills',point:[379,52],name:'Lantern Hills',size:18};
 save(propose(open(source,file),overlay,label));
 for(const change of [
  c=>c.terrain[0].brushUnit=.5,
  c=>c.maps[0].world.layers.find(l=>l.id==='coast').features[0].points[0][0]++,
  c=>c.maps[0].world.labels.find(l=>l.id==='hills').name='Revised hills'
 ]){
  const next=fresh(source);change(next);
  assert.throws(()=>rebase(next,file),/Rebase conflict/)
 }
 const next=fresh(source);site(next,'highmere').description='Amended harbour notes.';
 save(rebase(next,file));
 assert.equal(open(next,file).applied.maps[0].byId('hills').value.name,label.name)
});

test('an incompatible rollback is disclosed and withheld without losing valid active edits',t=>{
 const file=scratch(t),source=coastPair();
 save(propose(open(source,file),account));
 save(propose(open(source,file),{type:'offset',side:0,id:'highmere',offset:[3,6]}));
 save(open(source,file).review(null));
 const next=fresh(source);site(next,'highmere').name='Highmere Fort';
 const before=read(file),review=rebase(next,file);
 assert.match(review.log,/dropped on acceptance/);assert.match(review.log,/highmere/);
 assert.equal(read(file),before);
 save(review);
 const result=open(next,file);
 assert.deepEqual(result.applied.edits,[account]);assert(!result.canUndo);
 assert.throws(()=>result.review(null),/no previous/i)
});

test('source identity excludes the tour but covers registered maps, links, channels and terrain',t=>{
 const file=scratch(t),source=coastPair();delete source.revision;
 source.terrain=[{groups:[{id:'fields'}]}];
 const first=open(source,file);
 assert.equal(first.config.revision,inputs(source));
 save(propose(first,{type:'base',side:0,hide:['fields']}));
 const presentation={...source,title:'Another title',focus:{},trips:[],review:{enabled:true}};
 assert.equal(inputs(presentation),inputs(source));
 assert.equal(open(presentation,file).count,1);
 for(const change of [s=>s.channels[1]=[],s=>s.links.pop(),s=>s.maps[1].world.name='New title',s=>s.terrain[0].groups[0].name='Revised fields']){
  const next=structuredClone(source);change(next);assert.throws(()=>open(next,file),/source has changed/)
 }
 const revised=structuredClone(source);revised.terrain[0].groups[0].name='Changed fields';
 assert.throws(()=>rebase(revised,file),/background/);
 const next=fresh(source),review=rebase(next,file);site(next,'highmere').name='Another edit during review';
 assert.throws(()=>save(review),/since review/);
 assert.equal(open(source,file).count,1)
});

test('older accepted changes are readable, but a new review on the registered source must establish their baseline',t=>{
 const file=scratch(t),source=coastPair(),next=fresh(source);
 const old={format:'atlas-ledger/1',project:source.id,source:source.revision,current:[move],previous:[]};
 old.checksum=digest([old.project,old.source,old.current,old.previous]);
 fs.writeFileSync(file,JSON.stringify(old));
 const original=open(source,file);
 assert.equal(original.count,1);
 assert.throws(()=>rebase(next,file),/original source fingerprints/);
 const changed=structuredClone(source);site(changed).x+=5;
 save(propose(original,account));
 assert.throws(()=>open(changed,file),/source has changed/);
 assert.throws(()=>rebase(changed,file),/new source revision/);
 save(rebase(next,file));
 assert.equal(open(next,file).count,2)
});
