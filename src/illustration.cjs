'use strict';
// A build-time drawing tree for trusted artwork. No browser DOM required.
const tags=new Set(['svg','g','path','rect','circle','ellipse','polygon','polyline','line','text','use']);
function shape(tag,attrs={},children=null,space=false){
 if(!tags.has(tag))throw Error('Unknown drawing element '+tag);
 return {tag,attrs,children,space}
}
const group=(label,children)=>shape('g',{'inkscape:label':label},children);
const path=(d,paint={},space=false)=>shape('path',{d,...paint},null,space);
const escape=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
function render(node){
 if(Array.isArray(node))return node.map(render).join('');
 if(typeof node==='string')return escape(node);
 const {tag,attrs,children,space}=node;
 if(!tags.has(tag))throw Error('Unknown drawing element '+tag);
 let s='<'+tag;
 for(const [key,value] of Object.entries(attrs)){
  if(!/^[a-zA-Z_][\w:.-]*$/.test(key)||/^on/i.test(key))throw Error('Invalid drawing attribute '+key);
  if(typeof value!=='string'&&!Number.isFinite(value))throw Error('Invalid value for '+key);
  s+=' '+key+'="'+escape(value)+'"'
 }
 return s+(children===null?(space?' />':'/>'):'>'+render(children)+'</'+tag+'>')
}
// Address an occurrence, not a component definition shared by several icons.
function edit(tree,indices,change){
 function at(node,i){
  if(i===indices.length)return change(node);
  const a=Array.isArray(node)?node:node.children,k=indices[i];
  if(!Array.isArray(a)||!Number.isInteger(k)||k<0||k>=a.length)throw Error('Invalid drawing address');
  const next=a.slice();next[k]=at(a[k],i+1);
  return Array.isArray(node)?next:{...node,children:next}
 }
 return at(tree,0)
}
// Accept original decimal spellings as well as numbers, including trailing zeros.
function place(children,x,y,scale=1,angle=0){
 for(const n of [x,y,scale,angle]){
  if(!['number','string'].includes(typeof n)||!/^[-+]?(?:[0-9]+[.]?[0-9]*|[.][0-9]+)(?:e[-+]?[0-9]+)?$/i.test(String(n))||!Number.isFinite(Number(n)))throw Error('Invalid placement')
 }
 return shape('g',{transform:'translate('+x+' '+y+') rotate('+angle+') scale('+scale+')'},Array.isArray(children)?children:[children])
}
module.exports={shape,group,path,place,render,edit};
