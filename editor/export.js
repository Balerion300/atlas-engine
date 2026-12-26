'use strict';
// Inline only the compiled reader. Never copy the editor, local tracing sheet,
// change history or symbol shelf into a distribution.
function offlineReader(kit,{world,art}){
 const {data,catalog}=kit.compile({title:world.name,maps:[{world,art}]});
 catalog.embedded=true;
 const {html,css,license}=kit.files;
 const text=String(world.name).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
 const payload=JSON.stringify(Object.fromEntries([...data.values()].map(({name,object})=>[name,object])))
  .replaceAll('<','\\u003c');
 const head='<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; img-src data: blob:; style-src \'unsafe-inline\'; script-src \'unsafe-inline\'; form-action \'none\'; base-uri \'none\'">';
 const tail='<script id="atlas-data" type="application/json">'+payload+'</script>\n'+
  '<script>\n/*\n'+license+'\n*/\n'+
  "Object.assign(window,JSON.parse(document.getElementById('atlas-data').textContent));\n"+
  '('+kit.runtime.toString()+')(true);\n</script>';
 return html.replace(/<link rel="stylesheet"[^>]+>\s*/g,'')
  .replace('<title>Atlas</title>',()=>head+'\n<title>'+text+'</title>\n<style>\n'+css+'\n</style>\n')
  .replace(/<script src="engine\/packs.js">[\s\S]+?<\/script>\s*(?=<\/body>)/,()=>tail+'\n')
}
// Rasterise only the selected Symbol Editor trees for a reader copy.
// The editable source and print drawing always keep their vectors.
async function readerPictures(kit,art){
 const result=kit.symbols.materialize(art);
 for(const [id,source] of Object.entries(art.symbols)){
  if(!source.drawing)continue;
  const {svg,...item}=result.symbols[id];
  const [, ,w,h]=item.viewBox;
  const size=Math.max(384,Math.min(1024,Math.round((item.size||84)*6)));
  const canvas=document.createElement('canvas'),image=new Image();
  canvas.width=Math.max(1,Math.round(w/Math.max(w,h)*size));
  canvas.height=Math.max(1,Math.round(h/Math.max(w,h)*size));
  image.src=item.url;await image.decode();
  canvas.getContext('2d').drawImage(image,0,0,canvas.width,canvas.height);
  item.url=canvas.toDataURL('image/png');result.symbols[id]=item
 }
 return result
}
async function exportPNG(kit,project,era){
 const xml=kit.svg(project.world,project.art,{era,legend:false});
 const data=new DOMParser().parseFromString(xml,'image/svg+xml').documentElement;
 if(data.localName!=='svg')throw Error('The SVG proof could not be decoded.');
 const canvas=document.createElement('canvas'),image=new Image();
 const {width:w,height:h}=data.viewBox.baseVal;
 const scale=3000/Math.max(w,h);
 canvas.width=Math.max(1,Math.round(w*scale));canvas.height=Math.max(1,Math.round(h*scale));
 data.setAttribute('width',canvas.width);data.setAttribute('height',canvas.height);
 const uri=URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(data)],{type:'image/svg+xml'}));
 try{
  image.src=uri;await image.decode();
  canvas.getContext('2d').drawImage(image,0,0,canvas.width,canvas.height);
  return await new Promise((ok,fail)=>canvas.toBlob(b=>b?ok(b):fail(Error('Could not render the image.')),'image/png'))
 }finally{URL.revokeObjectURL(uri)}
}
if(typeof module!=='undefined'&&module.exports)module.exports=offlineReader;
