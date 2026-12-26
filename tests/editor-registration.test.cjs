'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const Project=require('../editor/project.js'),demo=require('../editor/coast-pair.js');
const G=require('../editor/registration.js'),Banks=require('../editor/banks.js');
const A=require('../editor/accuracy.js');
const almost=(p,q,eps=1e-8)=>assert(G.distance(p,q)<eps,JSON.stringify([p,q]));
const survey=()=>G.survey(new Project(demo()),0,'survey');
const rotate=([x,y])=>[7+2*x-3*y,-21+3*x+2*y];
function samples(points,fun=rotate){
 return points.map((from,i)=>({from,to:fun(from),id:'point-'+i}))
}

test('a rotated and rescaled survey preserves continuous coordinates on both charts',()=>{
 const points=samples([[-45,-18],[100,-2],[-4,70],[45,60],[48,64]]);
 const before=structuredClone(points);
 for(const p of [[0,0],[1,.00004],[-45,-18],[5,11],[-50,5],[45.000001,60.000001]]){
  const q=G.predict(points,p);
  almost(q.point,rotate(p));
  const inverted=points.map(({id,from,to})=>({id,from:to,to:from}));
  almost(G.predict(inverted,q.point).point,p);
  almost(G.predict(points.slice().reverse(),p).point,q.point)
 }
 assert.deepEqual(points,before);
 assert.equal(G.predict(points,[0,0]).outside,false);
 assert.equal(G.predict(points,[-60,0]).outside,true);
 assert.equal(G.predict(points,[45,60]).coincident,true);
 for(const r of G.audit(points)){
  assert.equal(r.training,4);assert(r.error<1e-8);assert(r.baseline<1e-8)
 }
});

test('nearby anchors correct a local change of survey without moving the other end of the island',()=>{
 const p=[[0,0],[0,20],[20,0],[20,20],[980,0],[980,20],[1000,0],[1000,20]];
 const rows=samples(p,([x,y])=>[x,y+(x>500?50:0)]);
 almost(G.predict(rows,[10,10]).point,[10,10],.1);
 almost(G.predict(rows,[990,10]).point,[990,60],.1);
 const result=G.predict(rows,[1,1]);
 assert.equal(result.nearest[0].id,'point-0');assert(result.checks>0);
 assert.equal(result.count,8)
});

test('coincident controls get one vote and conflicting or unsupported pins stay manual',()=>{
 const rows=samples([[0,0],[0,20],[20,0],[20,20]]);
 const repeat={...rows[0],id:'twin'};
 const equal=G.predict([...rows,repeat],[5,5]);
 assert.equal(equal.count,4);
 almost(equal.point,G.predict(rows,[5,5]).point);
 const conflict=[...rows,{...repeat,to:[10,20]}];
 assert.match(G.predict(conflict,[0,0]).reason,/disagree/);
 assert.equal(G.predict(conflict,[5,5]).count,3);
 for(const [anchors,point] of [
  [[],[0,0]],[rows.slice(0,2),[1,2]],[samples([[1,1],[2,2],[3,3]]),[2,2]],
  [samples([[1,1],[1,2],[3,1]],()=>[10,20]),[1,2]],
  [rows,[NaN,0]],[rows,[3000,4000]],[rows.map(r=>({...r,from:null})),[1,2]]
 ]){
  assert(G.predict(anchors,point).reason);assert(!G.predict(anchors,point).point)
 }
 assert.match(G.predict(rows,[5,5],{bounds:[0,0,1,1]}).reason,/outside/);
 const shifted=samples([[0,0],[0,15],[12,0],[14,14]],([x,y])=>[x-1e-14,y]);
 assert.equal(G.predict(shifted,[0,0],{bounds:[0,0,100,100]}).point[0],0);
 assert.match(G.predict(shifted,[-.01,0],{bounds:[0,0,100,100]}).reason,/outside/);
 assert.throws(()=>G.audit(rows,{exclude:-1}),/nonnegative/)
});

test('Glass Coast suggestions use confirmed links and the chosen date, independent of style and camera',()=>{
 const source=demo(),project=new Project(source),anchors=G.survey(project,0,'survey');
 assert.equal(anchors.length,4);assert.deepEqual(G.survey(project,0,'missing'),[]);
 const point=[395,329],est=G.predict(anchors,point);
 assert(est.point);assert(est.checks>=3&&est.typical>0);
 const map=source.maps[0],town=map.world.places.find(p=>p.id==='spire-hill');
 town.offset=[400,-400];map.art.sizes={'spire-hill':200};map.world.milesPerUnit=null;
 const styled=new Project(source);
 assert.deepEqual(G.predict(G.survey(styled,0,'survey'),point),est);
 town.dates.charter.x=400;town.dates.charter.y=355;
 const history=new Project(source);
 assert.deepEqual(G.survey(history,0,'charter').find(r=>r.id===town.id).from,[400,355]);
 assert.deepEqual(G.survey(history,0,'survey'),anchors);
 assert.equal(G.survey(history,0,'survey',town.id).length,3);
 town.available=['charter'];
 assert.equal(G.survey(new Project(source),0,'survey').length,3);
 const add={type:'add',side:0,id:'sheepfold',kind:'tower',name:'Sheepfold',point,era:'*',key:'castle'};
 project.apply(add);
 assert.deepEqual(G.survey(project,0,'survey'),anchors);
 assert.equal(project.point(1,add.id),undefined);assert.deepEqual(project.document().edits,[add]);
 project.apply({type:'pair',id:add.id,era:'survey',point:est.point,side:1});
 assert.equal(G.survey(project,0,'survey').length,5);
 assert.equal(G.survey(project,0,'charter').length,4);
 const replay=new Project(demo()).load(project.json());
 almost(Project.xy(replay.point(1,add.id)),est.point);
 assert(!project.json().includes('nearest'));project.undo();assert.deepEqual(G.survey(project,0,'survey'),anchors)
});

test('withheld target coordinates cannot affect predictions, nearest controls, local tests or baseline',()=>{
 const rows=survey(),original=G.audit(rows);
 assert.equal(original.length,4);
 for(const result of original){
  assert.equal(result.training,3);assert(result.error>=0&&result.error<15);
  assert(!result.prediction.nearest.some(r=>r.id===result.id));
  const altered=structuredClone(rows);
  altered.find(r=>r.id===result.id).to=[2000,3100];
  const check=G.audit(altered).find(r=>r.id===result.id);
  assert.deepEqual(check.prediction,result.prediction);
  assert.notEqual(check.error,result.error);
  const old=rows.find(p=>p.id===result.id);
  const more=[...rows,{id:'adjoining-hamlet',from:[old.from[0]+1,old.from[1]],to:old.to}];
  const blind=G.audit(more,{exclude:3}).find(p=>p.id===result.id);
  assert.equal(blind.training,3);
  assert.deepEqual(blind.prediction,result.prediction);assert.equal(blind.baseline,result.baseline)
 }
});

function riverSide(points){
 const water={id:'water',features:[
  {id:'brook',points,style:{width:1}},
  {d:'M50 50 80 50 80 80 50 80Z M65 65 75 65 75 75 65 75Z',style:{fillRule:'evenodd'}},
  {closed:true,points:[[3,3],[8,3],[8,8],[3,8]]}
 ]};
 return {world:{bounds:[0,0,100,100]},layers:[water],editor:{}}
}
test('water and bank warnings distinguish an island, reversed tracing, river touch and manual crossing',()=>{
 const line=[[30,10],[30,90]],a=riverSide(line),b=riverSide(line.slice().reverse());
 const terrain={land:[[[1,1],[90,1],[90,90],[1,90]]]};
 const project={maps:[a,b],config:{channels:[['water'],['water']],terrain:[terrain,terrain]}};
 const review=(p,adjust,from=[27,50])=>Banks.review(project,0,'survey',from,{a:1,b:0,typical:7,point:p},adjust).map(n=>n.code);
 assert.deepEqual(review([99,98]),['water']);
 assert.deepEqual(review([5,5]),['lake']);assert.deepEqual(review([58,58]),['lake']);
 assert.deepEqual(review([70,68]),[]);
 assert.deepEqual(review([30,50]),['river']);
 assert.deepEqual(review([31,50]),['bank']);assert.deepEqual(review([29,50]),['near']);
 assert.deepEqual(review([12,25],[42,25]),['crossing']);
 assert.deepEqual(review([12,25],[42,25],[31,22]),['crossing']);
 b.layers[0].features[0].available=['other'];
 assert.deepEqual(review([12,25],[42,25]),[]);
 b.layers[0].features[0].available=null;b.layers[0].features[0].id=null;
 assert.match(Banks.review(project,0,'survey',[27,50],{a:1,b:0,typical:7,point:[31,50]})[0].text,/possible/)
});

test('a report keeps failed predictions and uses the appropriate units in each direction',()=>{
 const pair=demo(),project=new Project(pair);
 const before=project.json();
 assert.deepEqual(A.dates(project),['survey','charter']);
 const data=A.measure(project,{gap:500});
 assert.equal(project.json(),before);assert.equal(data.runs.length,4);
 for(const {side,rows,gap,summary:s} of data.runs){
  assert.equal(rows.length,4);
  if(gap){
   assert.equal(s.n,0);assert.equal(s.median,null);assert.equal(s.max,null);assert.equal(s.p90,null);
   assert(rows.every(r=>!r.point&&r.reason&&r.training===0&&r.baseline===null))
  }else{
   const exact=G.audit(G.survey(project,side,'survey'));
   assert.equal(s.n,4);assert(s.median>1&&s.median<1.1);assert(s.p90<s.max);
   assert.deepEqual(rows.map(r=>r.miss),exact.map(r=>.2*r.error));
   assert.deepEqual(s.within[2],[10,4])
  }
 }
 const [a,b]=pair.maps.map(m=>m.world);
 delete a.milesPerUnit;b.milesPerUnit=2;
 const changed=A.measure(new Project(pair));
 assert.deepEqual(changed.charts.map(c=>c.unit),['units','mi']);
 const row=changed.runs[0].rows[0];
 assert.equal(row.miss,2*G.distance(row.to,row.point));
 assert.deepEqual(row.point,data.runs[0].rows[0].point);
 assert.equal(changed.runs[2].rows[0].miss,G.distance(changed.runs[2].rows[0].to,changed.runs[2].rows[0].point));
 assert.equal(A.summary([{miss:0,baseline:10},{miss:20,baseline:5},{miss:null}]).p90,18);
 const html=A.html({...data,title:'</script><img src=x>'});
 assert(!html.includes('<img src=x>'));assert(html.includes('\\u003cimg src=x>'));
 assert.throws(()=>A.measure(project,{gap:Infinity}),/positive/);
 assert.throws(()=>A.measure(project,{era:'missing'}),/date/)
});
const channel=process.env.ATLAS_TEST_BROWSER;
test('paired editor compares both charts without changes and exports the selected survey',{skip:!channel},async t=>{
 const browser=await require('playwright').chromium.launch({channel:channel==='bundled'?undefined:channel});
 t.after(()=>browser.close());
 const p=await browser.newPage({viewport:{width:1270,height:840}});
 p.setDefaultTimeout(11000);const errors=[];
 p.on('pageerror',e=>errors.push(e.message));
 const page=require('node:path').resolve(__dirname,'../editor/linked.html');
 await p.goto(require('node:url').pathToFileURL(page).href);
 await p.locator('#review').click();
 await p.getByLabel('Test date').selectOption('charter');
 await p.getByRole('button',{name:'Placement accuracy'}).click();
 const view=p.frameLocator('iframe[title="Placement accuracy"]');
 await view.locator('#name').waitFor();
 const records=view.locator('tbody tr');
 assert.equal(await records.count(),4);
 assert.match(await view.locator('#metrics').innerText(),/4 \/ 4/);
 await view.locator('#gap').check();
 await view.locator('#direction').selectOption('1');
 await view.locator('#search').fill('spire');
 assert.equal(await records.count(),1);
 assert.equal(await view.locator('#name').textContent(),'Spire Hill');
 await p.setViewportSize({width:350,height:760});
 assert(await view.locator('body').evaluate(n=>n.scrollWidth<=n.clientWidth));
 const [download]=await Promise.all([p.waitForEvent('download'),view.locator('#download').click()]);
 try{
  assert.equal(download.suggestedFilename(),'placement-reverse-25.csv');
  const csv=require('node:fs').readFileSync(await download.path(),'utf8');
  assert.equal(csv.trim().split('\n').length,5);
  assert.match(csv,/"Spire Hill","charter","The Pilot.s Chart","The Glass Coast","25"/);
  t.diagnostic('Removed '+Buffer.byteLength(csv)+' downloaded bytes.')
 }finally{await download.delete()}
 await p.getByRole('button',{name:'Return to editing'}).click();
 assert.equal(await p.evaluate(()=>linkedAtlas.project.edits.length),0);
 assert.deepEqual(errors,[])
});
test('Glass Coast accepts a suggested pin on a narrow screen and preserves it through reload and history',{skip:!channel},async t=>{
 const browser=await require('playwright').chromium.launch({channel:channel==='bundled'?undefined:channel});
 t.after(()=>browser.close());
 const p=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
 p.setDefaultTimeout(10000);const errors=[];
 p.on('pageerror',e=>errors.push(e.message));
 const page=require('node:path').resolve(__dirname,'../editor/linked.html');
 const click=id=>p.locator('#'+id).tap();
 const ready=()=>p.waitForFunction(()=>typeof linkedAtlas!=='undefined'&&linkedAtlas.boards.length===2&&linkedAtlas.boards.every(b=>b.ready));
 const doc=()=>p.evaluate(()=>linkedAtlas.project.document());
 await p.goto(require('node:url').pathToFileURL(page).href);await ready();
 await click('tool-place');
 await p.getByLabel('New place name').fill('Shinglewatch');
 await p.getByRole('button',{name:'Place on map',exact:true}).tap();
 await p.locator('#map-0').tap({position:{x:202,y:105}});
 await p.waitForFunction(()=>linkedAtlas.state.pairing?.box?.length===4);
 assert.equal((await doc()).edits.length,1);
 const pos=await p.evaluate(()=>linkedAtlas.state.pairing.point);
 assert(pos);assert(await p.locator('#usePin').isVisible());
 await click('save');await p.locator('#toast.error').waitFor();
 await click('pinDetails');await p.getByText('Suggested position',{exact:true}).waitFor();
 await click('closePanel');
 for(const width of [320,390]){
  await p.setViewportSize({width,height:820});
  for(const face of ['','monospace']){
   const [pageWidth,creditsFit]=await p.evaluate(family=>{
    const credits=document.querySelector('#credits');
    credits.parentElement.style.fontFamily=family;
    return [document.documentElement.scrollWidth,credits.scrollWidth<=credits.clientWidth+1]
   },face);
   assert.equal(pageWidth,width);
   assert(creditsFit,'The long placement message must leave room for the credits button')
  }
  const marker=await p.locator('#map-1').boundingBox();
  assert(marker.height>115);
  const box=await p.locator('#usePin').boundingBox();
  assert(box&&box.x>=0&&box.x+box.width<=width&&box.y+box.height<=820)
 }
 await click('usePin');await ready();
 const done=await doc();
 assert.equal(done.edits.length,2);
 assert.deepEqual(done.edits[1].point,pos);assert.match(done.edits[1].reason,/Accepted estimate/);
 assert.equal(done.edits[1].era,'survey');
 await p.reload();await ready();assert.deepEqual(await doc(),done);
 await click('undo');assert.equal((await doc()).edits.length,1);await click('redo');assert.deepEqual(await doc(),done);
 assert.deepEqual(errors,[])
});
