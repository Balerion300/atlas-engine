'use strict';
// A fictional field sheet adds a castle and a village. The pilot has an
// older chart of the brook. Compare the estimate before choosing a bank.
const fs=require('node:fs'),path=require('node:path');
const demo=require('../../editor/coast-pair.js');
const Project=require('../../editor/project.js');
const {scan,carry}=require('../../src/transfers.cjs');
const cli=require('../../scripts/linked.cjs');
const {atomic,inputs}=require('../../src/linked.cjs');

function fieldSheet(){
 const config=demo(),detail=config.maps[0];
 config.id='glass-coast-transfer';
 detail.world.places.push({
  id:'shinglewatch',name:'Shinglewatch',kind:'castle',aliases:['Brook watch'],x:463,y:331,
  dates:{survey:{holder:'Keepers of the Beacon'},charter:{holder:'Glasswater Guild'}},
  description:'A watchtower by the eastern bank of the brook.',
  related:[['Orchard End','orchard-end'],['Later landing','new-landing']]
 },{
  id:'orchard-end',name:'Orchard End',kind:'village',x:615,y:275,available:['survey']
 },{
  id:'new-landing',name:'New Landing',kind:'port',x:237,y:379,available:['charter']
 });
 detail.art.byPlace??={};
 // The pilot already has a different drawing called "village".
 detail.art.symbols['orchard-cottage']=structuredClone(detail.art.symbols.village);
 detail.art.byPlace['orchard-end']={survey:'orchard-cottage'};
 detail.art.byPlace.shinglewatch={survey:'castle',charter:'tower'};
 detail.art.shields.shinglewatch={survey:'shield-star',charter:'shield-wave'};
 config.revision=inputs(config);
 return config
}

function example(){
 const source=fieldSheet(),project=new Project(source);
 const plan=scan(project,0,'survey',{kinds:['castle','village']});
 const village=plan.rows.find(r=>r.id==='orchard-end');
 const result=carry(project,0,'survey',[
  {id:'shinglewatch',point:[470,330],reason:'The watchtower is east of the brook.',
   review:'Verify the bend against the field sketch before accepting the east bank.'},
  {id:village.id,point:village.point,reason:'The village is inland, south of Highmere.'}
 ]);
 const config={...source,maps:result.maps,links:result.links};
 config.revision=inputs(config);
 new Project(config).check();
 return {config,plan}
}
function main(folder){
 const {plan,config}=example();
 for(const site of plan.rows){
  console.log(site.name,site.point?.map(n=>n.toFixed(2)).join(', '));
  for(const note of site.notes)console.log('  '+note.text)
 }
 if(!folder)return;
 const dir=path.resolve(folder),{maps,revision,...info}=config;
 fs.mkdirSync(dir);
 fs.mkdirSync(path.join(dir,'media'));
 for(const [name,data] of [['project',info],['detail',maps[0]],['overview',maps[1]]])
  atomic(path.join(dir,name+'.json'),JSON.stringify(data,null,2)+'\n');
 cli.launch(dir,cli.session(dir))
}
if(require.main===module)main(process.argv[2]);
module.exports={example,fieldSheet,main};
