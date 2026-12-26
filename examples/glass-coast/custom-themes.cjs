'use strict';
// An independent edition of the same sheet. A creator can supply another
// set of overlays without changing either the base chart or the public demo.
const sample=require('./build.cjs');

function customThemes(){
 const {world,art}=sample({themes:false});
 world.id=art.world='glass-coast-vigil';
 world.name='The Glass Coast · Lantern vigil';
 world.eras=['blockade','vigil','survey'];
 world.eraNames.blockade='The westward march';
 world.eraNames.vigil='Lantern vigil';
 world.compactEraNames={blockade:'March',vigil:'Vigil',survey:'Survey'};
 world.defaultEra='vigil';
 world.about.unshift('The port and hill villages share a lantern festival. Follow the pilgrims from Reedhaven to Spire Hill. On the night of the dedication, fires burn above the coastal path. Switch to Harbour survey to see the same coast after the festival.');
 const road=world.roads['Ridge road'];
 const pilgrimage=road.slice(0,5);
 const trail={stroke:'#743769',width:4,dash:[8,4,1,4]};
 const walk={id:'pilgrimage',name:'Pilgrimage',category:'Faith',adjustable:true,available:['vigil','survey'],
  legend:[{type:'line',label:'Pilgrim path',style:trail},{type:'symbol',label:'Hill shrine',symbol:'tower'}],
  features:[{id:'lantern-walk',name:'The Lantern Walk',kind:'Pilgrim path',points:pilgrimage,style:trail,
   related:[['Start at Reedhaven','reedhaven'],['Visit the shrine','spire-hill']],
   description:'The procession climbs Ridge road to the shrine in the watchtower.'}]};

 // Each dot records a language heard by a traveller. Paired dots indicate
 // two reports near a trading place. There is no inferred language border.
 const ridge={fill:'#83385b',stroke:'$paper',width:2};
 const coast={fill:'$paper',stroke:'#214d57',width:2.5};
 const records=(style,sites)=>sites.map(([x,y])=>({x,y,r:6,style}));
 const languages={id:'languages',name:'Recorded speech',category:'Culture',visible:false,adjustable:true,
  legend:[{type:'point',label:'Ridge speech',style:ridge},{type:'point',label:'Harbour speech',style:coast}],
  features:[
   ...records(ridge,[[201,304],[290,231],[375,232],[508,191],[618,210],[704,301]]),
   ...records(coast,[[110,340],[218,304],[267,316],[519,403],[626,368],[721,301],[815,441]])
  ]};

 // Keep the date on the whole layer. Its labels, search results and key
 // follow the date together. The underlying road stays open at both dates.
 const fire={fill:'#f1ba45',stroke:'#973328',width:2.8};
 const dedication={id:'fires',name:'Dedication fires',category:'History',available:['vigil'],adjustable:true,
  legend:[{type:'point',label:'Bonfire on the first vigil',style:fire}],
  features:[[137,280],[251,321],[363,365],[511,395],[629,341],[753,362]].map(([x,y],i)=>({
   id:'fire-'+(i+1),name:'Vigil fire '+(i+1),kind:'Event',x,y,r:8,style:fire,
   description:'The wardens lit this beacon for the dedication of the shrine at Spire Hill.'
  }))};
 // Three dated camping places share a route with later pilgrims. The
 // narrative line is independent of the permissions for the underlying road.
 const advance={stroke:'#a12e21',width:4,dash:[14,4]},rest={fill:'#fff2cf',stroke:'#982619',width:3};
 const march={id:'march',name:'Relief of Reedhaven',category:'Campaigns',available:['blockade'],adjustable:true,
  legend:[{type:'line',label:'March west from Highmere',style:advance},{type:'point',label:'Night camp',style:rest}],
  features:[
   {id:'relief-column',name:'The relief column',kind:'Campaign',points:road.slice(0,11).reverse(),style:advance,
    description:'Highmere’s garrison marched west along the ridge to relieve the blockaded port.'},
   ...[8,6,3].map((j,i)=>({id:'encampment-'+(i+1),name:'Camp '+(i+1),kind:'Night camp',x:road[j][0],y:road[j][1],r:6,style:rest}))
  ]};
 const wet={fill:'#13608c',stroke:'$paper',width:2},dry={fill:'#d6aa59',stroke:'#775725',width:2};
 const climate={id:'climate',name:'Annual rainfall',category:'Climate',visible:false,adjustable:true,available:['survey'],
  legend:[{type:'point',label:'Wet ridge · 900 mm or more',style:wet},{type:'point',label:'Dry coast · under 600 mm',style:dry}],
  features:[
   ...records(wet,[[257,191],[372,166],[473,156],[630,179],[718,156]]),
   ...records(dry,[[118,370],[232,317],[381,385],[600,381],[762,406]])
  ]};
 world.layers.splice(-1,0,languages,walk,dedication,march,climate);
 world.layers.find(layer=>layer.id==='passages').visible=false;
 world.labels.push({id:'vigil-label',layer:'fires',name:'Night of the lanterns',kind:'Event',
  italic:true,x:352,y:457,size:15,halo:'$wave'});
 world.layerPresets=[
  {id:'voices',name:'Local speech',show:['languages'],hide:['pilgrimage','fires','march']},
  {id:'walk',name:'Pilgrim path',available:['vigil','survey'],hide:['fires']},
  {id:'relief',name:'The relief column',available:['blockade'],show:['march'],hide:['roads']},
  {id:'rainfall',name:'Rainfall stations',available:['survey'],show:['climate'],hide:['pilgrimage','roads']},
  {id:'dedication',name:'The first vigil',available:['vigil'],show:['fires','pilgrimage'],opacity:{pilgrimage:.85}}
 ];
 return {world,art}
}
module.exports=customThemes;
if(require.main===module){
 const {world,art}=customThemes();
 if(process.argv.includes('--reader')){
  require('../../src/build.cjs')({maps:[{world,art}],outDir:require('node:path').join(__dirname,'studies')})
  console.log('Open examples/glass-coast/studies/index.html')
  return
 }
 process.stdout.write(require('../../src/svg.cjs')(world,art,{layerPreset:'dedication'}))
}
