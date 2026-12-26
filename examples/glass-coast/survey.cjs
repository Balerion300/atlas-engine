'use strict'
const fs=require('node:fs')
const path=require('node:path')
const {fromGeoJSON}=require('../../src/geojson.cjs')
module.exports=function survey(world){
 const file=path.join(__dirname,'survey.geojson')
 const features=fromGeoJSON(JSON.parse(fs.readFileSync(file,'utf8')),{coordinates:'local'})
 world.layers.splice(-1,0,{
  id:'exploration',name:'Pilot’s soundings',category:'Exploration',available:['survey'],
  visible:false,adjustable:true,opacity:.94,features,
  legend:[
   {type:'area',label:'Charted waters',style:features[0].style},
   {type:'line',label:'Survey track',style:features[1].style},
   {type:'point',label:'Depth reading',style:features[2].style}
  ]
 })
}
