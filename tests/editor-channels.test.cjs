'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const Draft=require('../editor/model.js');
const X=require('../editor/channels.js');
const Network=require('../editor/network.js');
const layers=['streams'];
const chart=()=>Draft.sample().pack();
const stream=m=>m.world.layers.find(l=>l.id==='streams');
const field=(m,id)=>stream(m).features.find(f=>f.id===id);
const add=(m,id,points,additional={})=>stream(m).features.push({id,points,...additional});
const rows=m=>X.list(m,layers);
const row=(m,id)=>rows(m).find(r=>r.key==='streams/id/'+id);
const op=(key,action,index,point)=>({kind:'channel',key,action,index,point});
const edit=(m,id,action,index,point)=>X.apply(m,op('streams/id/'+id,action,index,point),layers);
function distance(m){
 const trip=Draft.tools.travel.create(m.world,{mode:'river'});
 trip.add('spring');trip.add('mouth');
 return trip.trip.distance
}

test('Glass Coast exposes only registered physical river lines in the browser and Node',()=>{
 const m=chart(),east=row(m,'east-fork'),active=m.world.rivers.reaches.brook.points;
 assert.deepEqual(X.list(m),[]);assert.deepEqual(X.list(m,['unknown']),[]);
 assert.equal(east.name,'East fork');
 assert.deepEqual(east.locked,[east.points.length-1]);
 add(m,'casing',active.slice().reverse());
 const [p,q]=active;
 add(m,'resampled',[p,p.map((v,i)=>(v+q[i])/2),...active.slice(1)]);
 add(m,'protected',[[20,18],[45,50]],{reach:'another'});
 add(m,'lake',[[20,23],[30,40],[50,41]],{closed:true});
 add(m,'outline',[[20,23],[30,40],[50,41],[20,23]]);
 add(m,'water',[[20,23],[30,40],[50,41]],{style:{fill:'#68a'}});
 stream(m).features.push({d:'M23 51L85 41'});
 assert.deepEqual(rows(m),[east]);
 assert.deepEqual(X.list(Draft.tools.sample(),layers),[]);
 assert.throws(()=>edit(m,'brook','move',1,[334,115]),/editable channel/);
 const source=fs.readFileSync(require.resolve('../editor/channels.js'),'utf8');
 const result=vm.runInNewContext(source+'\nJSON.stringify(AtlasChannels.list(pack,layers));',{AtlasDraft:Draft,pack:m,layers});
 assert.deepEqual(JSON.parse(result),rows(m))
});

test('edit bends and retain the paint mask, artwork, navigable course and trip distance',()=>{
 const m=chart(),original=structuredClone(m.world.rivers),before=distance(m),s=stream(m);
 Object.assign(s,{clipPath:'M0 0H930V680H0Z M95 15H104V24H95Z',clipRule:'evenodd',bounds:[0,0,930,680]});
 const branch=field(m,'east-fork'),length=branch.points.length;
 const main=structuredClone(field(m,'brook'));
 branch.bounds=[450,214,105,44];
 edit(m,'east-fork','move',2,[521,214]);
 edit(m,'east-fork','insert',2,[531,215]);
 assert.deepEqual(field(m,'east-fork').points.slice(2,4),[[531,215],[521,214]]);
 edit(m,'east-fork','remove',2);
 assert.equal(field(m,'east-fork').points.length,length);
 assert.equal(field(m,'east-fork').bounds,undefined);assert.equal(stream(m).bounds,undefined);
 assert.equal(stream(m).clipPath,s.clipPath);assert.equal(stream(m).clipRule,s.clipRule);
 assert.deepEqual(field(m,'east-fork').style,branch.style);
 assert.deepEqual(field(m,'brook'),main);
 assert.throws(()=>edit(m,'east-fork','move',length-1,[470,251]),/surveyed/);
 assert.deepEqual(m.world.rivers,original);assert.equal(distance(m),before);
 assert.deepEqual(Network.list(m).filter(r=>r.kind==='river').map(r=>r.key),['brook']);
 Draft.tools.compile({maps:[m]})
});

test('only exact shared bends and branch ends follow a junction drag',()=>{
 const m=chart(),initial=[220,100],near=[220,100.0000001];
 add(m,'creek',[[160,140],initial,[260,140]]);
 add(m,'rill',[[230,60],initial]);
 add(m,'other',[[200,70],near]);
 assert.deepEqual(row(m,'creek').junctions,[1]);
 assert.deepEqual(row(m,'rill').junctions,[1]);
 assert.deepEqual(row(m,'other').junctions,[]);
 assert.throws(()=>edit(m,'creek','remove',1),/junction/);
 edit(m,'rill','move',1,[217,118]);
 assert.deepEqual(field(m,'creek').points[1],[217,118]);
 assert.deepEqual(field(m,'other').points.at(-1),near);
 edit(m,'creek','move',1,[233,109]);
 assert.deepEqual(field(m,'rill').points.at(-1),[233,109]);
 assert.deepEqual(field(m,'other').points.at(-1),near)
});

test('an endpoint inside a segment stays connected when either line moves',()=>{
 const m=chart();
 add(m,'creek',[[50,80],[150,80]]);
 add(m,'rill',[[95,25],[95,80]]);
 add(m,'crossing',[[132,20],[132,115]]);
 assert.deepEqual(row(m,'rill').junctions,[1]);
 edit(m,'rill','move',1,[100,95]);
 assert.deepEqual(field(m,'creek').points,[[50,80],[100,95],[150,80]]);
 assert.deepEqual(field(m,'crossing').points,[[132,20],[132,115]]);
 add(m,'branch',[[125,55],[125,87.5]]);
 edit(m,'creek','move',2,[160,75]);
 assert.deepEqual(field(m,'creek').points,[[50,80],[100,95],[125,87.5],[160,75]]);
 assert.deepEqual(row(m,'creek').junctions,[1,2])
});

test('a contact inside a waterway or directly at a surveyed point stays fixed',()=>{
 const m=chart();
 add(m,'charted',[[100,100],[100,200]],{reach:'surveyed'});
 add(m,'outlet',[[50,110],[100,150]]);
 add(m,'passing',[[50,100],[150,100]]);
 add(m,'separate',[[35,155],[99.9999999,150]]);
 assert.deepEqual(row(m,'outlet').locked,[1]);
 assert.deepEqual(row(m,'separate').locked,[]);
 assert.throws(()=>edit(m,'outlet','move',1,[105,160]),/surveyed/);
 edit(m,'passing','move',1,[150,120]);
 assert.deepEqual(field(m,'passing').points,[[50,100],[100,100],[150,120]]);
 assert.deepEqual(row(m,'passing').locked,[1]);
 assert.deepEqual(field(m,'charted').points,[[100,100],[100,200]]);
 const saved=structuredClone(m.world);
 assert.throws(()=>edit(m,'passing','remove',1),/junction/);
 assert.deepEqual(m.world,saved)
});

test('anonymous keys survive named insertions and respect dates, layers and unregistered copies',()=>{
 const m=chart(),source={points:[[10,10],[30,25],[52,20]],available:['survey']};
 const selected=['running-water'];
 m.world.layers.push({id:selected[0],name:'Water',available:['survey'],features:[
  {d:'M 1 4L 5 1'},source,{points:[[48,4],[32,5]]}
 ]});
 m.art.layers=[{id:'souvenir',features:[source]}];
 const [first,second]=X.list(m,selected);
 assert.equal(first.key,'running-water/index/0');assert.equal(second.key,'running-water/index/1');
 assert.deepEqual(first.available,['survey']);
 m.world.layers.at(-1).features.unshift({id:'named',name:'New burn',points:[[56,11],[70,32]]});
 const change=op(first.key,'move',1,[30,33]);
 assert.throws(()=>X.apply(m,change,layers),/registered/);
 X.apply(m,change,selected);
 const updated=X.list(m,selected);
 assert.equal(updated[1].key,first.key);assert.deepEqual(updated[1].points[1],[30,33]);
 assert.deepEqual(updated[2],second);
 assert.deepEqual(m.art.layers[0].features[0].points[1],[30,25]);
 assert.equal(m.world.rivers.reaches[first.key],undefined);
 Network.apply(m,{kind:'river',action:'add',key:'new-fork',name:'New fork',points:updated[1].points});
 const after=X.list(m,selected);
 assert(!after.some(r=>r.key===first.key));
 assert.deepEqual(after.find(r=>r.key===second.key),second)
});

test('invalid edits and a conflicting measured survey leave the channel untouched',()=>{
 const m=chart();
 add(m,'gill',[[320,244],[360,244]],{name:'Beacon gill'});
 m.world.placementChecks=[{from:'spire-hill',feature:'gill',distance:8,unit:'units'}];
 Draft.tools.compile({maps:[m]});
 const saved=structuredClone(m.world.layers);
 assert.throws(()=>edit(m,'gill','move',0,[320,242]),/placementChecks/);
 for(const args of [['remove',0],['insert',0,[358,220]],['insert',1,[360,244]],
   ['move',1,[NaN,30]],['move',1,[-5,90]],['move',3,[300,200]],['add',1,[10,20]]])
  assert.throws(()=>edit(m,'gill',...args));
 assert.deepEqual(m.world.layers,saved);
 m.editor.locked.push('streams');
 assert.deepEqual(row(m,'gill').locked,[0,1]);
 assert.throws(()=>edit(m,'gill','insert',1,[340,244]),/Unlock/)
});

test('the linked editor keeps an East fork edit local across review, undo and replay',()=>{
 const pair=require('../editor/coast-pair.js')(),Project=require('../editor/project.js');
 const project=new Project(pair),before=structuredClone(project.packs());
 const key=row(before[0],'east-fork').key;
 const action={type:'route',side:0,edit:op(key,'move',3,[531,215])};
 assert.throws(()=>project.apply({...action,pair:true}),/one chart/);
 project.apply(action);
 assert.deepEqual(field(project.packs()[0],'east-fork').points[3],[531,215]);
 assert.deepEqual(project.packs()[1],before[1]);
 assert.deepEqual(project.packs()[0].world.rivers,before[0].world.rivers);
 const replay=new Project(pair).load(project.json());
 assert.deepEqual(replay.packs(),project.packs());
 assert(project.undo());assert.deepEqual(project.packs(),before);
 assert(project.redo());assert.deepEqual(project.packs(),replay.packs())
});
