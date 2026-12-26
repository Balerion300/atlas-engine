'use strict';
// A single local document for the editor and the command-line report.
// Embed numbers and strings as JSON only. Draw the available survey rings
// and river traces independently of the source artwork and tile sets.
const AtlasAccuracyView=(()=>{
 const start=`<!doctype html>
<html lang="en"><head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<title>Placement accuracy</title>
<style>
:root{color-scheme:light;--ink:#172f33;--paper:#fbf8ee;--sea:#174a4d;--faint:#526765;--line:#d6d3c3;--terra:#95451e;--gold:#e4c589}
*{box-sizing:border-box}
body{margin:0;color:var(--ink);background:var(--paper);font:15px/1.48 system-ui,sans-serif;font-variant-numeric:tabular-nums}
main,header>div{max-width:1220px;margin:auto;padding:0 clamp(12px,3vw,42px)}
h1,h2,p{margin:0}
header{background:#153d40;color:var(--paper);border-bottom:3px solid #ba9156}
header>div,.row{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}
header>div{padding-block:20px}
h1,h2,.metric b{font:normal clamp(26px,3vw,35px)/1.12 Georgia,serif}
h2{font-size:23px;overflow-wrap:anywhere}
.kicker{font-size:11px;font-weight:700;letter-spacing:.13em;text-transform:uppercase;color:var(--gold);margin-bottom:5px}
button,input,select{font:inherit;color:inherit;min-width:0;max-width:100%;border:1px solid #999f93;border-radius:6px;padding:8px 11px;background:#fffef9}
button,select,summary,input[type=checkbox]{cursor:pointer}
button:hover,select:hover{background:#e5efeb}
:focus-visible{outline:3px solid #ce8223;outline-offset:2px}
#download{color:var(--ink);background:#f6dfa9;border-color:transparent;font-weight:600}
.controls{margin:18px 0 10px}
.controls label{display:flex;align-items:center;gap:7px;min-width:0;max-width:100%;font-weight:600}
input[type=checkbox]{accent-color:var(--sea);width:18px;height:18px;flex:none;margin:0}
#lead,#compare,small,.minor,details p,#results{font-size:13px;color:var(--faint)}
.metrics{display:grid;grid-template-columns:repeat(4,1fr);margin:15px 0 10px;padding-block:12px;border-block:1px solid var(--line);gap:10px}
.metric{display:grid;gap:4px;padding-left:14px;border-left:1px solid var(--line)}
.metric:first-child{padding-left:0;border-left:none}
.metric b{font-size:clamp(23px,3vw,32px);color:var(--sea)}
.metric em{font:normal 15px system-ui;color:var(--faint)}
.body{display:grid;grid-template-columns:minmax(0,1.1fr) minmax(0,1fr);align-items:start;gap:20px;margin-top:19px}
#search{flex:1}
#results{margin:6px 0}
.list{overflow:auto;max-height:490px;border-block:1px solid var(--line)}
table{font:14px/1.3 system-ui;width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums;text-align:right}
th,td{padding:10px 9px;border-bottom:1px solid #dfded3}
th{font-size:12px;position:sticky;top:0;background:#e6e9df;z-index:1}
th:first-child,td:first-child{text-align:left}
tbody tr{cursor:pointer}
tbody tr:hover{background:#efeee1}
tbody .chosen,.chosen:hover{background:#d9eae5;box-shadow:inset 4px 0 var(--sea)}
td button{font-weight:600;border:0;text-align:left;background:none;padding:3px;overflow-wrap:anywhere}
td span{display:block;color:var(--terra);font-size:11px;padding-left:3px}
td i{display:block;height:3px;background:#b47141;margin:4px 0 0 auto;min-width:1px}
.miss{min-width:74px}
aside{min-width:0;border:1px solid var(--line);border-radius:8px;background:#fffef9;padding:16px}
aside .value{color:var(--terra);white-space:nowrap;font-weight:700}
canvas{display:block;width:100%;height:230px;border-radius:6px;margin:12px 0 6px;background:#d4e4e6}
.legend{display:flex;gap:16px;flex-wrap:wrap;font-size:12px;color:var(--faint)}
.legend span::before{display:inline-block;margin-right:6px;vertical-align:0;content:"";width:9px;height:9px;background:var(--sea);border-radius:50%}
.legend span+span::before{transform:rotate(45deg);background:#bf5624;border-radius:0}
dl{display:grid;grid-template-columns:auto 1fr;gap:4px 10px;font-size:13px}
dt{color:var(--faint)}
dd{text-align:right;margin:0;overflow-wrap:anywhere}
.note{border-left:3px solid #c48847;background:#fff2d6;color:#633b17;font-size:13px;padding:6px 10px;margin-top:6px}
#back{display:none}
details{margin:20px 0 32px;padding:12px 0;border-top:1px solid var(--line)}
summary{font-weight:600;color:var(--sea)}
details p{max-width:92ch;margin:10px 0}
#bench{font-size:13px;margin-top:12px}
[hidden]{display:none!important}
@media(max-width:850px){.global{display:none}.body{gap:12px}aside{padding:12px}}
@media(max-width:720px){
 .body{display:flex;flex-direction:column}.body>section,aside{width:100%}aside{order:-1;scroll-margin-top:8px}
 .list{max-height:450px}canvas{height:185px}header>div{padding-block:14px}#back{display:block;font-size:13px}
 .metrics{grid-template-columns:1fr 1fr}.metric:nth-child(3){border:0;padding:0}
 #search{flex-basis:150px}.controls label:first-child,select{width:100%}.controls select{font-size:14px}
 .legend{gap:8px}#bench{margin-top:5px}.row{gap:8px}
 th,td{padding:9px 5px}input,select{font-size:16px}.metric b{font-size:24px}
}
</style></head>
<body>
<header><div><div><p id="project" class="kicker"></p><h1>Placement accuracy</h1></div>
<button id="download" type="button">Export CSV</button></div></header>
<main>
<div class="row controls">
<label><select aria-label="Prediction direction" id="direction"></select></label>
<label><input id="gap" type="checkbox"><span id="gapLabel"></span></label>
</div>
<p id="lead"></p>
<div class="metrics" id="metrics" aria-live="polite"></div>
<p id="compare"></p>
<div class="body">
<section id="records" aria-label="Landmark results">
<div class="row">
<input type="search" aria-label="Find a place" placeholder="Find a place" id="search">
<select id="order" aria-label="Sort results">
<option value="worst">Largest miss first</option><option value="best">Smallest miss first</option>
<option value="name">Name A–Z</option><option value="check">Warnings first</option></select>
</div>
<div id="results" role="status"></div>
<div class="list" tabindex="0" aria-label="Results table">
<table><thead><tr><th>Withheld place</th><th class="miss">Miss</th><th class="global">Global fit</th><th>Nearest</th></tr></thead><tbody id="rows"></tbody></table>
</div>
<p class="minor">“Nearest” is the distance to the closest remaining shared landmark on the source chart.</p>
</section>
<aside aria-label="Selected prediction" id="detail">
<div class="row"><h2 id="name" tabindex="-1"></h2><span id="miss" class="value"></span></div>
<canvas id="chart" role="img"></canvas>
<div class="row"><div class="legend"><span>Existing pin</span><span>Estimate</span></div><button id="back">Results ↓</button></div>
<dl id="facts"></dl>
<div id="notes"></div>
</aside>
</div>
<p id="bench"></p>
<details><summary>How to read this test</summary>
<p>Each row hides one destination pin. The editor uses the other shared places on this date to estimate its position. The optional gap test removes every other landmark closer than the chosen distance on the source chart, including places sharing the same pin. Neighbours are more influential in the local fit. The global fit weights all distinct positions equally.</p>
<p>The miss is the straight-line distance from the estimate to the existing destination pin. The comparison uses the destination chart’s scale where available. Positions are given as x, y in chart units. The median is the midpoint of the sorted misses. The 90th percentile uses linear interpolation. Summary figures include successful estimates only. The table keeps any places without a usable estimate.</p>
<p>These figures describe agreement between two drawings. Shared sources and close pairs can make the ordinary test look especially good. A small miss cannot validate the source geography. A large miss can reflect differences between the surveys or an unusual landmark. None of the estimates changes either chart.</p>
<p>The inset shows available land masks, lakes and traced channels, with north at the top for north-up charts. Unregistered coastlines, curved artwork and small islands can be missing. Shore and river warnings are prompts for review. They do not affect the fit. Export CSV includes every tested point in the selected direction and gap setting.</p>
</details>
</main>`;
 function render(){
  const $=id=>document.getElementById(id);
  const el=(tag,text,cls='')=>{
   const n=document.createElement(tag);n.className=cls;if(text!=null)n.textContent=text;return n
  };
  const data=JSON.parse($('survey').textContent),maps=data.charts;
  const number=v=>v==null?'—':v>0&&v<.05?'<0.1':v.toFixed(1);
  const coords=p=>p?p.map(x=>+x.toFixed(3)).join(', '):'—';
  let run,src,dest,selected;
  const dist=(x,unit=dest.unit)=>x==null?'—':number(x)+' '+unit;
  const desc={water:'Offshore',lake:'Lake',crossing:'River crossing',near:'Near a river',bank:'Check bank',river:'On a channel',coincident:'Shared position',edge:'Outside survey'};
  document.title=data.title+' · Placement accuracy';
  maps.forEach((m,i)=>$('direction').add(new Option(m.name+' → '+maps[1-i].name,i)));
  function context(){
   const i=+$('direction').value,strict=$('gap').checked;
   src=maps[i];dest=maps[1-i];
   const wide=data.runs.find(r=>r.side===i&&r.gap>0);
   run=strict?wide:data.runs.find(r=>r.side===i&&!r.gap);
   const s=run.summary;
   $('project').textContent=data.title+' · '+src.date+(src.date===dest.date?'':' / '+dest.date);
   $('gapLabel').textContent='Hide neighbours within '+wide.gap+' '+src.unit;
   $('lead').textContent='Each place was hidden in turn. '+s.n+' of '+s.total+' positions could be estimated.'+
    (strict?' Nearby points were also excluded.':' Other shared pins stayed available.');
   const metric=(label,value,unit='')=>{
    const v=el('b',value);v.append(el('em',' '+unit));
    const box=el('div',null,'metric');box.append(el('small',label),v);return box
   };
   const hits=s.within.find(([d])=>d===10)[1],u=s.n?dest.unit:'';
   $('metrics').replaceChildren(metric('Median miss',number(s.median),u),
    metric('Within 10 '+dest.unit,s.n?hits+' / '+s.n:'—',s.n?Math.round(hits*100/s.n)+'%':''),
    metric('90th percentile',number(s.p90),u),metric('Largest miss',number(s.max),u));
   $('compare').textContent=s.n?'The same test with one global fit had a median miss of '+dist(s.global)+
    '. The local fit averaged '+dist(s.mean)+' across all estimates.':'More shared landmarks are needed in this area.';
   $('bench').textContent=s.n?'Within each distance   ·   '+s.within.map(([d,n])=>d+' '+dest.unit+'   '+n+'/'+s.n).join('     ·     '):'';
   $('download').disabled=!s.total;
   list(false)
  }
  function chart(){
   const r=selected,c=$('chart');if(!r||c.hidden)return;
   const w=c.clientWidth,h=c.clientHeight;if(!w||!h)return;
   const scale=Math.min(devicePixelRatio||1,3);
   c.width=Math.round(w*scale);c.height=Math.round(h*scale);
   const g=c.getContext('2d');g.scale(scale,scale);
   const [x,y]=r.to,[u,v]=r.point||r.to;
   const unit=dest.scale||1;
   const floor=Math.min(25/unit,Math.min(...dest.bounds.slice(2))*.2);
   const z=Math.min(w/Math.max(floor*1.6,Math.abs(x-u)*1.8),h/Math.max(floor,Math.abs(y-v)*1.8));
   const screen=([a,b])=>[w/2+(a-(x+u)/2)*z,h/2+(b-(y+v)/2)*z];
   const stroke=(color,width)=>{g.strokeStyle=color;g.lineWidth=width;g.stroke()};
   const fill=color=>{g.fillStyle=color;g.fill('evenodd')};
   function trace(points,close=false){
    for(let i=0;i<points.length;i++){
     const [a,b]=screen(points[i]);if(i)g.lineTo(a,b);else g.moveTo(a,b)
    }
    if(close)g.closePath()
   }
   const sea='#bcd9e0',shore='#588485';
   g.fillStyle=dest.land.length?sea:'#efe9d8';g.fillRect(0,0,w,h);
   for(const ring of dest.land){
    g.beginPath();trace(ring,true);fill('#f0e5c7');stroke(shore,1.3)
   }
   for(const rings of dest.lakes){
    g.beginPath();for(const ring of rings)trace(ring,true);
    fill(sea);stroke(shore,1)
   }
   g.beginPath();for(const line of dest.lines)trace(line);stroke('#4d91a7',1.8);
   const a=screen(r.to),b=screen([u,v]);
   const dot=([cx,cy],radius,color)=>{
    g.beginPath();g.arc(cx,cy,radius,0,Math.PI*2);fill(color);stroke('#fffef3',2)
   };
   g.beginPath();g.moveTo(...a);g.lineTo(...b);stroke('#fffdf3',5);g.setLineDash([6,3]);stroke('#652f19',2);g.setLineDash([]);
   const close=Math.hypot(a[0]-b[0],a[1]-b[1])<11;
   dot(a,close&&r.point?10:7,'#113f41');
   if(r.point){
    g.save();g.translate(...b);g.rotate(Math.PI/4);g.beginPath();g.rect(-5,-5,10,10);
    fill('#bf5624');stroke('#fffef3',1.5);g.restore()
   }
   const limit=Math.min(w*.24,84)*unit/z,base=10**Math.floor(Math.log10(limit));
   const step=base*[5,2,1].find(n=>n*base<=limit),len=step*z/unit;
   g.font='600 11px system-ui';g.fillStyle='#fffcf0e8';g.fillRect(7,h-36,Math.max(76,len+16),30);
   g.fillStyle='#1b3d3f';g.fillText(+step.toPrecision(3)+' '+dest.unit,14,h-21);
   g.beginPath();g.moveTo(14,h-16);g.lineTo(14,h-12);g.lineTo(14+len,h-12);g.lineTo(14+len,h-16);stroke('#1b3d3f',1.5);
   c.setAttribute('aria-label',dest.name+' · '+r.name+'. Existing pin '+coords(r.to)+'. Estimate '+coords(r.point)+'.')
  }
  function detail(row,user=false){
   selected=row;
   $('detail').hidden=!row;
   if(!row)return;
   $('name').textContent=row.name;
   $('miss').textContent=row.point?dist(row.miss)+' away':'No estimate';
   $('chart').hidden=!row.point;
   const facts=$('facts');facts.replaceChildren();
   const field=(k,v)=>facts.append(el('dt',k),el('dd',v));
   field('Source',coords(row.from));
   field('Existing pin',coords(row.to));
   field('Estimate',coords(row.point));
   if(row.point){
    field('Distinct anchors',row.count);
    const n=row.nearest[0];
    field('Closest match',n.name+' · '+dist(n.distance,src.unit));
    field('Global fit miss',dist(row.baseline))
   }
   $('notes').replaceChildren(...(row.reason?[row.reason]:row.notes.map(n=>n.text)).map(t=>el('p',t,'note')));
   for(const tr of $('rows').children){
    const same=tr.dataset.id===row.id;tr.classList.toggle('chosen',same);
    tr.querySelector('button').setAttribute('aria-pressed',String(same))
   }
   chart();
   if(user&&matchMedia('(max-width:720px)').matches){$('name').focus({preventScroll:true});$('detail').scrollIntoView({block:'start'})}
  }
  function list(keep=true){
   const sort=$('order').value,str=$('search').value.toLowerCase().trim();
   const rows=run.rows.filter(r=>(r.name+' '+r.id).toLowerCase().includes(str));
   rows.sort((a,b)=>{
    const byName=a.name.localeCompare(b.name);
    if(sort==='name')return byName;
    if(sort==='check'){
     const diff=Number(!!(b.notes.length||b.reason))-Number(!!(a.notes.length||a.reason));
     if(diff)return diff
    }
    if(a.miss==null||b.miss==null)return Number(a.miss==null)-Number(b.miss==null)||byName;
    return (a.miss-b.miss)*(sort==='best'?1:-1)||byName
   });
   $('results').textContent=rows.length+' of '+run.rows.length+' places · select a row to compare pins';
   const table=$('rows');table.replaceChildren();
   const val=x=>el('td',number(x)),units=[...document.querySelectorAll('th')];
   units[1].textContent='Miss ('+dest.unit+')';units[2].textContent='Global ('+dest.unit+')';units[3].textContent='Nearest ('+src.unit+')';
   for(const r of rows){
    const tr=el('tr');tr.dataset.id=r.id;
    const name=el('td'),button=el('button',r.name);
    name.append(button);
    if(r.reason||r.notes.length)name.append(el('span',r.reason?'No estimate':r.notes.map(n=>desc[n.code]||n.code).join(' · ')));
    const miss=val(r.miss);
    if(r.miss){const bar=el('i');bar.style.width=100*r.miss/run.summary.max+'%';miss.append(bar)}
    const base=val(r.baseline);base.className='global';
    tr.append(name,miss,base,val(r.nearest?.[0]?.distance));tr.onclick=()=>detail(r,true);table.append(tr)
   }
   detail(keep&&rows.find(r=>r.id===selected?.id)||rows[0]);
   table.parentElement.scrollTop=0
  }
  function csv(){
   const header=['id','name','date','source','destination','gap','source_unit','target_unit','from_x','from_y','existing_x','existing_y',
    'estimate_x','estimate_y','miss','global_miss','training_ids','distinct_controls','nearest_id','nearest_distance','notes'];
   const table=run.rows.map(r=>[r.id,r.name,data.era,src.name,dest.name,run.gap,src.unit,dest.unit,...r.from,...r.to,...(r.point||['','']),
    r.miss,r.baseline,r.training,r.count,r.nearest?.[0]?.id,r.nearest?.[0]?.distance,r.reason||r.notes.map(n=>n.text).join(' ')]);
   const cell=v=>{
    let s=String(v??'');
    if(typeof v==='string'&&/^[\s]*[=@+\-]/.test(s))s="'"+s;
    return '"'+s.replaceAll('"','""')+'"'
   };
   const text=[header,...table].map(row=>row.map(cell).join(',')).join('\r\n')+'\r\n';
   const url=URL.createObjectURL(new Blob(['\ufeff',text],{type:'text/csv;charset=utf-8'}));
   const a=el('a');a.href=url;a.download='placement-'+(run.side?'reverse':'forward')+'-'+run.gap+'.csv';a.click();
   setTimeout(()=>URL.revokeObjectURL(url),10000)
  }
  $('search').oninput=()=>list(false);$('order').onchange=()=>list(false);
  $('gap').onchange=context;$('direction').onchange=context;
  $('download').onclick=csv;
  $('back').onclick=()=>{
   document.querySelector('.chosen button')?.focus({preventScroll:true});$('records').scrollIntoView({block:'start'})
  };
  new ResizeObserver(chart).observe($('chart'));
  context()
 }
 function html(data){
  const payload=JSON.stringify(data).replaceAll('<','\\u003c');
  return start+'\n<script id="survey" type="application/json">'+payload+'<\/script>\n<script>('+render.toString()+')();<\/script></body></html>\n'
 }
 return {html}
})();
if(typeof module!=='undefined'&&module.exports)module.exports=AtlasAccuracyView;
