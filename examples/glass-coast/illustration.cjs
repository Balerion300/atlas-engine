'use strict';
const {group,path,shape,place,edit,render}=require('../../src/illustration.cjs');
const tower=group('Watchtower',[
 path('M7 25V10H19V25Z',{fill:'#ead8a8',stroke:'#342c28'}),
 path('M4 10L13 2L22 10Z',{fill:'#a74d36'}),
 shape('rect',{x:12,y:14,width:2,height:4,fill:'#342c28'})
]);
const pair=[tower,place(tower,24,0)];
const variant=edit(pair,[1,0,1],roof=>({...roof,attrs:{...roof.attrs,fill:'#306875'}}));
const sheet=body=>render(shape('svg',{xmlns:'http://www.w3.org/2000/svg','xmlns:inkscape':'http://www.inkscape.org/namespaces/inkscape',viewBox:'0 0 50 28'},body));
if(require.main===module)console.log(sheet(variant));
module.exports={pair,variant,sheet};
