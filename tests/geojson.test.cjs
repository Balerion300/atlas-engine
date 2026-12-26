'use strict'
const test=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const os=require('node:os')
const path=require('node:path')
const {spawnSync}=require('node:child_process')
const {toGeoJSON,fromGeoJSON}=require('../src/geojson.cjs')
const demo=require('../examples/glass-coast/build.cjs')
const local={coordinates:'local'}
const fixture=path.join(__dirname,'../examples/glass-coast/survey.geojson')
const survey=JSON.parse(fs.readFileSync(fixture))
const one=(type,coordinates,properties={},id='ridge')=>({
 type:'FeatureCollection',features:[{type:'Feature',id,properties,geometry:{type,coordinates}}]
})
test('Glass Coast survey imports as editable map features and round-trips with its hole, dashes and radii',()=>{
 const rows=fromGeoJSON(survey,local)
 assert.equal(rows.length,9)
 assert.equal(rows[0].holes[0].length,4)
 assert.deepEqual(rows[1].style.dash,[9,4])
 assert.equal(rows.at(-1).r,4.5)
 assert.deepEqual(rows,demo().world.layers.find(l=>l.id==='exploration').features)
 const back=toGeoJSON(rows,local)
 assert.equal(back.atlasCoordinates,'local')
 assert.equal(back.features[0].geometry.coordinates[1].length,5)
 assert.deepEqual(fromGeoJSON(back,local),rows)
 assert.throws(()=>toGeoJSON(demo().world.layers[0].features,local),/SVG paths/)
})
test('Geographic input uses an explicit extent, flips north up, offsets the page and exports geographic ring order',()=>{
 const frame={bbox:[-20,20,20,60],bounds:[11,14,1000,500]}
 const a=[[-20,60],[20,60],[20,20],[-20,20],[-20,60]]
 const b=[[-10,30],[10,30],[10,50],[-10,50],[-10,30]]
 const collection=one('Polygon',[a,b],{name:'Reedhaven',available:['charter'],aliases:['Old quay'],private:'discard'},12)
 const rows=fromGeoJSON(collection,{...frame,prefix:'outer-'})
 assert.equal(rows[0].id,'outer-12')
 assert.equal(rows[0].private,undefined)
 assert.deepEqual(rows[0].points,[[11,14],[1011,14],[1011,514],[11,514]])
 assert.equal(rows[0].holes[0].length,4)
 const result=toGeoJSON(rows,frame)
 assert.equal('atlasCoordinates' in result,false)
 assert.deepEqual(result.features[0].geometry.coordinates,[a.slice().reverse(),b.slice().reverse()])
 assert.deepEqual(result.features[0].properties,{name:'Reedhaven',available:['charter'],aliases:['Old quay']})
 assert.throws(()=>fromGeoJSON(survey,frame),/Local map units/)
 assert.throws(()=>fromGeoJSON(collection,{...frame,...local}),/Choose/)
 assert.throws(()=>fromGeoJSON(collection,{...frame,bbox:[170,0,-170,1]}),/antimeridian/)
 assert.throws(()=>fromGeoJSON(one('Point',[182,60]),frame),/out of range/)
 assert.throws(()=>toGeoJSON([{x:1e10,y:15,r:1}],frame),/out of range/)
})
test('Mixed collections and multipart drawings split with unique IDs. Unknown source fields never enter the reader.',()=>{
 const c=one('GeometryCollection',null,{name:'Pilot',kind:'survey',script:'ignored',style:{stroke:'$ink',onload:'ignored'}})
 const path=[[0,0],[1,1]],polygon=[[[0,0],[1,0],[1,1],[0,0]]]
 c.features[0].geometry.geometries=[
  {type:'MultiLineString',coordinates:[path,path]},
  {type:'MultiPolygon',coordinates:[polygon,polygon]},
  {type:'Point',coordinates:[2,3]}
 ]
 const rows=fromGeoJSON(c,{...local,radius:7})
 assert.deepEqual(rows.map(f=>f.id),[1,2,3,4,5].map(i=>'ridge-'+i))
 assert.equal(rows[4].r,7)
 assert.deepEqual(rows[0].style,{stroke:'$ink'})
 assert.equal(JSON.stringify(rows).includes('ignored'),false)
 assert.deepEqual(toGeoJSON(rows,local).features.map(f=>f.geometry.type),['LineString','LineString','Polygon','Polygon','Point'])
 assert.deepEqual(toGeoJSON([{points:[{x:1,y:2},{x:3,y:4}]}],local).features[0].geometry.coordinates,[[1,2],[3,4]])
 c.features.push(one('Point',[0,0],{},'ridge-2').features[0])
 assert.throws(()=>fromGeoJSON(c,local),/Duplicate feature ID/)
})
test('Malformed and unsupported geometry fails clearly before export',()=>{
 for(const [type,coords,error] of [
  ['Point',[1,Infinity],/finite/],['Point',[1,2,3],/two/],['MultiPoint',[],/nonempty/],
  ['LineString',[[0,0]],/two/],['Polygon',[[[0,0],[1,0],[0,1],[1,1]]],/closed/],
  ['Polygon',[[[0,0],[1,0],[2,0],[0,0]]],/nonzero/],['Ellipse',[],/Unsupported/]
 ])assert.throws(()=>fromGeoJSON(one(type,coords),local),error)
 assert.throws(()=>fromGeoJSON(survey),/Choose/)
 assert.throws(()=>toGeoJSON([]),/Choose/)
 assert.throws(()=>fromGeoJSON({...survey,crs:{}},local),/reproject/i)
 assert.throws(()=>fromGeoJSON(one('Point',[1,2],{style:{fill:'url(bad)'}}),local),/paint/)
 assert.throws(()=>fromGeoJSON(one('Point',[1,2],{radius:0}),local),/radius/)
 assert.throws(()=>fromGeoJSON(one('Point',[1,2],{style:{opacity:2}}),local),/Opacity/)
 assert.throws(()=>fromGeoJSON(one('Point',[1,2],{style:{dash:[-3]}}),local),/dash/)
 assert.throws(()=>fromGeoJSON(one('Point',[1,2],{},'bad/id'),local),/Invalid feature ID/)
})
test('Author CLI builds Glass Coast with an external layer, exports without overwriting and guards source paths',t=>{
 const tmp=fs.realpathSync(os.tmpdir()),dir=fs.mkdtempSync(path.join(tmp,'atlas-geo-'))
 t.after(()=>{
  assert.equal(fs.realpathSync(dir),dir);assert.equal(path.dirname(dir),tmp)
  assert.match(path.basename(dir),/^atlas-geo-\w+$/)
  fs.rmSync(dir,{recursive:true,maxRetries:3})
 })
 const file=x=>path.join(dir,x)
 function run(cmd,error,...args){
  const res=spawnSync(process.execPath,[path.join(__dirname,'../scripts/atlas.cjs'),cmd,dir,...args,'--json'],{encoding:'utf8'})
  assert.equal(res.status,error?1:0,res.stdout+res.stderr)
  const out=JSON.parse(res.stdout)
  if(error)assert.match(out.errors[0],error)
  return out
 }
 fs.mkdirSync(file('layers'));fs.copyFileSync(fixture,file('layers/depths.geojson'))
 const {world,art}=demo()
 const layer=world.layers.find(l=>l.id==='exploration')
 delete layer.features
 layer.geojson={file:'layers/depths.geojson',coordinates:'local'}
 // The CLI uses portable symbol paths, while the JS demo can also draw
 // arbitrary trusted illustrations.
 art.symbols=Object.fromEntries(Object.keys(art.symbols).map(k=>[k,['M0 0h8v8z']]))
 const save=()=>fs.writeFileSync(file('map.json'),JSON.stringify({world,art}))
 save()
 assert.ok(run('check').layers.includes('exploration'))
 const report=run('build')
 assert.ok(fs.existsSync(report.proof))
 assert.ok(!fs.existsSync(file('dist/layers')))
 const built=fs.readFileSync(file('dist/map.svg'),'utf8')
 assert.ok(!built.includes('depths.geojson'))
 assert.match(built,/soundings/i)
 assert.equal(run('export',null,'exploration','depths-copy.geojson','--local').features,9)
 const copy=JSON.parse(fs.readFileSync(file('depths-copy.geojson'),'utf8'))
 assert.deepEqual(fromGeoJSON(copy,local),fromGeoJSON(survey,local))
 run('export',/already exists/,'exploration','depths-copy.geojson','--local')
 run('export',/filename/,'exploration','../other.geojson','--local')
 run('export',/SVG paths/,'coast','drawing.geojson','--local')
 assert.ok(!fs.existsSync(file('drawing.geojson')))
 run('export',/bbox/,'exploration','location.geojson','--bbox=0,,1,2')
 run('export',null,'exploration','location.geojson','--bbox=-20,20,20,60')
 const geographic=JSON.parse(fs.readFileSync(file('location.geojson'),'utf8'))
 assert.equal(geographic.atlasCoordinates,undefined)
 layer.geojson.file='../other.geojson';save();run('check',/local source/)
 layer.geojson.file='layers/DEPTHS.geojson';save();run('check',/case mismatch/)
 layer.geojson.file='layers/depths.geojson';delete layer.geojson.coordinates;save()
 run('check',/Choose coordinates/)
 layer.features=[];save();run('check',/features or geojson/)
})
