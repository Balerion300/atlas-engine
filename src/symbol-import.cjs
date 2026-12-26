'use strict'
// Parse editor data before passing it to the trusted illustration renderer.
const {render,place}=require('./illustration.cjs')
const tags=new Set('g path circle ellipse text polygon polyline rect line'.split(' '))
const keys=new Set(('inkscape:label x y x1 y1 x2 y2 width height cx cy rx ry r d points fill stroke opacity stroke-width stroke-linecap stroke-linejoin stroke-dasharray fill-rule transform font-size font-weight font-family paint-order text-anchor display fill-opacity stroke-opacity').split(' '))
const hash=s=>require('node:crypto').createHash('sha256').update(s).digest('hex')
function parseSymbol(json){
 if(typeof json!=='string'||new TextEncoder().encode(json).length>25000000)throw Error('Expected editor JSON up to 25 MB')
 const pack=JSON.parse(json.replace(/^\uFEFF/,''))
 if(!Array.isArray(pack?.symbols)||pack.symbols.length!==1)throw Error('Save one symbol at a time')
 const {name,tree,anchor=[0,0]}=pack.symbols[0]
 if(typeof name!=='string'||!name.trim()||name.length>200||!Array.isArray(tree)||!tree.length)throw Error('Invalid symbol')
 if(!Array.isArray(anchor)||anchor.length!==2||!anchor.every(Number.isFinite))throw Error('Invalid anchor')
 let count=0
 function read(n,depth=0){
  if(++count>50000||depth>48)throw Error('Excessive nesting or node count')
  if(typeof n==='string'&&depth)return n
  if(!tags.has(n?.tag)||!n.attrs||typeof n.attrs!=='object'||Array.isArray(n.attrs))throw Error('Unsupported element')
  const attrs={}
  for(const [k,v] of Object.entries(n.attrs)){
   if(!keys.has(k)||!(typeof v==='string'||Number.isFinite(v))||/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(String(v)))throw Error('Invalid drawing attribute '+k)
   if(['stroke','fill'].includes(k)&&! /^(#[a-f0-9]{3,8}|[a-z]+|rgba?\([\d.,% ]+\))$/i.test(v))throw Error('Invalid paint')
   attrs[k]=v
  }
  if(n.children!==null&&!Array.isArray(n.children))throw Error('Invalid children')
  return {tag:n.tag,attrs,children:n.children?.map(c=>read(c,depth+1))??null,space:n.space===true}
 }
 return {name,tree:tree.map(n=>read(n)),anchor}
}
function artwork(symbol){
 const [x,y]=symbol.anchor
 return render(x||y?place(symbol.tree,-x,-y):symbol.tree)
}
// slots are adapter-owned. Never use a filename or an assignment from an import.
function planImport(json,slots,scope){
 const symbol=parseSymbol(json),after=artwork(symbol)
 if(!slots.length||new Set(slots.map(s=>s.era)).size!==slots.length)throw Error('Expected unique active eras')
 const affected=slots.filter(s=>scope==='*'||s.era===scope)
 if(!affected.length)throw Error('Unknown or unavailable era')
 const changes=affected.map(({era,maps,before})=>({era,maps,before,after,changed:before!==after}))
 return {symbol,changes,digest:hash(JSON.stringify([symbol,changes]))}
}
// Portable projects keep the drawing tree. Both exports consume the very
// same allowlisted drawing, with its registration point at the local origin.
function materialize(art){
 if(!Object.values(art.symbols||{}).some(s=>s?.drawing!=null))return art
 const symbols=Object.fromEntries(Object.entries(art.symbols).map(([key,spec])=>{
  if(spec?.drawing==null)return [key,spec]
  const {drawing,viewBox:box,...style}=spec
  if(!Array.isArray(box)||box.length!==4||!box.every(Number.isFinite)||box[2]<=0||box[3]<=0)
   throw Error('Expected a positive viewBox for '+key)
  const clean=parseSymbol(JSON.stringify({symbols:[drawing]}))
  const svg='<svg xmlns="http://www.w3.org/2000/svg" xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape" viewBox="'+box.join(' ')+'">'+artwork(clean)+'</svg>'
  return [key,{...style,viewBox:box,anchor:[-box[0]/box[2],-box[1]/box[3]],svg,url:'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg)}]
 }))
 return {...art,symbols}
}
module.exports={parseSymbol,artwork,planImport,materialize}
