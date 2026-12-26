'use strict';
// A registered folder contains data only. It never supplies JavaScript.
// Private adapter projects can instead call src/linked.cjs directly.
const fs=require('node:fs'),path=require('node:path');
const linked=require('../src/linked.cjs'),compile=require('../src/build.cjs').compile;
const {tileRange}=require('../src/renderer.js');
const demo=require('../editor/coast-pair.js');
const accuracy=require('../editor/accuracy.js');
const usage='node scripts/linked.cjs init <folder>\n'+
 'node scripts/linked.cjs open <folder>\n'+
 'node scripts/linked.cjs accuracy [folder [new-report.html [date [gap]]]]\n'+
 'node scripts/linked.cjs review <folder> <proposal.edits.json> [review-code]\n'+
 'node scripts/linked.cjs rollback <folder> [review-code]\n'+
 'node scripts/linked.cjs rebase <folder> [review-code]\n'+
 'node scripts/linked.cjs build <folder> <empty-output-folder>';
const need=(ok,message)=>{if(!ok)throw Error(message)};
const stat=f=>fs.lstatSync(f,{throwIfNoEntry:false});
const read=f=>{
 const s=stat(f);
 need(s?.isFile()&&s.size<=50000000,'Choose a local JSON file up to 50 MB. Check '+path.basename(f)+'.');
 return fs.readFileSync(f,'utf8').replace(/^\uFEFF/,'')
};
const json=f=>JSON.parse(read(f));
function empty(dir){
 need(!stat(dir)||stat(dir).isDirectory()&&!fs.readdirSync(dir).length,'Choose a new or empty output folder.');
 fs.mkdirSync(dir,{recursive:true})
}
function init(dir){
 empty(dir);
 const {maps,revision,...project}=demo();
 for(const [name,data] of [['project',project],['detail',maps[0]],['overview',maps[1]]])
  linked.atomic(path.join(dir,name+'.json'),JSON.stringify(data,null,2)+'\n');
 fs.mkdirSync(path.join(dir,'media'))
}
function images(root,maps){
 const files=new Map();
 function add(name){
  need(typeof name==='string'&&/^media\/(?:[a-z0-9_-]+\/)*[a-z0-9_-][a-z0-9_.-]*\.(png|jpe?g|webp)$/i.test(name),'Use a relative PNG, JPEG or WebP under media/.');
  if(files.has(name))return;
  let p=root;
  for(const s of name.split('/')){
   p=path.join(p,s);
   const item=stat(p);need(item&&!item.isSymbolicLink(),'Missing or linked media file '+name+'.')
  }
  need(stat(p).isFile()&&stat(p).size,'Expected a nonempty image at '+name+'.');files.set(name,p)
 }
 for(const {art} of maps){
  for(const spec of Object.values(art.symbols||{})){
   need(typeof spec!=='string'&&!spec.svg,'Use a local picture record or a drawing.');
   if(spec.url!=null)add(spec.url)
  }
  if(art.sheet!=null)add(art.sheet);
  const t=art.tiles;if(!t)continue;
  const {baseCols=1,baseRows=1,minLevel=0,maxLevel,maxGrid=maxLevel}=t;
  need([baseCols,baseRows,minLevel,maxLevel,maxGrid].every(Number.isSafeInteger)&&baseCols>0&&baseRows>0&&
   minLevel>=0&&minLevel<=maxLevel&&maxLevel<=15&&maxGrid>=0,'Check the local tile grid and levels.');
  need(typeof t.url==='string','Missing tile URL.');
  const area=[0,0,1,1];
  for(let z=minLevel;z<=maxLevel;z++){
   need(tileRange(t,area,area,z)<=100000,'Use a smaller local tile set.');
   tileRange(t,area,area,z,(url,box,fallback)=>{if(fallback)add(fallback);add(url)})
  }
  for(const [key,file] of Object.entries(t.overrides||{})){
   const [z,x,y]=key.split(/[\/-]/).map(Number),factor=2**Math.min(z,maxGrid);
   need(key===z+'/'+x+'-'+y&&[z,x,y].every(Number.isSafeInteger)&&minLevel<=z&&z<=maxLevel&&
    x>=0&&x<baseCols*factor&&y>=0&&y<baseRows*factor,'Unknown replacement tile '+key+'.');
   add(file)
  }
 }
 return files
}
function session(dir,update=false){
 need(stat(dir)?.isDirectory(),'Choose an existing project directory.');
 const info=json(path.join(dir,'project.json'));
 const maps=['detail','overview'].map(k=>json(path.join(dir,k+'.json')));
 images(dir,maps);
 // Hand-edited JSON always gets a content-derived revision. The packaged
 // demonstration alone accepts edits made in the ready-to-open sample.
 const pair={...info,maps};
 const sample=demo(),hash=linked.inputs(pair);
 pair.revision=hash===linked.inputs(sample)?sample.revision:hash;
 const file=path.join(dir,'overrides.json');
 need(!stat(file)||stat(file).isFile(),'Invalid ledger path.');
 return update?linked.rebase(pair,file):linked.open(pair,file)
}
function launch(dir,reg){
 const out=path.join(dir,'linked.html');
 const source=path.relative(dir,path.join(__dirname,'../editor'));
 const rel=(path.isAbsolute(source)?require('node:url').pathToFileURL(source).href:source.split(path.sep).map(encodeURIComponent).join('/'))+'/';
 const marker='<!-- Atlas linked launcher -->\n';
 if(stat(out))need(stat(out).isFile()&&fs.readFileSync(out,'utf8').startsWith(marker),'Existing linked.html is not a generated launcher.');
 const page=linked.launcher(reg.config,{assets:rel,solo:rel+'index.html'});
 linked.atomic(out,marker+page);
 console.log('Open '+out+' · '+reg.count+' accepted edits.')
}
function build(dir,reg,out){
 const maps=reg.applied.packs();
 const {data}=compile({title:reg.config.title,maps});
 const files=images(dir,maps);
 empty(out);
 for(const [name,bytes] of data)linked.atomic(path.join(out,name),bytes);
 for(const [name,file] of files)linked.atomic(path.join(out,name),fs.readFileSync(file));
 console.log('Reader written to '+out+'. The editor and ledger stay in the project folder.')
}
function main(args){
 const [action,folder,other,code]=args;
 if(action==='accuracy'){
  need(args.length<=5,usage);
  const project=folder?session(path.resolve(folder)).applied:new (require('../editor/project.js'))(demo());
  const report=accuracy.measure(project,{era:code,gap:args[4]==null?25:Number(args[4])});
  console.log(accuracy.text(report));
  if(other){
   need(/\.html$/i.test(other)&&!stat(other),'Choose a new .html file for the private survey report.');
   fs.writeFileSync(other,accuracy.html(report),{flag:'wx',mode:0o600});
   console.log('Private report saved to '+path.resolve(other))
  }
  return
 }
 need(folder&&['open','init','review','rollback','build','rebase'].includes(action),usage);
 const dir=path.resolve(folder);
 if(action==='init')init(dir);
 const rebase=action==='rebase',reg=session(dir,rebase);
 if(action==='init'||action==='open')return launch(dir,reg);
 if(action==='build'){need(other,usage);return build(dir,reg,path.resolve(other))}
 const rollback=action==='rollback';
 need(rebase||rollback||other,usage);
 const review=rebase?reg:reg.review(rollback?null:read(path.resolve(other))),approval=rebase||rollback?other:code;
 console.log(review.log);
 if(!approval){console.log('Review code   '+review.token+'\nNo changes applied.');return}
 review.accept(approval);launch(dir,session(dir))
}
module.exports={session,init,launch,build,images,main};
if(require.main===module)try{main(process.argv.slice(2))}catch(e){console.error(e.message);process.exitCode=1}
