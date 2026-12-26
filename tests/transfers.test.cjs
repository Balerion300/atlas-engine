'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const G=require('../editor/registration.js'),Project=require('../editor/project.js');
const {scan,carry}=require('../src/transfers.cjs');
const {example,fieldSheet}=require('../examples/glass-coast/transfer.cjs');
const svg=require('../src/svg.cjs');
const one={id:'shinglewatch',point:[470,330],reason:'The eastern shore.'};
const project=()=>new Project(fieldSheet());

test('a bulk survey gives advice without fitting any proposed sites or changing the source',()=>{
 const p=project(),snapshot=structuredClone(p.packs());
 const a=scan(p,0,'survey'),b=scan(p,0,'survey',{ids:[one.id]});
 assert.equal(a.controls,4);assert.equal(a.unit,'mi');
 assert.deepEqual(a.rows.map(r=>r.id),[one.id,'orchard-end']);
 assert.deepEqual(b.rows[0],a.rows[0]);
 assert(a.rows[0].notes.some(n=>n.code==='river'));
 assert.equal(scan(p,1,'survey').rows.length,0);
 assert.deepEqual(scan(p,0,'charter').rows.map(r=>r.id),[one.id,'new-landing']);
 assert.equal(scan(p,0,'survey',{kinds:['castle']}).rows.length,1);
 const strict=scan(p,0,'survey',{spacing:300,tolerance:0});
 assert(strict.rows.every(r=>r.notes.some(n=>n.code==='close')));
 assert(strict.rows.some(r=>r.notes.some(n=>n.code==='scatter')));
 assert.deepEqual(p.packs(),snapshot);assert.deepEqual(p.edits,[])
});

test('one date, including its detail drawing, heraldry, facts, references and only valid links, crosses charts',()=>{
 const c=fieldSheet(),src=c.maps[0],site=src.world.places.find(p=>p.id===one.id);
 site.dates.survey.status='Watch post';
 site.links=[['Field notes','field.html']];site.sources=[['Original notes','field.html'],['Ledger','ledger.html']];
 site.route=false;
 src.art.symbols['large-watch']=structuredClone(src.art.symbols.castle);
 src.art.symbols.castle.detail={symbol:'large-watch',zoom:5};
 const p=new Project(c),before=structuredClone(p.packs());
 const decisions=[{...one,review:'Check the east bank.'},{id:'orchard-end',point:[615,275],reason:'Field map.'}];
 const result=carry(p,0,'survey',decisions),q=new Project({...c,maps:result.maps,links:result.links});
 q.check();
 const v=q.resolve(1,one.id,'survey');
 assert.equal(v.name,'Shinglewatch');assert.deepEqual([v.x,v.y],one.point);
 assert.equal(v.holder,'Keepers of the Beacon');assert.equal(v.status,'Watch post');
 assert.equal(v.route,false);assert.equal(v.placementReview,'Check the east bank.');
 assert.equal(v.icon,'castle');assert.equal(v.shield,'shield-star');
 assert.equal(v.target.link,'?map=glass-coast&era=survey&place=shinglewatch');
 assert.deepEqual(v.links,[['Field notes','field.html'],['Ledger','ledger.html']]);
 assert.deepEqual(v.related,[['Orchard End','orchard-end']]);
 assert.deepEqual(q.maps[1].art.symbols['large-watch'],src.art.symbols['large-watch']);
 assert.equal(q.resolve(1,one.id,'charter'),null);
 assert.equal(q.resolve(0,one.id,'charter').shield,'shield-wave');
 assert.equal(q.links.size,6);assert.equal(scan(q,0,'survey').rows.length,0);
 for(const side of [0,1])assert.deepEqual(G.survey(q,side,'survey'),G.survey(p,side,'survey'));
 assert.deepEqual(q.maps[1].world.roads,p.maps[1].world.roads);
 result.installed[0].site.aliases.push('Another name');
 assert.deepEqual(p.packs(),before);assert.equal(p.links.size,4)
});

test('missing evidence, an occupied ID, a name collision or different artwork blocks the import',()=>{
 const p=project();
 assert.throws(()=>scan(p,0,'wrong'),/date/);
 assert.throws(()=>scan(p,0,'survey',{ids:'shinglewatch'}),/list/);
 assert.throws(()=>scan(p,0,'survey',{spacing:-1}),/nonnegative/);
 assert.throws(()=>carry(p,0,'survey',[one,one]),/Duplicate/);
 for(const id of ['absent','highmere','new-landing'])
  assert.throws(()=>carry(p,0,'survey',[{...one,id}]),/unavailable/);
 for(const point of [[1,-1],[Infinity,0],[1,681],undefined])
  assert.throws(()=>carry(p,0,'survey',[{...one,point}]),/within/);
 assert.throws(()=>carry(p,0,'survey',[{...one,reason:' '}]),/evidence/);
 assert.throws(()=>carry(p,0,'survey',[{...one,review:' '}]),/review/);
 for(const conflict of ['alias','redirect','place','note','source']){
  const config=fieldSheet(),dst=config.maps[1].world;
  if(conflict==='alias')dst.places[0].aliases=['Brook–WATCH'];
  if(conflict==='redirect')dst.redirects={[one.id]:'highmere'};
  if(conflict==='place')dst.places.push({...dst.places[0],id:one.id,name:'Other'});
  if(conflict==='note')dst.notes=[{name:'Shingle Watch',id:'maybe',unplaced:true}];
  if(conflict==='source')config.maps[0].world.places.find(p=>p.id==='orchard-end').aliases=['Shingle Watch'];
  const mixed=new Project(config);
  assert(scan(mixed,0,'survey').rows.find(r=>r.id===one.id).blocked,conflict);
  const items=conflict==='source'?[one,{...one,id:'orchard-end'}]:[one];
  assert.throws(()=>carry(mixed,0,'survey',items),/identity/)
 }
 const c=fieldSheet();c.maps[1].art.symbols.castle=c.maps[1].art.symbols.port;
 assert.throws(()=>carry(new Project(c),0,'survey',[one]),/Conflicting artwork/);
 delete c.maps[0].art.symbols.castle;
 assert.throws(()=>carry(new Project(c),0,'survey',[one]),/Missing source symbol/)
});

test('absent controls stay manual and hidden or explicitly plain artwork stays plain',()=>{
 const config=fieldSheet();config.links=['highmere'];
 config.maps[0].art.byPlace.shinglewatch={survey:'dot'};
 config.maps[1].art.defaults.castle='fort';
 config.maps[1].world.milesPerUnit=null;
 const p=new Project(config),a=scan(p,0,'survey',{ids:[one.id]});
 assert.equal(a.unit,'units');assert.equal(a.rows[0].point,null);
 assert(a.rows[0].notes.some(n=>n.code==='manual'));
 const {maps,links}=carry(p,0,'survey',[one]);
 assert.equal(new Project({...config,maps,links}).resolve(1,one.id,'survey').icon,'dot')
});

test('the Glass Coast exercise compiles with independent controls and two dated arrivals',()=>{
 const {config}=example(),p=new Project(config);
 assert.equal(p.resolve(1,one.id,'survey').x,470);
 assert.equal(G.survey(p,1,'survey').length,4);
 assert.equal(p.resolve(1,'orchard-end','survey').icon,'orchard-cottage');
 assert.equal(p.resolve(1,'orchard-end','charter'),null)
});

test('optional print leaders let crowded settlements keep distinct editable art and unchanged pins',()=>{
 const {config}=example(),{world:w,art}=config.maps[1];
 const world={...w,places:[...w.places,...Array.from({length:6},(_,i)=>({
  id:'harbour-'+i,name:'Quay '+i,kind:'port',x:470+i,y:330+i,rank:5
 }))],labels:[]};
 const out=leaderReach=>svg(world,art,{leaderReach});
 const omitted=s=>Number(s.match(/omittedFromPrintedView&quot;:(\d+)/)[1]);
 const before=out(),after=out(160);
 assert(omitted(before)>0);assert.equal(omitted(after),0);
 assert.equal(out(0),before);assert.equal(out(160),after);
 assert.match(after,/data-placement-review="Verify the bend/);
 for(const p of world.places){
  const pos=s=>s.match(new RegExp('<g id="point-'+p.id+'"[^>]*>.*?<circle[^>]+>','s'))[0];
  assert.equal(pos(before),pos(after));assert(after.includes('id="landmark-'+p.id+'"'))
 }
 assert.match(after,/id="leader-harbour-/);
 for(const v of [-10,Infinity,'yes'])assert.throws(()=>out(v),/reach/)
});
