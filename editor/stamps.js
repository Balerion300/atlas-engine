'use strict';
// Adapted and extended from atlas-symbol-editor/glass.js (8a78985).
// Glass Coast · CC BY 4.0, Atlas Engine contributors.
const AtlasStamps = (() => {
 const ink='#393531',stone='#ebd6a5',red='#ae5038',blue='#397277'
 const shape=(tag,attrs,children=null)=>({tag,attrs,children})
 const path=(d,fill=ink,stroke=ink,w=.8)=>shape('path',{d,fill,stroke,'stroke-width':w,'stroke-linejoin':'round'})
 const group=(name,children,x=0,y=0,s=1)=>shape('g',{'inkscape:label':name,transform:'translate('+x+' '+y+') scale('+s+')'},children)
 const range=(n,f)=>Array.from({length:n},(_,i)=>f(i))
 const roof=(colour)=>group('Spire',[
  path('M-14-36L0-59 14-36Z',colour),path('M0-59L6-36H14Z','#673b32',ink,.4),
  path('M0-57V-68M0-67Q6-70 13-65L0-63Z',colour),
  path('M-8-44H6M-5-49H4M-11-40H8','none',ink,.42)])
 const wall=(w,h)=>group('Stone courses',[
  path('M0 0V-'+h+'h'+w+'V0Z',stone),
  ...range(Math.floor(h/4),i=>path('M0 '+(-4*i-2)+'h'+w+'m-4 0v2m-6-2v2m-6-2v2','none','#aa8964',.42))])
 function tower(x,y,s=1,colour=red){
  return group('Watchtower',[
   group('Masonry',[wall(20,36)],-10),path('M3-36H10V0H3Z','#b69469','none'),
   path('M-12 0V-4H12V0ZM-12-36H12V-32H-12Z',stone),
   ...[-6,0,6].map(a=>group('Arched window',[path('M-1-20V-26Q0-29 1-26V-20Z')],a)),
   path('M-2-9V-15Q0-18 2-15V-9Z'),roof(colour)],x,y,s)
 }
 const pine=(x,y,s)=>group('Cypress',[path('M0 0V-6M0-32Q-11-5 0-5Q10-6 0-32Z','#507465'),path('M0-6V-26L4-12Z','#31544d','none')],x,y,s)
 const house=(x,y,s,c)=>group('Hall',[group('Facade',[wall(32,18)],-16),path('M-20-18L-10-30H11L20-18Z',c),
 path('M-12-18L-6-30M-3-18L0-30M7-18L5-30','none',ink,.5),
 path('M-3 0V-10Q0-16 3-10V0ZM-12-7V-12H-9V-7ZM9-7V-12H12V-7Z')],x,y,s)
 const land=group('Headland',[path('M-76 6L-56-6-36-8-26-16 29-13 48-5 72 5 54 11 15 13-12 12-55 10Z','#9aa57a'),
 path('M-64 8L-48 1-31 6-14 3 6 9 19 5 35 6 53 2 65 7 39 15-24 16Z','#c5ab7c'),
 path('M-68 13H-27M-46 19H4M16 17H56M-6 22H29M51 11H74','none',blue,1.3)])
 const gate=group('Gatehouse',[group('Curtain',[wall(80,16)],-40,4),
 ...range(10,i=>path('M'+(-40+i*8)+'-12v-4h5v4',stone)),
 path('M-12 5V-21H12V5Z',stone),path('M-7 5V-6Q0-18 7-6V5Z'),
 path('M-10-20V-24H-6V-20H-2V-24H2V-20H6V-24H10V-20Z',stone),
 path('M-7 5L-17 15H13L7 5Z','#f0dfb8')])
 const trees=group('Cypress grove',[pine(-55,4,1),pine(-45,3,1.4),pine(54,4,.9),pine(47,4,1.2)])

 const avoid='#f2e7bc'
 const sail=group('Fishing boat',[path('M-25 3L-19 10H17L25 3Z',red),
  path('M0 4V-37M-2-34L-20-1H-2ZM3-28L19 0H3Z',avoid),
  path('M1-36L14-31L1-29Z',red)],-55,5,.95)
 const wheel=group('Sails',Array.from({length:4},(_,i)=>shape('g',{transform:'rotate('+(i*90+28)+')'},[
  path('M0 0V-40H7V-11H0Z',avoid),path('M0-15H7M0-21H7M0-27H7M0-33H7','none',ink,.65)])),0,-37)
 const market=group('Market stalls',Array.from({length:4},(_,i)=>house(-38+i*25,8,.69,i%2?red:blue)))
 const fort=[land,trees,tower(2,-9,1.15,blue),house(-10,-10,1.35,red),gate,tower(-36,5,.85),tower(36,5,.85)]
 const buildings={
  castle:['Castle',84,[...fort]],
  town:['Town',82,[land,trees,tower(-12,-7,1.05,red),house(18,-12,1.16,blue),house(-29,-4,.95,blue),
   house(33,-1,1.05,red),market]],
  village:['Village',68,[land,trees,house(0,-8,1.1,red),house(-21,4,.9,blue),house(19,5,.94,red)]],
  port:['Harbour',84,[land,tower(-19,-7,.88,blue),house(14,-4,1.1,red),house(-37,5,.86,red),
   house(-6,6,.83,blue),house(39,5,.76,blue),sail]],
  tower:['Watchtower',71,[land,trees,tower(0,0,1.32),house(-21,6,.65,blue)]],
  city:['Walled city',105,[land,trees,tower(-12,-14,1.34,blue),tower(16,-11,1.18,red),
   house(-25,-14,1.2,red),house(27,-9,1.14,blue),tower(40,-8,.84),
   house(0,-6,1.25,red),market,gate,tower(-43,6,.69,blue),tower(44,7,.69,blue)]],
  abbey:['Abbey',72,[land,trees,tower(-29,-6,1,blue),tower(27,-7,1,blue),
   house(-10,-8,1.43,red),house(15,5,1.1,blue),house(-23,6,.85,red)]],
  mill:['Windmill',66,[land,trees,tower(0,0,1.04),house(-30,6,.67,red),wheel]],
  gate:['Gatehouse',52,[gate],[-43,-27,86,45]],
  hall:['Hall',46,[house(0,0,1,blue)],[-22,-32,44,35]]
 }
 return Object.fromEntries(Object.entries(buildings).map(([id,[name,size,tree,viewBox]])=>[id,{
  name,kind:id,size,drawing:{name,tree,anchor:[0,0]},viewBox:viewBox||[-82,id==='city'?-110:-99,164,id==='city'?136:125]
 }]))
})()
if(typeof module!=='undefined'&&module.exports)module.exports=AtlasStamps
