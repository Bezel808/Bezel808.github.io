import {chartGeometry} from './chart.js';

const dialog=document.createElement('dialog');
dialog.id='visitors-panel';
dialog.setAttribute('aria-labelledby','visitors-title');
dialog.innerHTML=`<div class="visitors-shell">
 <header class="visitors-header"><h2 id="visitors-title">Visitors</h2><button class="visitors-close">Back to harbour <span aria-hidden="true">×</span></button></header>
 <section class="visitors-overview" aria-label="Total visits"><div class="visitors-count"><strong id="visitors-total">—</strong><span class="visitors-label">visits</span></div><span class="visitors-period-caption">Last 30 days</span></section>
 <section class="visitors-plot" aria-label="Daily visit trend"><p class="visitors-message" role="status">Loading…</p><svg viewBox="0 0 900 290" role="group" tabindex="0" aria-label="Daily visits. Use left and right arrow keys to explore." hidden></svg><output class="visitors-tooltip" aria-live="polite" hidden></output></section>
 <footer class="visitors-footer"><span id="visitors-updated"></span></footer>
 <table class="visitors-data visitors-sr-only"><caption>Daily visits</caption><thead><tr><th scope="col">Date</th><th scope="col">Visits</th></tr></thead><tbody></tbody></table>
</div>`;
document.body.append(dialog);
const $=selector=>dialog.querySelector(selector);
const svg=$('svg'),message=$('.visitors-message'),tooltip=$('.visitors-tooltip');
let snapshot,request=0,geometry,activeIndex=-1;
const number=n=>Number(n).toLocaleString('en-US');
const localDay=(value,timeZone='UTC')=>new Intl.DateTimeFormat('en-CA',{timeZone,year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(value));

function dismissPoint(){
 tooltip.hidden=true;
 svg.querySelector('.visitors-dot.active')?.classList.remove('active');
}
function showPoint(index){
 if(!geometry?.points.length)return;
 activeIndex=Math.max(0,Math.min(geometry.points.length-1,index));
 const p=geometry.points[activeIndex];dismissPoint();
 svg.querySelectorAll('.visitors-dot')[activeIndex]?.classList.add('active');
 tooltip.textContent=p.date+' · '+number(p.visits)+(p.visits===1?' visit':' visits');
 tooltip.style.left=Math.min(80,Math.max(20,p.x/geometry.width*100))+'%';
 const box=svg.getBoundingClientRect(),plot=$('.visitors-plot').getBoundingClientRect();
 tooltip.style.top=Math.max(20,box.top-plot.top+p.y/geometry.height*box.height-12)+'px';
 tooltip.hidden=false;
}
function draw(){
 dismissPoint();geometry=null;activeIndex=-1;
 svg.replaceChildren();$('.visitors-data tbody').replaceChildren();
 svg.setAttribute('hidden','');message.hidden=false;
 if(snapshot?.status!=='ready'){
  $('#visitors-total').textContent='—';$('#visitors-updated').textContent='';
  message.textContent=snapshot?.status==='pending'?'Statistics begin soon.':'Statistics are temporarily unavailable.';
  return;
 }
 $('#visitors-total').textContent=number(snapshot.totalVisits);
 const end=localDay(snapshot.generatedAt,snapshot.timeZone||'UTC');
 const start=new Date(Date.parse(end)-29*86400000).toISOString().slice(0,10);
 const days=snapshot.days.filter(d=>d.date>=start&&d.date<=end);
 const old=Date.now()-Date.parse(snapshot.generatedAt)>3*3600000;
 $('#visitors-updated').textContent=(old?'Last update · ':'Updated · ')+new Date(snapshot.generatedAt).toLocaleString(undefined,{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'});
 if(!days.length){message.textContent='No visits yet.';return;}
 message.hidden=true;svg.removeAttribute('hidden');
 const width=Math.min(900,Math.max(320,Math.round($('.visitors-plot').clientWidth))),height=width<600?230:290;
 svg.setAttribute('viewBox',`0 0 ${width} ${height}`);
 const g=geometry=chartGeometry(days,width,height);
 const node=(name,attrs,text)=>{
  const n=document.createElementNS('http://www.w3.org/2000/svg',name);
  for(const [key,value]of Object.entries(attrs))n.setAttribute(key,value);
  if(text!==undefined)n.textContent=text;svg.append(n);return n;
 };
 node('title',{},'Daily visits, '+days[0].date+' to '+days.at(-1).date);
 for(let i=0;i<=2;i++){
  const value=g.ceiling*i/2,y=g.base-(g.base-g.top)*i/2;
  node('line',{x1:g.left,x2:g.width-g.right,y1:y,y2:y,class:'visitors-grid'});
  node('text',{x:30,y:y+4,'text-anchor':'end',class:'visitors-axis'},number(value));
 }
 node('path',{d:g.area,class:'visitors-area'});
 node('path',{d:g.line,class:'visitors-line'});
 const indices=days.length===1?[0]:[0,days.length-1];
 for(const i of indices)node('text',{x:g.points[i].x,y:g.height-9,'text-anchor':days.length===1?'middle':i===0?'start':'end',class:'visitors-axis'},days[i].date.slice(5).replace('-',' / '));
 for(const [i,p]of g.points.entries()){
  node('circle',{cx:p.x,cy:p.y,r:2.7,class:'visitors-dot'+(i===g.points.length-1?' last':'')});
  const row=document.createElement('tr');
  for(const value of [p.date,number(p.visits)]){const cell=document.createElement('td');cell.textContent=value;row.append(cell);}
  $('.visitors-data tbody').prepend(row);
 }
}
function inspectPointer(event){
 if(!geometry)return;
 const box=svg.getBoundingClientRect(),x=(event.clientX-box.left)/box.width*geometry.width;
 let closest=0;
 for(let i=1;i<geometry.points.length;i++)if(Math.abs(geometry.points[i].x-x)<Math.abs(geometry.points[closest].x-x))closest=i;
 showPoint(closest);
}
svg.addEventListener('pointermove',inspectPointer);
svg.addEventListener('pointerdown',event=>{inspectPointer(event);if(event.pointerType!=='mouse')svg.setPointerCapture(event.pointerId);});
svg.addEventListener('pointerleave',()=>{if(document.activeElement!==svg)dismissPoint();});
svg.addEventListener('focus',()=>showPoint(activeIndex<0?(geometry?.points.length||1)-1:activeIndex));
svg.addEventListener('blur',dismissPoint);
svg.addEventListener('keydown',event=>{
 if(!geometry)return;
 const actions={ArrowLeft:activeIndex-1,ArrowRight:activeIndex+1,Home:0,End:geometry.points.length-1};
 if(event.key in actions){event.preventDefault();showPoint(actions[event.key]);}
});
async function load(){
 const ticket=++request;
 try{
  const response=await fetch('/content/visitors.json',{cache:'no-cache'});
  if(!response.ok)throw Error();
  const data=await response.json();
  if(data.version!==1||!Array.isArray(data.days)||(data.status==='ready'&&(!Number.isSafeInteger(data.totalVisits)||data.totalVisits<0||!data.generatedAt||Number.isNaN(Date.parse(data.generatedAt))||data.days.some(d=>!/^\d{4}-\d{2}-\d{2}$/.test(d.date)||!Number.isSafeInteger(d.visits)||d.visits<0))))throw Error();
  if(ticket!==request)return;snapshot=data;draw();
 }catch{
  if(ticket!==request)return;
  if(snapshot?.status==='ready')$('#visitors-updated').textContent='Offline · showing the last update';
  else{svg.setAttribute('hidden','');message.hidden=false;message.textContent='Statistics are temporarily unavailable.';}
 }
}
function close(){
 if(history.state?.visitors)history.back();
 else{history.replaceState(null,'',location.pathname+location.search);dispatchEvent(new PopStateEvent('popstate'));}
}
$('.visitors-close').onclick=close;
dialog.addEventListener('cancel',event=>{event.preventDefault();close();});
export function syncRoute(){
 const open=location.hash==='#visitors';
 document.body.classList.toggle('visitors-open',open);
 document.querySelector('#visitors-open')?.setAttribute('aria-expanded',String(open));
 if(open&&!dialog.open){dialog.showModal();$('.visitors-close').focus();void load();}
 else if(!open&&dialog.open){dialog.close();document.querySelector('#visitors-open')?.focus({preventScroll:true});}
}
addEventListener('popstate',syncRoute);addEventListener('hashchange',syncRoute);syncRoute();
let resizeTimer;
addEventListener('resize',()=>{clearTimeout(resizeTimer);resizeTimer=setTimeout(()=>{if(dialog.open&&snapshot)draw();},120);});
