'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {shape,render,group,path,place,edit}=require('../src/illustration.cjs');
const {pair,variant,sheet}=require('../examples/glass-coast/illustration.cjs');
test('Glass Coast edits just one roof in two instances of a watchtower',()=>{
 const before=sheet(pair),after=sheet(variant);
 assert.equal(before.match(/#a74d36/g).length,2);
 assert.equal(after.replace('#306875','#a74d36'),before);
 assert.equal(variant[0],pair[0]);assert.equal(pair[1].children[0],pair[0]);
 assert.equal(variant[1].children[0].children[1].attrs.fill,'#306875');
 assert.throws(()=>edit(pair,[1,3],()=>{}),/address/)
});
test('preserve paint order, spelling and labels in editable vector groups',()=>{
 assert.equal(render(group('A & B',[path('M0 0',{opacity:'0.50'},true)])),'<g inkscape:label="A &amp; B"><path d="M0 0" opacity="0.50" /></g>');
 assert.equal(render(shape('text',{},'a < b')),'<text>a &lt; b</text>');
 assert.match(sheet(pair),/translate\(24 0\) rotate\(0\) scale\(1\)/);
 assert.match(render(place([],0,'1.30',2,-10)),/translate\(0 1.30\) rotate\(-10\) scale\(2\)/);
 assert.throws(()=>place([],0,'1) skewX(2'));
 assert.throws(()=>shape('script'));
 assert.throws(()=>render(shape('g',{onload:'x'})));
 assert.throws(()=>render(shape('circle',{r:NaN})))
});
