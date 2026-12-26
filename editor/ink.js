'use strict';
// Hand-inked terrain. All measurements here are in map units. Rendering a
// stroke again from its seed and centreline produces the same editable paths.
const AtlasInk=(()=>{
 const theme={
  ocean:'#89bbbc',land:'#f3e7c2',paper:'#fff5da',wave:'#e4f1d7',ink:'#293f3c',
  wood:'#548066',accent:'#b35335',route:'#aa4128',river:'#5d9fa9',hill:'#a9af7a',
  rock:'#cab892',edge:'#518d92',road:'#814631',labelSize:16,iconSize:68,maxZoom:64,clipSheet:true,fitMarks:true
 };
 const names={land:'Land',lake:'Lake',wood:'Woodland',mountain:'Mountains',hill:'Hills',
  field:'Farmland',marsh:'Marsh',area:'Overlay',road:'Road',river:'River',sea:'Sea lane'};
 const brushes=['wood','mountain','hill','field','marsh'];
 const surfaces=['land','lake','area'];
 const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
 const round=n=>Math.round(n*100)/100;
 const xy=p=>p.slice(0,2);
 function random(seed){
  let x=seed|0;
  return ()=>{x=(Math.imul(x,1664525)+1013904223)>>>0;return x/4294967296}
 }
 function simplify(line,tolerance=1){
  if(line.length<3)return line.slice();
  const last=line.length-1,queue=[[0,last]],keep=new Set([0,last]);
  while(queue.length){
   const [start,end]=queue.pop(),[x,y]=line[start],dx=line[end][0]-x,dy=line[end][1]-y;
   let max=tolerance,index;
   for(let i=start+1;i<end;i++){
    const a=line[i][0]-x,b=line[i][1]-y;
    const t=Math.max(0,Math.min(1,(a*dx+b*dy)/(dx*dx+dy*dy||1)));
    const d=Math.hypot(a-t*dx,b-t*dy);
    if(d>max){index=i;max=d}
   }
   if(index!=null){keep.add(index);queue.push([start,index],[index,end])}
  }
  return [...keep].sort((a,b)=>a-b).map(i=>line[i])
 }
 // Cardinal splines pass through every knot, including snapped junctions.
 // Publish the samples themselves so the planner follows the painted curves.
 function curve(nodes,smooth=0,close=false){
  if(!smooth||nodes.length<3)return nodes.map(xy);
  const out=[],n=nodes.length,at=i=>nodes[close?(i+n)%n:Math.min(n-1,Math.max(0,i))];
  for(let i=0;i<n-(close?0:1);i++){
   const a=at(i-1),b=at(i),c=at(i+1),d=at(i+2),span=distance(b,c);
   const k=smooth*span/Math.max(.0001,span+distance(a,b));
   const h=smooth*span/Math.max(.0001,span+distance(c,d));
   out.push(xy(b));
   const steps=Math.min(14,Math.max(3,Math.ceil(span/5)));
   for(let j=1;j<steps;j++){
    const t=j/steps,m=t*t*(3-2*t);
    out.push([0,1].map(r=>round(b[r]+(c[r]-b[r])*m+k*(c[r]-a[r])*t*(1-t)**2-h*(d[r]-b[r])*t*t*(1-t))))
   }
  }
  if(!close)out.push(xy(nodes.at(-1)));
  return out
 }
 function scatter(nodes,radius,rate,seed,single){
  const rnd=random(seed),points=[];
  const lengths=nodes.map((p,i)=>i?distance(p,nodes[i-1]):0);
  const length=lengths.reduce((a,b)=>a+b,0);
  const count=single?1:Math.min(440,Math.max(1,Math.round((radius*radius*2.7+radius*2*length)*rate)));
  let index=1,used=0;
  for(let i=0;i<count;i++){
   const target=length*(i+rnd())/count;
   while(index<nodes.length-1&&used+lengths[index]<target)used+=lengths[index++];
   const a=nodes[index-1],b=nodes[index]||a,t=(target-used)/(lengths[index]||1);
   const angle=rnd()*Math.PI*2,r=single?0:radius*Math.sqrt(rnd())*.94;
   points.push([a[0]+t*(b[0]-a[0])+r*Math.cos(angle),a[1]+t*(b[1]-a[1])+r*Math.sin(angle),.73+rnd()*.54])
  }
  return points.sort((a,b)=>a[1]-b[1])
 }
 function covered([x,y],cuts){
  return cuts.some(({points,radius:r})=>points.some(([u,v],i)=>{
   const [a,b]=points[i+1]||[u,v],dx=a-u,dy=b-v;
   const t=Math.max(0,Math.min(1,((x-u)*dx+(y-v)*dy)/(dx*dx+dy*dy||1)));
   return (x-u-t*dx)**2+(y-v-t*dy)**2<=r*r
  }))
 }
 function paint(tool,nodes,{radius=28,seed=1,density=1,size=1,single=false,tint,cuts=[]}={}){
  const green=tint||'$wood',tone=tint||'$hill',rock=tint||'$rock';
  const rnd=random(seed+2181),rate={wood:1/114,mountain:1/1380,hill:1/535,field:1/467,marsh:1/142}[tool];
  const stamps=scatter(nodes,radius,rate*density/(size*size),seed,single);
  // Batch nearby strokes of the same colour into compact compound paths.
  const ink=[],rows=new Map();
  for(const [x,y,z] of stamps){
   const s=(single?1:z)*size,base=Math.round(y/({mountain:13,hill:8}[tool]||5)/size);
   if(!rows.has(base))rows.set(base,new Map());
   const row=rows.get(base);
   // Consume the same random choices for omitted marks. Clearing a gap
   // must not change the remaining silhouettes or colours.
   const skip=cuts.length&&covered([x,y-s*({mountain:16,wood:8,hill:6,marsh:3}[tool]||0)],cuts);
   const add=(order,fill,stroke,width,points,close=false,opacity=1)=>{
    if(skip)return;
    const key=[order,fill,stroke,width,opacity].join('|');
    if(!row.has(key))row.set(key,{order,d:'',style:{fill,stroke,width:round(width*size),opacity}});
    let d='M';
    for(let i=0;i<points.length;i+=2)d+=round(x+s*points[i])+' '+round(y+s*points[i+1])+' ';
    row.get(key).d+=d.trim()+(close?'Z':'')
   };
   const line=(i,c,w,p,op)=>add(i,'none',c,w,p,false,op);
   const face=(i,c,p,w=.78,edge='$ink',op)=>add(i,c,edge,w,p,true,op);
   if(tool==='wood'){
    const a=rnd(),h=12+rnd()*8;
    line(0,green,1.3,[-7,1,7,0],.44);
    line(1,'$ink',1,[0,1,0,-6]);
    if(a<.68){
     const u=rnd()*2-1;
     face(2,a<.2?'#7b975e':green,[-6,-2,-3.1,-7,-4.8,-6.8,-2,-11,-3.2,-11,u,-h,3.8,-10,2,-10,5,-6,3,-6,6,-2,0,-3]);
     face(3,'#294f43',[u,-h+.8,0,-4,5.2,-2.6,2,-6.8,4,-6.3,1,-11,2.4,-11],0,'none',.74);
     line(4,'#e1dea1',.62,[-4.5,-4,-1.2,-8,-2.8,-7.8,-.4,-13])
    }else{
     face(2,a<.8?'#96aa65':'#75975e',[-5,-4,-7,-7,-6,-10,-4,-11,-4,-14,-1,-16,2,-15,3,-12,6,-11,7,-7,4,-4,1,-3]);
     line(3,green,1.7,[-3,-5,2,-6,5,-8,4,-10]);
     line(4,'#efdea0',.85,[-5,-9,-3,-10,-2,-13,0,-14]);
     line(5,'$ink',.68,[0,-3,1,-8])
    }
   }else if(tool==='mountain'){
    const peak=rnd()*9-4,h=34+rnd()*15;
    const a=[-34,2,-24,-8,-19,-16,-15,-15,-10,-24,-7,-25,peak,-h,8,-29,13,-23,18,-24,24,-12,32,-3,38,1];
    face(1,'$land',a.concat([17,0,9,3,-5,1,-21,4]),0,'none');
    face(2,rock,[peak,-h,8,-29,13,-23,18,-24,24,-12,32,-3,38,1,20,-2,12,-7,4,-4,1,-12,-6,-9,-2,-21,-5,-19]);
    face(3,'$paper',[-10,-24,-7,-25,peak,-h,8,-29,13,-23,8,-24,6,-20,1,-26,-3,-21,-4,-25,-8,-22],.62);
    line(4,'$ink',1.22,a);
    for(let j=0;j<5;j++)line(5,'#78674e',.69,[j*2+1,-22+j*2,j*3+4,-13+j*1.6,j*4+10,-8+j*1.45]);
    line(5,'#816f55',.97,[-26,-3,-20,-7,-14,-14,-11,-14,-6,-20]);
    line(5,'#816f55',.7,[-18,0,-11,-6,-7,-13]);
    line(5,'$ink',.9,[13,-23,17,-16,22,-11]);
    line(5,'#8b7c55',.76,[-33,4,-17,3,-13,4,-5,3]);
    line(5,'#837456',.7,[5,3,14,2,17,3,27,2])
   }else if(tool==='hill'){
    const h=10+rnd()*11;
    face(1,tone,[-22,2,-13,-6,-5,-h+2,1,-h,6,-h+2,13,-6,21,0,9,-2,-4,1],0,'none',.76);
    line(2,'$ink',.96,[-23,2,-17,-3,-10,-8,-5,-h+2,1,-h,6,-h+2,13,-6,21,0]);
    for(let j=0;j<4;j++)line(3,'#667153',.84,[j*2,-h+3+j*2,j*3+3,-6+j*1.6]);
    line(3,'$paper',1.26,[-13,-7,-5,-h+4,-1,-h+3])
   }else if(tool==='field'){
    const o=rnd()>.5?-1:1;
    const a=(x,y)=>[x*.94-y*o*.4,x*o*.4+y*.94];
    face(1,rnd()>.46?(tint||'#d5b568'):'#b5b575',[...a(-12,-7),...a(10,-6),...a(11,7),...a(-11,6)],.72,'#967644',.82);
    for(let j=-8;j<9;j+=3)line(2,'#fff0bb',.86,[...a(j,-5),...a(j+1,5)]);
    line(3,'#817842',1,[...a(-11,7),...a(12,8)])
   }else{
    line(1,tint||'$edge',1.1,[-9,2,9,2]);line(1,tint||'$river',.76,[1,4,11,4]);
    line(2,green,1.02,[-5,-6,-1,0,1,-9]);line(2,green,.88,[0,-1,4,-5]);
    line(3,'#846735',1.55,[1,-9,1.5,-12])
   }
  }
  for(const row of rows.values())for(const {d,style} of [...row.values()].sort((a,b)=>a.order-b.order))ink.push({d,style});
  return ink
 }

 function paper(bounds,parchment=false){
  const [x,y,w,h]=bounds,s=Math.max(Math.min(w/930,h/680),Math.sqrt(w*h/1500000)),rnd=random(599);
  let d='';
  for(let j=12*s;j<h;j+=15*s){
   for(let i=14*s*rnd();i<w-34*s;i+=s*(32+rnd()*24)){
    d+='M'+round(x+i)+' '+round(y+j+rnd()*2*s)+'q'+round(4*s)+' '+round(-2*s)+' '+round(8*s)+' 0t'+round(8*s)+' 0t'+round(8*s)+' 0'
   }
  }
  return {id:'paper',control:false,name:'Base sheet',features:[
   {points:[[x,y],[x+w,y],[x+w,y+h],[x,y+h]],closed:true,style:{fill:parchment?'$land':'$ocean'}},
   {d,style:{width:round(.9*s),stroke:parchment?'#bea779':'$wave',opacity:parchment?.12:.42}}
  ]}
 }
 function compass(bounds){
  const [x,y,w,h]=bounds,s=Math.min(w/930,h/680);
  const items=[];
  for(const [inset,width] of [[12,1.3],[16,.58]]){
   const z=inset*s;
   items.push({points:[[x+z,y+z],[x+w-z,y+z],[x+w-z,y+h-z],[x+z,y+h-z]],closed:true,style:{stroke:'$ink',width:width*s}})
  }
  const X=x+s*90,Y=y+s*94,polar=(a,r)=>[round(X+Math.sin(a)*s*r),round(Y-Math.cos(a)*s*r)];
  for(const r of [36,33,23])items.push({x:X,y:Y,r:r*s,style:{stroke:'$ink',width:(r===33?.54:.95)*s}});
  for(let i=0;i<32;i++){
   const a=i/16*Math.PI;
   items.push({points:[polar(a,33),polar(a,i%2?36:39)],style:{stroke:'$ink',width:.75*s}})
  }
  for(const k of [1,0])for(let i=k;i<8;i+=2){
   const a=i/4*Math.PI;
   for(const sign of [-1,1])items.push({points:[[X,Y],polar(a+sign*Math.PI/4,k?8:10),polar(a,k?31:46)],closed:true,
    style:{fill:sign===1?(k?'$accent':'$ink'):'$paper',stroke:'$ink',width:.8*s}})
  }
  items.push({x:X,y:Y,r:3.3*s,style:{fill:'$accent',stroke:'$paper',width:1.2*s}},
   {points:[[X-5*s,Y-52*s],[X-5*s,Y-63*s],[X+5*s,Y-52*s],[X+5*s,Y-63*s]],style:{stroke:'$ink',width:1.5*s}});
  return {id:'frame',control:false,name:'Compass & border',features:items}
 }
 const styles={
  land:{fill:'$land',stroke:'$ink',width:1.7},lake:{fill:'$ocean',stroke:'$edge',width:1.75},
  area:{fill:'#c77c52',stroke:'#9a4f36',width:1.6,opacity:.48},
  road:{stroke:'$road',width:2.55,dash:[7,4]},river:{stroke:'$river',width:4},
  sea:{stroke:'$ink',width:1.8,dash:[1,6],opacity:.78}
 };
 const layers={
  land:['coast','Coast & islands',{casings:[{stroke:'$edge',padding:9},{stroke:'$ocean',padding:8.2},{stroke:'$wave',padding:4.7}]}],
  lake:['lakes','Lakes'],area:['overlays','Overlays'],
  wood:['woodcut','Woodland & relief'],river:['streams','Rivers',{casings:[{stroke:'$paper',padding:1.5},{stroke:'$ink',padding:.56}]}],
  road:['roads','Roads'],sea:['passages','Sea lanes']
 };
 function geometry(shape){
  if(brushes.includes(shape.tool))return paint(shape.tool,shape.nodes,shape);
  const closed=surfaces.includes(shape.tool);
  return [{points:curve(shape.nodes,shape.smooth,closed),...(closed?{closed:true}:{})}]
 }
 return {names,theme,brushes,surfaces,styles,layers,geometry,curve,simplify,paint,paper,compass,round,distance}
})();
if(typeof module!=='undefined'&&module.exports)module.exports=AtlasInk;
