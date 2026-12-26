'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const Project=require('../editor/project.js'),Ground=require('../editor/ground.js');
const demo=require('../editor/coast-pair.js'),{digest}=require('../src/linked.cjs');
const shore=[[10,10],[790,10],[790,425],[10,425]];
const lake=[[120,150],[154,150],[154,176],[120,176]];
function project(){
 const c=demo();
 c.terrain=[{land:[shore],lakes:[lake],insertBefore:'streams',brushUnit:.45,
  distances:[{from:'spire-hill',to:'reedhaven',miles:41.65,tolerance:.01}],
  north:[{id:'spire-hill',miles:48.4,tolerance:.01,index:0}]}];
 return new Project(c)
}
const land={side:0,type:'paint',tool:'land',points:[[433,515],[450,500],[490,510],[493,544]],smooth:0};
const wood={side:0,type:'paint',tool:'wood',points:[[180,200],[278,202]],size:.45,radius:8};
const water={side:0,type:'paint',tool:'lake',points:[[143,159],[242,175],[252,255],[138,248]],smooth:0};
test('registered land and lake rings clip relief without exposing the survey in an edits file',()=>{
 const d=project(),source=d.config.terrain[0],m=()=>d.maps[0];
 assert(Ground.contains(m(),source,[180,200]));
 assert(!Ground.contains(m(),source,[129,159]));
 assert(!Ground.contains(m(),source,[850,377]));
 assert.throws(()=>d.apply({...wood,points:[[129,159]]}),/water/);
 assert.throws(()=>d.apply({...wood,points:[[811,60],[850,307]]}),/water/);
 d.apply(wood);
 const relief=()=>m().layers.find(l=>l.id===m().editor.ground.wood);
 assert.match(relief().clipPath,/M10,10/);
 const earlier=relief().clipPath;
 const id=d.apply(land).id;
 assert(Ground.contains(m(),source,[468,529]));
 assert.notEqual(relief().clipPath,earlier);
 d.apply({side:0,type:'shape',id,points:land.points.map(([x,y])=>[x+20,y+103])});
 assert(!Ground.contains(m(),source,[468,529]));
 d.apply({side:0,type:'remove',id});
 assert.equal(relief().clipPath,earlier);
 d.apply({...wood,clip:false,points:[[830,150]]});
 assert.equal(m().layers.find(l=>l.id===m().editor.ground.free).clipPath,undefined);
 assert(!d.json().includes('clipPath'));assert(!d.json().includes('brushUnit'));
 const restored=new Project(d.config).load(d.json());
 assert.equal(digest(restored.packs()),digest(d.packs()));
});
test('new terrain has a stable stack, honours hidden layers and rejects degenerate outlines atomically',()=>{
 const order=[];
 for(const ops of [[land,wood,water],[water,wood,land]]){
  const d=project();for(const op of ops)d.apply(op);
  const a=d.maps[0],keys=a.layers.map(l=>l.id),g=a.editor.ground;
  order.push(keys);assert(keys.indexOf(g.land)<keys.indexOf(g.wood));
  assert(keys.indexOf(g.wood)<keys.indexOf(g.lake));assert(keys.indexOf(g.lake)<keys.indexOf('streams'));
  const protectedLayer={type:'layer',id:g.wood,side:0,visible:true,opacity:0};
  d.apply(protectedLayer);
  const before=digest(d.packs());
  assert.throws(()=>d.apply(wood),/before painting/);
  assert.throws(()=>d.apply({...water,points:[[18,18],[19,19],[20,20]]}),/area/);
  assert.throws(()=>d.apply({...land,points:[[10,10],[50,60],[35,10],[10,55]]}),/crosses/);
  assert.throws(()=>d.apply({type:'shape',side:0,id:a.layers.find(l=>l.id===g.lake).features[0].id,
   points:[[10,10],[50,60],[35,10],[10,55]]}),/crosses/);
  assert.equal(digest(d.packs()),before);
  d.check()
 }
 assert.deepEqual(order[0],order[1])
});
test('survey warnings reach the review list without moving the other chart or changing the requested coordinate',()=>{
 const d=project();
 assert.deepEqual(Ground.checks(d.maps[0],d.config.terrain[0],'spire-hill'),[]);
 const op={type:'move',side:0,id:'spire-hill',point:[347,266],pair:false};
 const result=d.apply(op);
 assert.match(result.changes[0].text,/Survey target 41.65/);
 assert.match(result.changes[0].warning,/coast is 51.2 miles due north/);
 assert.deepEqual(Project.xy(d.point(0,op.id)),op.point);
 assert.deepEqual(Project.xy(d.point(1,op.id)),[343,246]);
 const record=d.apply({type:'add',side:0,id:'beacon',name:'Beacon',kind:'tower',point:[804,586],era:'*'});
 assert.match(record.changes[0].warning,/dry land/);
 assert.equal(digest(d.report),digest(new Project(d.config).load(d.json()).report))
});
