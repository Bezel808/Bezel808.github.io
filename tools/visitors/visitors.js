import {chartGeometry} from './chart.js';
const dialog=document.createElement('dialog');dialog.id='visitors-panel';dialog.setAttribute('aria-labelledby','visitors-title');
dialog.innerHTML=`<div class="visitors-shell"><header class="visitors-header"><div><p class="visitors-eyebrow">LINUSLAB / FOOTFALL</p><h2 id="visitors-title">Visitors</h2></div><button class="visitors-close">Back to harbour <span aria-hidden="true">×</span></button></header><div class="visitors-overview"><div><span class="visitors-label">Visits since opening</span><strong id="visitors-total">—</strong><span id="visitors-since"></span></div><div><span class="visitors-label">In this period</span><strong id="visitors-period-total">—</strong><span id="visitors-range"></span></div><div class="visitors-periods" role="group" aria-label="Date range"><button data-days="7" aria-pressed="false">7 days</button><button data-days="30" aria-pressed="true">30 days</button><button data-days="90" aria-pressed="false">90 days</button></div></div><section class="visitors-plot" aria-label="Daily visitor trend"><p class="visitors-message" role="status">Loading visitor counts…</p><svg viewBox="0 0 900 290" role="img" aria-label="Daily visits" hidden></svg><output class="visitors-tooltip" hidden></output></section><div class="visitors-below"><p>Daily visits · a returning visitor may count again after 8 hours.</p><button class="visitors-refresh">Refresh</button></div><footer class="visitors-footer"><span id="visitors-updated">Statistics begin when tracking is enabled.</span><a href="https://www.goatcounter.com/help/sessions" target="_blank" rel="noopener noreferrer">How visits are counted ↗</a></footer><details class="visitors-table"><summary>Daily figures</summary><table><thead><tr><th scope="col">Date</th><th scope="col">Visits</th></tr></thead><tbody></tbody></table></details></div>`;
document.body.append(dialog);
const $=s=>dialog.querySelector(s),svg=$('svg'),message=$('.visitors-message'),tooltip=$('.visitors-tooltip');
let snapshot,period=30,request=0;
const number=n=>Number(n).toLocaleString('en-US');
function draw(){
 tooltip.hidden=true;svg.replaceChildren();$('.visitors-table tbody').replaceChildren();
 if(snapshot?.status!=='ready'){svg.setAttribute('hidden','');message.hidden=false;message.textContent=snapshot?.status==='pending'?'Visitor tracking is being connected.':'Visitor counts are not available yet. Please check back soon.';return;}
 message.hidden=true;svg.removeAttribute('hidden');$('#visitors-total').textContent=number(snapshot.totalVisits);$('#visitors-since').textContent='Since '+snapshot.startedAt;
 const end=snapshot.days.at(-1)?.date||snapshot.startedAt,start=new Date(Date.parse(end)-(period-1)*86400000).toISOString().slice(0,10);
 const days=snapshot.days.filter(d=>d.date>=start);const total=days.reduce((n,d)=>n+d.visits,0);
 $('#visitors-period-total').textContent=number(total);$('#visitors-range').textContent=days.length?days[0].date+' — '+end:'No visits recorded yet';
 const old=Date.now()-Date.parse(snapshot.generatedAt)>3*3600000;
 $('#visitors-updated').textContent=(old?'Last available update: ':'Updated ')+new Date(snapshot.generatedAt).toLocaleString(undefined,{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'})+' · refreshed hourly';
 if(!days.length){svg.setAttribute('hidden','');message.hidden=false;message.textContent='No visits recorded yet.';return;}
 const width=Math.min(900,Math.max(320,Math.round($('.visitors-plot').clientWidth))),height=width<600?230:290;svg.setAttribute('viewBox',`0 0 ${width} ${height}`);const g=chartGeometry(days,width,height);const node=(name,attrs,text)=>{const n=document.createElementNS('http://www.w3.org/2000/svg',name);for(const [k,v]of Object.entries(attrs))n.setAttribute(k,v);if(text!==undefined)n.textContent=text;svg.append(n);return n;};
 node('title',{},'Daily visits, '+days[0].date+' to '+end);
 for(let i=0;i<=4;i++){const value=g.ceiling*i/4,y=g.base-(g.base-g.top)*i/4;node('line',{x1:g.left,x2:g.width-g.right,y1:y,y2:y,class:'visitors-grid'});node('text',{x:34,y:y+4,'text-anchor':'end',class:'visitors-axis'},number(value));}
 node('path',{d:g.area,class:'visitors-area'});node('path',{d:g.line,class:'visitors-line'});
 const labelIndices=[...new Set([0,Math.floor((days.length-1)/2),days.length-1])];
 for(const i of labelIndices)node('text',{x:g.points[i].x,y:g.height-10,'text-anchor':i===0?'start':i===days.length-1?'end':'middle',class:'visitors-axis'},days[i].date.slice(5).replace('-',' / '));
 for(const p of g.points){
  const dot=node('circle',{cx:p.x,cy:p.y,r:3,class:'visitors-dot'});
  const target=node('circle',{cx:p.x,cy:p.y,r:12,tabindex:0,role:'img','aria-label':p.date+': '+p.visits+' visits',class:'visitors-target'});
  function show(){tooltip.hidden=false;tooltip.textContent=p.date+' · '+number(p.visits)+(p.visits===1?' visit':' visits');tooltip.style.left=Math.min(84,Math.max(12,p.x/g.width*100))+'%';tooltip.style.top=Math.max(0,p.y/g.height*100-14)+'%';dot.classList.add('active');}
  function hide(){tooltip.hidden=true;dot.classList.remove('active');}
  target.addEventListener('pointerenter',show);target.addEventListener('focus',show);target.addEventListener('pointerleave',hide);target.addEventListener('blur',hide);target.addEventListener('click',show);
  const row=document.createElement('tr');for(const value of [p.date,number(p.visits)]){const cell=document.createElement('td');cell.textContent=value;row.append(cell);}$('.visitors-table tbody').prepend(row);
 }
}
async function load(){const ticket=++request;$('.visitors-refresh').disabled=true;try{
 const r=await fetch('/content/visitors.json',{cache:'no-cache'});if(!r.ok)throw Error();const data=await r.json();
 if(data.version!==1||!Array.isArray(data.days)||(data.status==='ready'&&(!Number.isSafeInteger(data.totalVisits)||data.totalVisits<0||!data.generatedAt||Number.isNaN(Date.parse(data.generatedAt))||data.days.some(d=>!/^\d{4}-\d{2}-\d{2}$/.test(d.date)||!Number.isSafeInteger(d.visits)||d.visits<0))))throw Error();
 if(ticket!==request)return;snapshot=data;draw();
 }catch{if(ticket!==request)return;if(snapshot?.status==='ready')$('#visitors-updated').textContent='Unable to refresh · showing the last loaded figures.';else{svg.setAttribute('hidden','');message.hidden=false;message.textContent='Unable to load visitor counts. Try Refresh.';}}
 finally{if(ticket===request)$('.visitors-refresh').disabled=false;}}
function close(){if(history.state?.visitors)history.back();else{history.replaceState(null,'',location.pathname+location.search);dispatchEvent(new PopStateEvent('popstate'));}}
$('.visitors-close').onclick=close;dialog.addEventListener('cancel',e=>{e.preventDefault();close();});$('.visitors-refresh').onclick=load;
for(const button of dialog.querySelectorAll('[data-days]'))button.onclick=()=>{period=Number(button.dataset.days);for(const b of dialog.querySelectorAll('[data-days]'))b.setAttribute('aria-pressed',String(b===button));if(snapshot)draw();};
export function syncRoute(){const open=location.hash==='#visitors';document.body.classList.toggle('visitors-open',open);document.querySelector('#visitors-open')?.setAttribute('aria-expanded',String(open));if(open&&!dialog.open){dialog.showModal();$('.visitors-close').focus();void load();}else if(!open&&dialog.open){dialog.close();document.querySelector('#visitors-open')?.focus({preventScroll:true});}}
addEventListener('popstate',syncRoute);addEventListener('hashchange',syncRoute);syncRoute();

let resizeTimer;addEventListener('resize',()=>{clearTimeout(resizeTimer);resizeTimer=setTimeout(()=>{if(dialog.open&&snapshot)draw();},120);});
