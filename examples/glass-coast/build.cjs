'use strict';
// Run "node examples/glass-coast/build.cjs" and open dist/index.html.
// The original interactive colour study stays independent of this reader.
const fs=require('node:fs'),path=require('node:path');
const base=require('./world.js'),style=require('./style.js');
const build=require('../../src/build.cjs');
const thematic=require('./thematic.cjs');

// Use the original study's coastline, cropped at the four map edges.
const study=fs.readFileSync(path.join(__dirname,'index.html'),'utf8');
const coast=study.match(/<path id="coast" d="([^"]+)"/)[1]
 .replace('M-250 -40H1200V732H509','M0 0H930V680H532')
 .replace('20 474 -250 545Z','20 474 0 479Z');
const shore=coast.replace('M0 0H930V680H532','M532 680').replace('0 479Z','0 479');

// Sample each bend of the study's river once. The channel in the illustration
// and the one measured in the planner use the very same points.
function channel(){
 const points=[[432,120]];
 for(const [cx,cy,x,y] of [[453,160,432,194],[411,228,421,237],[462,249,470,289],
  [478,329,434,344],[399,387,432,398],[465,409,455,424]]){
  const [a,b]=points.at(-1);
  for(let i=1;i<=12;i++){
   const t=i/12,u=1-t;
   points.push([a*u*u+2*cx*u*t+x*t*t,b*u*u+2*cy*u*t+y*t*t].map(n=>Number(n.toFixed(2))))
  }
 }
 return points
}

// Seeded so two builds make the same drawing.
function woodcut(){
 let seed=11;
 const random=()=>{seed=seed*16807%2147483647;return seed/2147483647};
 const trees=[],features=[];
 for(const [a,b,w,h] of [[232,178,103,39],[555,302,78,56],[807,183,91,74],
  [869,366,40,67],[868,531,42,56],[83,269,41,43]]){
  for(let i=0;i<w*h/165;i++){
   const angle=random()*2*Math.PI,r=Math.sqrt(random());
   trees.push([Math.round(a+w*r*Math.cos(angle)),Math.round(b+h*r*Math.sin(angle))])
  }
 }
 for(const [x,y] of trees.sort((a,b)=>a[1]-b[1])){
  features.push({d:'M'+x+' '+y+'v-6m-7 3 3-7h-2l6-14 6 14h-2l3 7Z',
   style:{stroke:'$ink',fill:'$wood',width:1.15}})
 }
 for(const [x,y,h] of [[307,150,51],[362,161,63],[397,136,68],[474,142,36],[511,138,52],
  [689,94,58],[741,92,42],[746,576,54],[799,565,80],[825,559,38]]){
  function face(coords,fill,width){
   const points=coords.map(([a,b])=>[x+a*h/60,y+b*h/60].map(n=>Number(n.toFixed(2))));
   features.push({points:[...points,points[0]],style:{fill,stroke:'$ink',width}})
  }
  face([[-49,5],[-26,-23],[-20,-22],[0,-60],[11,-42],[17,-44],[44,2],[0,0]],'$land',1.5);
  face([[0,-60],[-7,-32],[0,-37],[-4,-22],[15,-6],[44,2],[17,-44],[11,-42]],'$wood',.8);
  face([[-12,-37],[0,-60],[11,-42],[17,-44],[23,-33],[10,-36],[6,-32],[0,-42],[-5,-37],[-8,-40]],'$paper',1)
 }
 return features
}

function pack({themes=true}={}){
 const brook=channel();
 const sailing=[[161,389],[191,434],[297,452],[360,480],[441,466],[492,492],[556,477],
  [600,459],[668,440],[709,455],[733,478],[771,467]];
 const descriptions={
  reedhaven:'Boats leave the inlet south of the town for Saltbell. Inland, the Ridge road climbs to Spire Hill.',
  'spire-hill':'The watchtower stands above a bend in the road on the western side of Lantern Brook.',
  highmere:'The fort guards the highest point of the Ridge road between the western port and Saltbell.',
  saltbell:'The village lies just inland of the headland. A boat landing serves the point to the south.'
 };
 // Open either place with the harbour approach and the watchtower in view.
 // The points used for journeys stay exactly where the survey put them.
 const approach=[80,154,340,270];
 const visits={
  reedhaven:{aliases:['Old Quay'],related:[['Spire Hill','spire-hill']],bounds:approach},
  'spire-hill':{aliases:['Lantern Watch'],related:[['Reedhaven','reedhaven']],bounds:approach},
  highmere:{offset:[0,-29]}
 };
 const world={...base,name:'The Glass Coast',bounds:[0,0,930,680],placeZoom:2.6,
  redirects:{'report-quay':'reedhaven'},
  placementChecks:[
   {from:'reedhaven',to:'spire-hill',distance:41.65,unit:'miles',tolerance:.01},
   {from:'spire-hill',feature:'brook',distance:81,unit:'units',tolerance:1},
   {from:'highmere',feature:'ridge-road',distance:0,unit:'units'}
  ],
  eraNames:{survey:'Harbour survey'},
  about:['The Ridge road connects four settlements on an invented coast. Select a symbol to visit a place or use Layers to hide the roads and follow the streams.',
   'Open Journey. Set Next leg to Road and add Reedhaven, then Saltbell. The road covers 172.7 miles. Switch to Sea and add Reedhaven for the return voyage. Sea distances exclude the approaches to the landings.',
   'Select Clear and change Next leg to River. Add Lantern spring, Brook mouth and Lantern spring again. Compare the time downstream with the return against the current.'],
  credits:['All places, routes and travel estimates in this example are fictional.',
   'The Glass Coast · World and illustrations © 2026 Atlas Engine contributors · CC BY 4.0'],
  links:[['Source and credits','https://github.com/Balerion300/atlas-engine'],['CC BY 4.0','https://creativecommons.org/licenses/by/4.0/']],
  imprint:'The Glass Coast · © 2026 Atlas Engine contributors · CC BY 4.0 · https://creativecommons.org/licenses/by/4.0/',
  views:[{id:'ridge',name:'The Lantern Hills',bounds:[116,33,547,285]},
   {id:'bay',name:'Glasswater',bounds:[95,315,565,327]}],
  places:base.places.map(p=>({...p,rank:p.kind==='port'?1:2,description:descriptions[p.id],...visits[p.id]})),
  roadRules:{sites:{'Ridge road':base.places.map(p=>p.id)}},
  sea:{ports:[{id:'reedhaven',note:'The inlet approach is excluded.'},
   {id:'saltbell',note:'The walk between the landing and the village is excluded.'}],
   nodes:sailing,paths:{'reedhaven|saltbell':sailing.map((_,i)=>i)}},
  rivers:{reaches:{brook:{name:'Lantern Brook',points:brook}},stops:[
   {id:'spring',name:'Lantern spring',mark:true,point:brook[0],reach:'brook'},
   {id:'mouth',name:'Brook mouth',mark:true,point:brook.at(-1),reach:'brook'}]},
  labels:[
   {id:'hills',name:'The Lantern Hills',x:382,y:49,size:21,tracking:2.4,kind:'uplands',bounds:[231,24,342,153]},
   {id:'glasswater',name:'Glasswater',x:314,y:610,italic:true,size:23,tracking:3,halo:'$wave',kind:'bay',bounds:[72,371,493,281]}
  ],
  layers:[
   {id:'coast',control:false,features:[
    {d:Array.from({length:42},(_,i)=>'M'+(4+i%2*8)+' '+(10+i*16)+'q6 -4 12 0t12 0m18 0'+'q6 -4 12 0t12 0m18 0'.repeat(20)).join(' '),
     style:{stroke:'$wave',width:1.3,opacity:.46}},
    {d:shore,style:{stroke:'$wave',width:37,opacity:.14,cap:'butt'}},
    {d:shore,style:{stroke:'$wave',width:9,opacity:.65,cap:'butt'}},
    {d:coast,style:{fill:'$land'}},
    {d:shore,style:{stroke:'$ink',width:2,cap:'butt'}}
   ]},
   {id:'woodcut',name:'Woodland & hills',features:woodcut()},
   {id:'streams',name:'Streams',style:{stroke:'$ocean',width:4.7,
    casings:[{stroke:'$paper',padding:1.55},{stroke:'$ink',padding:.65}]},features:[
    {id:'brook',kind:'river',name:'Lantern Brook',points:brook,bounds:[362,104,197,357]},
    {d:'M546 218 Q526 242 492 235 T453.75 256',style:{width:3}}
   ]},
   {id:'roads',name:'Roads',style:{stroke:'$ink',width:2,dash:[6,4]},
    features:[{id:'ridge-road',kind:'road',name:'Ridge road',points:base.roads['Ridge road'],bounds:[134,141,683,295]}]},
   {id:'passages',name:'Sailing passage',style:{stroke:'$ink',width:1.9,dash:[1,6],opacity:.78},features:[{points:sailing}]},
   {id:'frame',control:false,features:[
    {d:'M14 14H916V666H14Z',style:{stroke:'$ink',width:1.5,opacity:.7}},
    {d:'M64 99a30 30 0 1 0 60 0a30 30 0 1 0-60 0 M86 49V33l16 16V33',style:{stroke:'$ink',width:1.8}},
    {d:'M94 54L101 92 134 99 101 106 94 138 87 106 54 99 87 92Z',style:{stroke:'$ink',width:1.5,fill:'$paper'}},
    {d:'M94 54L101 92 94 99Z M134 99L101 106 94 99Z M94 138L87 106 94 99Z M54 99L87 92 94 99Z',style:{fill:'$accent'}}
   ]}
  ]
 };
 const art={...style,theme:{...style.colours,iconSize:68,labelSize:17,maxZoom:16},symbols:style.illustrations};
 if(themes)thematic(world);
 // Each call returns a separate volume. Authors can change a route or an
 // illustration in one copy without modifying the next copy they build.
 return structuredClone({world,art})
}
module.exports=pack;
if(require.main===module)build({
 outDir:path.resolve(__dirname,'dist'),title:'The Glass Coast · Atlas Engine',maps:[pack()],
 welcome:{
  series:'Atlas Engine',title:'Explore the Glass Coast',
  intro:'Open Journey and choose Road. Add Reedhaven, then Saltbell. Switch to Sea and add Reedhaven to sail home.',
  maps:[{id:base.id,title:'Start exploring',note:'Try Market wards in Layers, then change the date. Select the map title for the guide.'}]
 }
});
