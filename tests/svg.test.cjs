'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const exportSVG=require('../src/svg.cjs');

const world={bounds:[-20,-60,600,400],name:'The Lake & Valley',id:'map',schema:1,version:'1.0.0',eras:['first','last'],defaultEra:'last',milesPerUnit:1,
 layers:[{id:'shore',selectable:false,style:{fill:'$paper'},features:[{id:'coast',name:'Bay',points:[[0,0],[560,0],[560,320],[0,320]],closed:true,
 holes:[[[50,50],[55,52],[50,56]]]}]},{id:'rivers',visible:false,features:[{id:'coast',d:'M0 300Q145 223 160 320',style:{stroke:'#124578',dash:[3,2],width:1.75}}]}],
 labels:[{id:'valley',name:'HIGH VALLEY',rank:1,x:320,y:25,angle:-11,italic:true,tracking:2,color:'#784325'}],
 places:[{id:'inn',name:'Inn',x:120,y:115,kind:'town',rank:1,note:'At the "crossing" & ford.'},
 {id:'lake',name:'Lake',x:240,y:160,kind:'town',available:['last']},
 {id:'gate',name:'Old gate',x:410,y:170,kind:'town'}],
 notes:[{id:'spire',name:'Spire',note:'Position unconfirmed'}]};
const art={id:'paint',schema:1,version:'1.0.0',world:'map',worldVersion:'1.0.0',defaults:{town:'tower'},
 byPlace:{inn:{first:'cabin',last:'tower'}},symbols:{tower:{url:'art/tower.png',width:80,height:70},
 cabin:['M-10-10H10V0H-10Z','M-12-10H12L0-21Z'],badge:{url:'art/badge.png',width:20,height:30}},
 shields:{inn:{last:'badge'}}};

test('editor groups preserve geometry, visibility, live text and off-map notes',()=>{
 const xml=exportSVG(world,art,{scale:2});
 assert(xml.includes('width="1200" height="800" viewBox="-20 -60 600 400"'));
 assert(xml.includes('inkscape:groupmode="layer"'));
 assert.match(xml,/<g id="layer-rivers"[^>]+style="display:none"/);
 assert(xml.includes('M0 0L560 0L560 320L0 320ZM50 50L55 52L50 56Z'));
 assert(xml.includes('fill-rule="evenodd"'));
 assert(xml.includes('stroke-dasharray="3 2"'));
 assert.match(xml,/<text [^>]+rotate\(-11 [^>]+letter-spacing="1"[^>]+>HIGH VALLEY<\/text>/);
 assert(xml.includes('At the &quot;crossing&quot; &amp; ford.'));
 assert(xml.includes('id="note-spire"'));assert(!xml.includes('id="point-spire"'));
 assert(xml.includes('id="shield-inn"'));
 assert(xml.includes('xlink:href="art/badge.png"'));
 assert(xml.includes('xlink:href="art/tower.png"'));
 assert.equal((xml.match(/xlink:href="#symbol-tower"/g)||[]).length,3);
});
test('date-specific illustrations and availability are resolved before placement',()=>{
 const xml=exportSVG(world,art,{era:'first'});
 assert(xml.includes('xlink:href="#symbol-cabin"'));
 assert(xml.includes('M-12-10H12L0-21Z'));
 assert(!xml.includes('id="point-lake"'));
 assert(!xml.includes('id="shield-inn"'));
 assert.throws(()=>exportSVG(world,art,{era:'never'}),/Unknown era/);
 assert.throws(()=>exportSVG(world,art,{scale:0}),/positive/)
});
test('inline illustrations keep reusable definitions with distinct internal links',()=>{
 const icon='<svg xmlns="http://www.w3.org/2000/svg" width="160" height="112" viewBox="0 0 160 112"><defs><linearGradient id="wash"><stop stop-color="#fff"/></linearGradient></defs><path id="tower" fill="url(#wash)" d="M1 1L12 12L14 0Z"/><use href="#tower"/></svg>';
 const xml=exportSVG(world,art,{symbols:{tower:icon,badge:icon}});
 assert(!xml.includes('<image'));
 const ids=[...xml.matchAll(/ id="([^"]+)"/g)].map(m=>m[1]);
 assert.equal(new Set(ids).size,ids.length);
 for(const [,id] of xml.matchAll(/(?:xlink:href="#|url\(#)([\w.-]+)/g))assert(ids.includes(id),id);
 assert(xml.includes('url(#symbol-badge-wash)'));assert(xml.includes('url(#symbol-tower-wash)'));
 assert.throws(()=>exportSVG(world,art,{symbols:{tower:icon.replace('id="tower"','id="lost"')}}),/Missing local/);
});
test('dense sites keep their true positions and text for manual editing',()=>{
 const sites=Array.from({length:18},(_,n)=>({id:'town-'+n,name:'New town '+n,x:80,y:65,kind:'town'}));
 const xml=exportSVG({...world,places:[...world.places,...sites]},art);
 assert.match(xml,/<g id="layer-detail"[^>]+style="display:none"/);
 for(const {id} of sites){assert(xml.includes('id="name-'+id+'"'));assert(xml.includes('id="point-'+id+'"'))}
});
