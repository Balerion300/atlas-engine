'use strict';
// Optional overlays for the Glass Coast. Keep the route network and the
// underlying drawing intact. Each view starts from the same harbour survey.
module.exports=function thematic(world){
 world.eras=[...world.eras,'charter'];
 world.eraNames.charter='First charter';
 world.compactEraNames={survey:'Survey',charter:'Charter'};
 world.about.push('Under Layers, choose Market wards and change the date. The first charter gives Spire Hill to Highmere. The harbour survey moves the boundary east to Lantern Brook. The later pilots also recorded the reefs in Glasswater.');
 const brook=world.rivers.reaches.brook.points;
 const road=world.roads['Ridge road'];
 const passage=world.layers.find(l=>l.id==='passages').features[0].points;
 const optional={visible:false,adjustable:true};
 const area=(points,style,other)=>({points,closed:true,style,...other});
 const points=(sites,style,r)=>sites.map(([x,y])=>({x,y,r,style}));
 const entry=(type,label,style,other)=>({type,label,style,...other});

 // These two polygons share their boundary. Where the river serves as the
 // border, use the survey points directly, even on the oldest chart.
 const copper={fill:'#dc7a38',stroke:'#9a451c',width:1.6};
 const blue={fill:'#668bc3',stroke:'#374c86',width:1.6};
 const line={stroke:'#462f28',width:3,dash:[7,5]};
 const west=[[413,436],[377,427],[352,401],[312,395],[301,372],[284,378],[266,352],
  [249,360],[224,347],[200,351],[184,376],[161,389],[158,410],[126,435],[90,429],
  [61,453],[53,417],[78,350],[60,306],[111,244],[159,203],[239,183],[307,150],[362,161],[397,136]];
 const east=[[474,142],[511,138],[638,147],[682,122],[715,141],[755,198],[834,266],
  [825,312],[874,406],[842,453],[803,476],[771,467],[741,454],[726,431],[701,430],
  [695,410],[660,415],[656,397],[631,390],[598,404],[602,426],[560,432],[553,452],[522,463],[483,452]];
 const wards={...optional,id:'wards',category:'History',name:'Market wards',opacity:.56,
  legend:[entry('area','Reedhaven market',copper),entry('area','Highmere market',blue),
   entry('line','First charter boundary',line,{available:['charter']})],features:[]};
 for(const [era,boundary] of [
  ['survey',brook],
  ['charter',[...brook.slice(0,13),[384,199],[343,218],[302,231],[310,264],[369,312],...brook.slice(48)]]
 ]){
  const date={available:[era]};
  wards.features.push(
   area([...west,...boundary],copper,{...date,id:'reedhaven-'+era,name:'Reedhaven ward',kind:'Market ward'}),
   area([...east,...boundary.slice().reverse()],blue,{...date,id:'highmere-'+era,name:'Highmere ward',kind:'Market ward'}));
  if(era==='charter')wards.features.push({...date,points:boundary.slice(12,20),style:line})
 }

 const marsh={fill:'#439769',stroke:'#235e48',width:1.6};
 const heath={fill:'#b27ea4',stroke:'#714368',width:1.6,dash:[4,3]};
 const habitat={...optional,id:'habitat',category:'Living coast',name:'Habitats',opacity:.74,
  legend:[entry('area','Tidal reed beds',marsh),entry('area','Upland heath',heath)],features:[
   area([[377,427],[369,410],[397,398],[389,379],[398,365],[416,363],[435,340],[472,334],[495,341],[481,356],
    [488,373],[468,395],[487,394],[507,413],[503,433],[520,445],[483,452],[455,424],[413,436]],marsh,
    {id:'tidal-meadows',name:'Lantern meadows',kind:'Tidal marsh',description:'Reed cutters work along the lowest reach of the brook.'}),
   area([[687,412],[701,390],[720,396],[728,385],[745,400],[750,420],[739,435],[759,451],[741,454],[726,431],[701,430],[695,410]],marsh),
   area([[227,160],[251,138],[265,140],[277,113],[298,117],[307,102],[357,109],[370,128],
    [397,135],[412,163],[393,185],[350,181],[319,198],[288,177],[257,180]],heath),
   area([[651,124],[681,78],[747,85],[772,110],[765,127],[721,127],[692,153],[674,144]],heath)
  ]};

 // A survey-only layer and a date-specific legend row illustrate both
 // kinds of availability. Crosses are plain vectors, still editable.
 const shoal={fill:'#e5d897',stroke:'#795b2e',width:1.8,dash:[5,4]};
 const reefs={stroke:'#9d2d23',width:2.5};
 const hazards={...optional,id:'hazards',category:'Living coast',name:'Shoals and reefs',available:['survey'],opacity:.9,
  legend:[entry('area','Shallow water',shoal),entry('line','Reef crest',reefs)],features:[
   area([[285,472],[310,468],[333,482],[352,497],[343,523],[316,518],[300,506]],shoal,
    {id:'outer-bank',name:'Outer Bank',kind:'Shoal',description:'The pilots keep to the north of the bank as they leave Reedhaven.'}),
   area([[360,520],[378,509],[389,516],[417,510],[449,532],[439,554],[406,540],[385,541]],shoal),
   area([[54,537],[92,515],[124,521],[146,533],[111,576],[77,563]],shoal),
   ...[[[301,489],[318,493],[333,506]],[[383,522],[408,521],[427,533]],[[78,538],[94,534],[110,543]]]
    .flatMap(row=>[{points:row,style:reefs},...row.map(([x,y])=>({d:'M'+(x-3)+' '+(y+5)+'l6 -10',style:reefs}))])
  ]};

 const caravan={stroke:'#a03523',width:4,dash:[11,4]};
 const sea={stroke:'#184760',width:4,dash:[2,7]};
 const cargo={...optional,id:'cargo',category:'Commerce',name:'Freight routes',opacity:.95,
  legend:[entry('line','Pack trains',caravan),entry('line','Coastal shipping',sea),
   {type:'symbol',label:'Home port',symbol:'port'}],
  features:[{points:road,style:caravan},{points:passage,style:sea}]};
 const clay={fill:'#a24927',stroke:'$paper',width:2};
 const salt={fill:'$paper',stroke:'#235276',width:2};
 const goods={...optional,id:'goods',category:'Commerce',name:'Local resources',
  legend:[entry('point','Clay pits',clay),entry('point','Salt pans',salt)],features:[
   ...points([[297,319],[386,231],[499,282],[542,260],[672,272]],clay,6),
   ...points([[205,337],[279,353],[572,411],[664,400],[732,407]],salt,6)
  ]};

 world.layers.splice(1,0,wards,habitat);
 world.layers.splice(-1,0,hazards,cargo,goods);
 world.layerPresets=[
  {id:'markets',name:'Market wards',show:['wards','goods'],hide:['passages']},
  {id:'ecology',name:'Field survey',show:['habitat','goods'],hide:['roads','passages']},
  {id:'freight',name:'Freight network',show:['cargo','goods'],hide:['roads','passages'],opacity:{goods:.8}},
  {id:'pilot',name:'Pilot’s chart',available:['survey'],show:['hazards','cargo','exploration'],hide:['roads','passages','woodcut']}
 ];
 require('./survey.cjs')(world)
};
