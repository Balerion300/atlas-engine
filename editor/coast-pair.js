'use strict';
// A field survey and a smaller sailing chart of the same four towns.
function coastPair(){
 const Draft=typeof module!=='undefined'&&module.exports?require('./model.js'):AtlasDraft;
 const a=Draft.sample().pack(),b=structuredClone(Draft.tools.sample());
 const {world,art}=b;
 delete world.placementChecks;
 world.id=art.world='glass-passage';art.id='pilot-ink';
 world.name='The Pilot’s Chart';
 Object.assign(art.theme,{ocean:'#96bdca',land:'#eee3bc',ink:'#354947',fitMarks:true,clipSheet:true});
 for(const p of world.places){p.iconSize=40;p.labelSize=14}
 // The pilot used a different survey and omitted a minor bend.
 const site=world.places.find(p=>p.id==='spire-hill');
 site.x=343;site.y=246;
 const points=world.roads['Ridge road'];
 points[4]=[site.x,site.y];points.splice(2,1);
 world.layers.find(l=>l.id==='roads').features[0].points=structuredClone(points);
 a.world.name='The Glass Coast';
 const arms=(field,d)=>({viewBox:[0,0,40,48],width:40,height:48,anchor:[.5,.5],size:25,paths:[
  {d:'M2 3H38V20Q38 36 20 46Q2 36 2 20Z',style:{fill:field,stroke:'#383c30',width:1.75}},
  {d,style:{stroke:'#f9edc3',fill:'#f9edc3',width:1.25}}
 ]});
 for(const pack of [a,b]){
  pack.art.symbols['shield-star']=arms('#9a4837','M20 6L23 18L34 20L23 23L20 36L17 23L6 20L17 18Z');
  pack.art.symbols['shield-wave']=arms('#205569','M4 13Q11 19 20 13T36 13V18Q29 12 20 18T4 18Z M6 25Q13 31 20 25T34 25V29Q27 24 20 30T7 30Z');
  pack.art.shields={'spire-hill':{survey:'shield-star',charter:'shield-wave'},highmere:'shield-wave'};
  const spire=pack.world.places.find(p=>p.id==='spire-hill');
  spire.dates={survey:{holder:'Keepers of the Beacon'},charter:{holder:'Glasswater Guild'}};
 }
 // The second chart uses path artwork for the shore. Register the shared
 // survey rings separately so both brushes can stop at the coast.
 const land=structuredClone([...a.world.layers,...a.art.layers||[]].find(l=>l.id==='coast').features.map(f=>f.points));
 return {id:'glass-coast-pair',revision:'coast-pair-2',title:'Glass Coast',maps:[a,b],channels:[['streams'],['streams']],
  terrain:[{insertBefore:'streams',landLayer:'coast'},{insertBefore:'streams',land}],
  links:world.places.map(p=>p.id),focus:{id:'spire-hill',zoom:[2.14,1.7],centres:[[317,260],[397,333]]},trips:[['reedhaven','highmere'],['reedhaven','highmere']]}
}
if(typeof module!=='undefined'&&module.exports)module.exports=coastPair;
