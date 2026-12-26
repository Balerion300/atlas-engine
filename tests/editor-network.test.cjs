'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const Draft=require('../editor/model.js');
const N=require('../editor/network.js');
const makeRoads=require('../src/roads.js');
const {travel,sample,compile}=Draft.tools;
const ridge='Ridge road';
const road=(key,action,args={})=>({kind:'road',key,action,...args});
const river=(key,action,args={})=>({kind:'river',key,action,...args});
const art=(m,key)=>m.world.layers.find(l=>l.id===key);
const site=(m,id)=>m.world.places.find(p=>p.id===id);
const xy=p=>[p.x,p.y];
const delta=([x,y],dx,dy)=>[x+dx,y+dy];
const mid=(p,q)=>p.map((v,i)=>(v+q[i])/2);
const close=(a,b)=>assert(Math.abs(a-b)<1e-7,a+' differs from '+b);
const row=(m,key,kind='road')=>N.list(m).find(r=>r.kind===kind&&r.key===key);
// Draft.sample() is the redrawn exercise map. sample() still has the
// original survey constraints and is used to test their enforcement.
const chart=()=>Draft.sample().pack();
function pin(m,id,to){
 const p=site(m,id),from=xy(p);
 [p.x,p.y]=to;
 return N.movePlace(m,id,from,to)
}
function trip(m,mode,a,b,era=m.world.defaultEra){
 const t=travel.create(m.world,{mode,era});t.add(a);t.add(b);
 return t.trip
}
function addSite(m,id,[x,y]){
 m.world.places.push({id,x,y,kind:'village',name:'Wharf '+id})
}
function split(m){
 const points=m.world.roads[ridge],p=mid(points[5],points[6]);
 const join=N.snap(m,'road',p,1,{places:false});
 assert.equal(join.key,ridge);assert.deepEqual(join.point,p);
 return road('Bay path','add',{name:'Bay path',points:[[793,405],[528,278],p],
  links:[{index:0,place:'saltbell'},{index:2,key:ridge}]})
}

test('exact shared ends survive decimal rounding but a short gap is not a junction',()=>{
 const make=x=>makeRoads({cliff:[[0,0],[5.1,2.1]],bay:[[0,1],[x,2.1]]},
  {sites:{},sharedEnds:[],junctions:[['cliff','bay']],namesBeforeJunction:[]},[]);
 // In binary floating point both uncorrected segment parameters exceed 1.
 const graph=make(5.1);
 close(graph.route(graph.at({x:0,y:0},1e-6),graph.at({x:0,y:1},1e-6)).units,
  Math.hypot(5.1,2.1)+Math.hypot(5.1,1.1));
 assert.throws(()=>make(5.1-1e-9),/crossing/)
});

test('a short overshoot at a declared crossing follows the drag without pulling a third road onto it',()=>{
 const m=chart(),w=m.world;
 for(const [name,points] of [
  ['Quay road',[[400,320],[430,320],[470,320]]],
  ['Dock walk',[[430.1,319.9],[430.1,340]]],
  ['Orchard way',[[430.1,319.9],[430.1,340]]]
 ])N.apply(m,road(name,'add',{name,points}));
 w.roadRules.junctions=[['Quay road','Dock walk']];
 assert.deepEqual(row(m,'Quay road').junctions,[1]);
 assert.deepEqual(row(m,'Dock walk').junctions,[0]);
 assert.deepEqual(row(m,'Orchard way').junctions,[]);
 N.apply(m,road('Quay road','move',{index:1,point:[429,318]}));
 assert.deepEqual(w.roads['Dock walk'][0],[429.1,317.9]);
 assert.deepEqual(w.roads['Orchard way'][0],[430.1,319.9]);
 for(const f of art(m,'drawn-roads').features)assert.deepEqual(f.points,w.roads[f.name]);
 N.apply(m,road('Dock walk','move',{index:0,point:[430.1,319.9]}));
 assert.deepEqual(w.roads['Quay road'][1],[430,320]);
 compile({maps:[m]})
});

test('classic script and CommonJS expose the same registered Glass Coast paths',()=>{
 const m=sample(),context={AtlasDraft:Draft,structuredClone,sample:m};
 const script=fs.readFileSync(require.resolve('../editor/network.js'),'utf8');
 const list=vm.runInNewContext(script+'\nJSON.stringify(AtlasNetwork.list(sample));',context);
 assert.equal(list,JSON.stringify(N.list(m)));
 assert.deepEqual(row(m,ridge).locked,[0,4,10,16]);
 assert.deepEqual(row(m,'brook','river').locked,[0,72]);
 assert.equal(N.snap(m,'road',[340,251],5).place,'spire-hill');
 assert.equal(N.snap(m,'road',[340,251],5,{places:false}).key,ridge);
 assert.equal(N.snap(m,'road',[340,251],5,{omit:ridge,places:false}),null);
 assert.equal(N.snap(m,'river',[10,10],.1),null);
 m.world.roadRules.available={[ridge]:['survey']};
 assert.equal(N.snap(m,'road',[340,251],5,{era:'charter',places:false}),null);
 assert.throws(()=>N.apply(m,road(ridge,'move',{index:4,point:[345,252]})),/stop/);
 const copy=row(m,ridge);copy.points[0][0]=42;copy.available.pop();
 assert.deepEqual(m.world.roads[ridge][0],[159,355]);assert.deepEqual(m.world.roadRules.available[ridge],['survey'])
});

test('a pin updates every road stroke, including a reversed casing, but leaves thematic evidence alone',()=>{
 const m=chart(),roads=art(m,'roads'),cargo=structuredClone(art(m,'cargo'));
 roads.features.unshift({points:structuredClone(roads.features[0].points).reverse(),style:{stroke:'#dcc',width:5}});
 const old=trip(m,'road','reedhaven','highmere');
 assert.deepEqual(pin(m,'spire-hill',[363,272]),[ridge]);
 const after=trip(m,'road','reedhaven','highmere');
 assert.notEqual(after.distance,old.distance);
 assert.deepEqual(m.world.roads[ridge][4],[363,272]);
 const [casing,center]=art(m,'roads').features;
 assert.deepEqual(center.points,m.world.roads[ridge]);
 assert.deepEqual(casing.points.slice().reverse(),center.points);
 assert.equal(center.bounds,undefined);
 assert.deepEqual(art(m,'cargo'),cargo);
 compile({maps:[m]})
});

test('preserve a separate river landing, offshore passage and displaced road approach',()=>{
 const m=chart(),w=m.world,p=site(m,'reedhaven'),sea=w.sea;
 const at=xy(p),offshore=[145,347],landing=w.rivers.reaches.brook.points[5].slice();
 Object.assign(sea.ports.find(q=>q.id===p.id),{x:p.x,y:p.y,approachPoint:offshore,offset:8});
 w.rivers.stops.push({id:p.id,name:p.name,reach:'brook',point:landing,offset:0});
 const path=structuredClone(sea.paths),nodes=structuredClone(sea.nodes);
 const destination=delta(at,2,-3);
 pin(m,p.id,destination);
 assert.deepEqual(w.rivers.stops.at(-1).point,landing);
 close(w.rivers.stops.at(-1).offset,Draft.ink.distance(destination,landing)*w.milesPerUnit);
 const port=w.sea.ports.find(q=>q.id===p.id);
 assert.deepEqual(xy(port),destination);
 close(port.offset,Draft.ink.distance(destination,offshore));
 assert.deepEqual(w.sea.nodes,nodes);assert.deepEqual(w.sea.paths,path);
 addSite(m,'cove',[390,258]);w.roadRules.sites[ridge].push('cove');
 const line=structuredClone(w.roads[ridge]);
 assert.deepEqual(pin(m,'cove',[391,259]),[]);
 assert.deepEqual(w.roads[ridge],line);
 assert.throws(()=>pin(m,'cove',[60,93]),/Review road reference/);
 assert.deepEqual(w.roads[ridge],line)
});

test('a branch splits the parent segment, follows junction drags and gives a shorter trip',()=>{
 const m=chart(),w=m.world,old=trip(m,'road','reedhaven','saltbell');
 const op=split(m),oldCount=w.roads[ridge].length;
 N.apply(m,op);
 assert.equal(w.roads[ridge].length,oldCount+1);
 assert.deepEqual(row(m,op.key).junctions,[0,2]);
 assert.deepEqual(row(m,op.key).locked,[0]);
 const p=delta(op.points[2],4,-6);
 N.apply(m,road(op.key,'move',{index:2,point:p}));
 assert.deepEqual(w.roads[ridge][6],p);
 assert.deepEqual(w.roads[op.key][2],p);
 assert.deepEqual(w.roadRules.connections[1].point,p);
 assert.deepEqual(art(m,'drawn-roads').features[0].points,w.roads[op.key]);
 assert.throws(()=>N.apply(m,road(ridge,'remove',{index:6})),/junction/);
 const fresh=trip(m,'road','reedhaven','saltbell');
 assert(fresh.distance<old.distance);
 assert(fresh.legs[0].sections.some(s=>s.name===op.name));
 pin(m,'saltbell',[788,395]);
 assert.deepEqual(w.roads[ridge].at(-1),[788,395]);
 assert.deepEqual(w.roads[op.key][0],[788,395]);
 assert.deepEqual(w.roadRules.connections[0].point,[788,395]);
 compile({maps:[m]})
});

test('shared positive and negative road indices survive split, insertion and removal',()=>{
 const m=chart(),w=m.world,op=split(m);
 N.apply(m,op);
 const shared={roads:[ridge,op.key],indexes:[17,-3],site:'saltbell',maxGap:.01};
 w.roadRules.sharedEnds=[shared];
 w.roadRules.connections.shift();
 const ends=()=>w.roadRules.sharedEnds[0];
 N.apply(m,road(ridge,'insert',{index:2,point:[225,268]}));
 N.apply(m,road(op.key,'insert',{index:1,point:[782,381]}));
 assert.deepEqual(ends().indexes,[18,-4]);
 N.apply(m,road(ridge,'remove',{index:2}));
 N.apply(m,road(op.key,'remove',{index:1}));
 assert.deepEqual(ends(),shared);
 assert.throws(()=>N.apply(m,road(ridge,'remove',{index:0})),/endpoints/);
 assert.throws(()=>N.apply(m,road(ridge,'insert',{index:1,point:w.roads[ridge][0]})),/distinct/);
 assert.deepEqual(ends(),shared)
});

test('a stop added to a segment is routable and moves with the named site',()=>{
 const m=chart(),line=m.world.roads[ridge],id='lantern-wharf';
 addSite(m,id,mid(line[7],line[8]));
 N.apply(m,road(ridge,'stop',{place:id}));
 N.apply(m,road(ridge,'stop',{place:id}));
 assert.equal(m.world.roadRules.sites[ridge].filter(s=>s===id).length,1);
 assert.equal(m.world.roads[ridge].length,line.length+1);
 assert(row(m,ridge).locked.includes(8));
 const p=delta(xy(site(m,id)),0,9);pin(m,id,p);
 assert.deepEqual(m.world.roads[ridge][8],p);
 assert(trip(m,'road','reedhaven',id).distance>0);
 compile({maps:[m]})
});

test('rename updates route keys, rules, references, date filters, access limits and ink',()=>{
 const m=chart(),w=m.world,op=split(m),alias='Causeway';
 op.available=['charter'];
 m.art.layerOrder=w.layers.map(l=>l.id);
 N.apply(m,op);
 assert.equal(m.art.layerOrder.at(-2),'drawn-roads');
 const r=w.roadRules;
 r.notes={[op.key]:'Cross in fair weather.'};
 r.approachLimits={[op.key]:{saltbell:1}};
 r.namesBeforeJunction=[{road:op.key,crossing:ridge,name:op.key}];
 r.local={roads:[ridge,op.key],stops:['saltbell','saltbell'],name:'Quay'};
 N.apply(m,road(op.key,'rename',{name:alias}));
 assert(!Object.hasOwn(w.roads,op.key));
 assert.deepEqual(w.roadRules.sites[alias],['saltbell']);
 assert.deepEqual(w.roadRules.available[alias],['charter']);
 assert.deepEqual(w.roadRules.approachLimits[alias],{saltbell:1});
 assert.equal(w.roadRules.notes[alias],'Cross in fair weather.');
 assert(w.roadRules.connections.every(c=>c.roads.includes(alias)));
 assert.deepEqual(w.roadRules.local.roads,[ridge,alias]);
 assert.deepEqual(w.roadRules.namesBeforeJunction,[{road:alias,crossing:ridge,name:alias}]);
 const f=art(m,'drawn-roads').features[0];
 assert.equal(f.name,alias);assert.equal(f.roadKey,alias);
 assert.deepEqual(f.available,['charter']);
 assert.equal(N.snap(m,'road',[528,278],.1,{era:'survey'}),null);
 assert.equal(N.snap(m,'road',[528,278],.1,{era:'charter'}).key,alias);
 assert.throws(()=>N.apply(m,road(alias,'rename',{name:ridge})),/unique/);
 compile({maps:[m]})
});

test('downstream tributary joins support upriver travel and move with both strokes',()=>{
 const m=chart(),w=m.world,water=()=>w.rivers,brook=()=>water().reaches.brook.points;
 const p=mid(brook()[4],brook()[5]);
 const op=river('lantern-fork','add',{name:'Lantern Brook',points:[[340,252],[405,176],p],
  links:[{index:0,place:'spire-hill'},{index:2,key:'brook'}]});
 N.apply(m,op);
 assert.equal(N.list(m).filter(r=>r.name===op.name).length,2);
 assert.equal(brook().length,74);
 const destination=delta(p,4,0);
 N.apply(m,river('brook','move',{index:5,point:destination}));
 const fork=water().reaches[op.key];
 assert.equal(fork.parent,'brook');assert.deepEqual(fork.joinAt,destination);
 assert.deepEqual(fork.points.at(-1),destination);
 assert.deepEqual(art(m,'streams').features.find(f=>f.reach===op.key).points.at(-1),destination);
 const downstream=trip(m,'river','spire-hill','mouth'),upstream=trip(m,'river','mouth','spire-hill');
 close(downstream.distance,upstream.distance);assert(upstream.days>downstream.days);
 assert.throws(()=>N.apply(m,river('brook','remove',{index:5})),/junction/);
 N.apply(m,river(op.key,'rename',{name:'Tower branch'}));
 assert.equal(water().reaches[op.key].name,'Tower branch');
 assert.equal(art(m,'streams').features.find(f=>f.reach===op.key).name,'Tower branch');
 assert.throws(()=>N.apply(m,river('backwards','add',{name:'Wrong way',points:[destination,[625,314]],
  links:[{index:0,key:'brook'}]})),/downstream/);
 assert.equal(water().reaches.backwards,undefined);compile({maps:[m]})
});

test('off-point stops, on-line crossings and exact non-navigable joins keep their locations',()=>{
 const m=chart(),w=m.world,brook=()=>w.rivers.reaches.brook.points;
 const crossing=mid(brook()[8],brook()[9]),id='footbridge';
 w.rivers.stops.push({id,name:'Footbridge',mark:true,point:crossing,reach:'brook',road:true});
 const bridge='Mill lane';
 N.apply(m,road(bridge,'add',{name:bridge,points:[delta(crossing,-10,0),delta(crossing,10,0)]}));
 N.apply(m,road(bridge,'move',{index:1,point:delta(crossing,8,-2)}));
 assert.deepEqual(w.roads[bridge][1],crossing);
 N.apply(m,river('brook','move',{index:8,point:delta(brook()[8],-5,0)}));
 assert.deepEqual(brook()[9],crossing);
 assert.throws(()=>N.apply(m,road(bridge,'move',{index:1,point:[510,172]})),/stop/);
 const node=brook()[16],near=delta(node,.002,0),other=delta(node,12,-9);
 art(m,'streams').features.push({id:'tributary',points:[other,node]},{id:'separate',points:[other,near]});
 const next=delta(node,3,1);
 N.apply(m,river('brook','move',{index:16,point:next}));
 assert.deepEqual(art(m,'streams').features.find(f=>f.id==='tributary').points.at(-1),next);
 assert.deepEqual(art(m,'streams').features.find(f=>f.id==='separate').points.at(-1),near);
 assert(trip(m,'river',id,'mouth').distance>0);
 compile({maps:[m]})
});

test('a surveyed confluence gap stays open and moving a village does not drag its landing',()=>{
 const m=chart(),w=m.world,upper='hillside',join=w.rivers.reaches.brook.points[0];
 const end=delta(join,-.2,0),start=delta(end,-15,-5);
 w.rivers.reaches[upper]={name:'Hillside run',points:[start,end],parent:'brook'};
 addSite(m,'mill',start);
 N.apply(m,river(upper,'stop',{place:'mill'}));
 pin(m,'mill',delta(start,3,4));
 assert.deepEqual(w.rivers.stops.at(-1).point,start);
 close(w.rivers.stops.at(-1).offset,5*w.milesPerUnit);
 assert.throws(()=>N.apply(m,river(upper,'move',{index:1,point:join})),/stop/);
 assert.deepEqual(w.rivers.reaches[upper].points.at(-1),end);
 assert.equal(row(m,upper,'river').locked.length,2);
 assert.throws(()=>N.apply(m,river('brook','stop',{place:'mill'})),/another reach/);
 assert(trip(m,'river','mill','mouth').distance>0)
});

test('a deliberate near-bank stop records its projected landing and excludes the shore walk',()=>{
 const m=chart(),w=m.world,riverPoints=w.rivers.reaches.brook.points;
 const p=delta(mid(riverPoints[10],riverPoints[11]),-4,0),q=Draft.lineHit(p,riverPoints);
 const op=river('brook','stop',{place:'mill'});
 addSite(m,'mill',p);
 assert.equal(N.stopLimit(m,'river','brook','mill'),14);
 w.rivers.maxApproach=2;
 assert.throws(()=>N.apply(m,op),/within 2 map units/);
 w.rivers.approachLimits={brook:{mill:5}};
 assert.equal(N.stopLimit(m,'river','brook','mill'),5);
 N.apply(m,op);
 const landing=w.rivers.stops.at(-1),first=trip(m,'river','mill','mouth');
 assert.deepEqual(landing.point,q.point);assert.match(landing.confidence,/Approximate/);
 close(landing.offset,q.gap*w.milesPerUnit);
 close(first.excluded,landing.offset);assert.match(first.legs[0].note,/shore approach/);
 const next=delta(p,-5,0);
 pin(m,'mill',next);N.apply(m,op);
 const updated=w.rivers.stops.at(-1),second=trip(m,'river','mill','mouth');
 assert.deepEqual(updated.point,q.point);assert.equal(updated.confidence,landing.confidence);
 close(first.distance,second.distance);
 close(second.excluded,Draft.ink.distance(next,q.point)*w.milesPerUnit);
 close(updated.offset,second.excluded);
 assert.deepEqual(w.rivers.reaches.brook.points,riverPoints);
 assert.equal(w.rivers.stops.filter(s=>s.id==='mill').length,1)
});

test('unequal surveys transfer a bend by local route distance and independently scaled offset',()=>{
 const a=chart(),b=chart();
 b.world.milesPerUnit=a.world.milesPerUnit*2;
 N.apply(b,road(ridge,'remove',{index:2}));
 const from=a.world.roads[ridge],before=structuredClone(b.world.roads[ridge]);
 const one=road(ridge,'move',{index:8,point:delta(from[8],2,-4)});
 const two=N.transfer(a,b,one);
 assert.deepEqual(two,road(ridge,'move',{index:7,point:delta(before[7],1,-2)}));
 N.apply(a,one);N.apply(b,two);
 const missing=road(ridge,'move',{index:2,point:delta(from[2],4,-2)});
 const extra=N.transfer(a,b,missing);
 assert.equal(extra.action,'insert');assert.equal(extra.index,2);
 assert.deepEqual(b.world.roads[ridge][2],before[2]);
 N.apply(a,missing);N.apply(b,extra);
 assert.equal(b.world.roads[ridge].length,from.length);
 const inserted=road(ridge,'insert',{index:12,point:mid(from[11],from[12])});
 const other=N.transfer(a,b,inserted);
 assert.equal(other.action,'insert');
 N.apply(a,inserted);N.apply(b,other);
 const remove=road(ridge,'remove',{index:12}),target=N.transfer(a,b,remove);
 assert.equal(target.index,12);N.apply(a,remove);N.apply(b,target);
 assert.equal(b.world.roads[ridge].length,from.length);
 assert.equal(N.transfer(a,b,road(ridge,'move',{index:4,point:[323,255]})),null);
 delete b.world.rivers;
 assert.equal(N.transfer(a,b,river('brook','move',{index:5,point:[411,144]})),null)
});

test('a branch uses the other chart’s settlement and road anchors, including later junction drags',()=>{
 const a=chart(),b=chart(),op=split(a);
 pin(b,'saltbell',[788,395]);
 N.apply(b,road(ridge,'remove',{index:2}));
 const mate=N.transfer(a,b,op);
 assert.deepEqual(mate.points[0],[788,395]);assert.notDeepEqual(mate.points[1],op.points[1]);
 N.apply(a,op);N.apply(b,mate);
 const shift=road(op.key,'move',{index:2,point:delta(op.points[2],5,-4)});
 const target=N.transfer(a,b,shift);
 assert.equal(target.index,2);
 N.apply(a,shift);N.apply(b,target);
 assert.deepEqual(b.world.roads[op.key][2],target.point);
 assert(b.world.roads[ridge].some(p=>Draft.ink.distance(p,target.point)<1e-6));
 const unmoored=road('Unmoored','add',{name:'Unmoored',points:[[291,281],[411,196]]});
 assert.equal(N.transfer(a,b,unmoored),null);
 assert.equal(N.transfer(a,b,op),null)
});

test('reverse tracing preserves bend identity and an unscaled chart gets no guessed delta',()=>{
 const a=chart(),b=chart(),line=b.world.roads[ridge].slice().reverse();
 b.world.roads[ridge]=line;art(b,'roads').features[0].points=line;
 const p=a.world.roads[ridge][7];
 const op=road(ridge,'move',{index:7,point:delta(p,3,7)});
 const mate=N.transfer(a,b,op);
 assert.deepEqual(mate,road(ridge,'move',{index:line.length-8,point:op.point}));
 N.apply(b,mate);
 assert.deepEqual(b.world.roads[ridge].at(-8),op.point);
 b.world.milesPerUnit=null;
 assert.equal(N.transfer(a,b,op),null);
 assert.equal(N.transfer(a,b,split(a)),null);
 assert.deepEqual(N.transfer(a,b,road(ridge,'rename',{name:'Ridgeway'})),
  road(ridge,'rename',{name:'Ridgeway'}))
});

test('displaced road approaches locate a paired bend without attaching the pin to the road',()=>{
 const a=chart(),b=chart(),key='Fen track';
 for(const [m,x] of [[a,30],[b,60]]){
  N.apply(m,road(key,'add',{name:key,points:[[10,30],[x,30],[110,30]]}));
  addSite(m,'cottage',[x,39]);
  N.apply(m,road(key,'stop',{place:'cottage'}));
  assert.deepEqual(row(m,key).locked,[])
 }
 const op=road(key,'move',{index:1,point:[32,28]});
 const mate=N.transfer(a,b,op);
 assert.deepEqual(mate,road(key,'move',{index:1,point:[62,28]}));
 N.apply(b,mate);
 assert.deepEqual(xy(site(b,'cottage')),[60,39]);
 assert.deepEqual(pin(b,'cottage',[62,40]),[]);
 assert.deepEqual(b.world.roads[key][1],[62,28])
});

test('strict survey checks reject contradictory geometry without replacing any registered stroke',()=>{
 const m=sample(),w=m.world,check=w.placementChecks.slice();
 const before=structuredClone(w.roads);
 assert.throws(()=>pin(m,'spire-hill',[370,255]),/placementChecks/);
 assert.deepEqual(w.placementChecks,check);assert.deepEqual(w.roads,before);
 assert.deepEqual(art(m,'roads').features[0].points,before[ridge]);
 // The project owns the pin mutation. Discard its draft on failure.
 const clean=chart();
 for(const bad of [
  road(ridge,'move',{index:1,point:[NaN,2]}),
  road(ridge,'insert',{index:1,point:[10000,300]}),
  road(ridge,'remove',{index:3.5}),
  road(ridge,'rename',{name:'constructor'}),
  road('__proto__','add',{name:'__proto__',points:[[10,10],[42,42]]}),
  road('Field road','add',{name:'Field road',points:[[1,2],[8,9]],links:[{index:1,key:ridge}]})
 ])assert.throws(()=>N.apply(clean,bad));
 assert.equal(Object.keys(clean.world.roads).length,1);compile({maps:[clean]})
});
