import {animatePapers} from './paper-motion.js?v=20261201-paper-v2';
import {createHouseEntrance} from './house-entrance.js?v=20261201-label-gap';

const panel=document.querySelector('#unfinished-panel');
const opener=document.querySelector('#unfinished-door');
const ocean=document.querySelector('#ocean-view');
const board=panel.querySelector('.uf-board');
const message=panel.querySelector('.uf-message');
const inspector=document.querySelector('#unfinished-inspector');
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const assets='/assets/unfinished/';
export const objects=[
 {id:'object-envelope',title:'About Me',art:'envelope'},
 {id:'object-sketch',title:'Abandoned',art:'sketch'},
 {id:'object-photograph',title:'Traces',art:'photograph'},
 {id:'object-question',title:'Unknowns',art:'question'},
 {id:'object-letter',title:'Elsewhere',art:'letter'},
];
let items=[],loaded=false,loadPromise,sequence=0,activeId='',focusSource=null,tiltFrame=0;
let stopBoardMotion=()=>{},stopInspectMotion=()=>{},openedAt=0,motionTicket=0;
async function enterBoard(){
 const ticket=++motionTicket;stopBoardMotion();
 await Promise.all([...board.querySelectorAll('img')].map(img=>img.decode?.().catch(()=>{})));
 if(ticket!==motionTicket||!isOpen()||inspector.open||document.hidden)return;
 stopBoardMotion=animatePapers([...board.querySelectorAll('.uf-piece')],{reduced:reduced.matches,delay:Math.max(0,180-(performance.now()-openedAt))});
}
// Keep previously shared paper links working after the room was renamed.
if(/^#unfinished(?:\/|$)/.test(location.hash))history.replaceState(history.state,'',location.pathname+location.search+location.hash.replace(/^#unfinished/,'#storeroom'));
const isOpen=()=>/^#storeroom(?:\/|$)/.test(location.hash);
const node=(tag,cls,text)=>{const el=document.createElement(tag);if(cls)el.className=cls;if(text!==undefined)el.textContent=text;return el;};
function navigate(hash,kind,replace=false){
 if(location.hash===hash)return;
 history[replace?'replaceState':'pushState']({unfinished:kind},'',location.pathname+location.search+hash);
 dispatchEvent(new PopStateEvent('popstate'));
}
export function openUnfinished(){if(!isOpen())navigate('#storeroom','room');}
function closeRoom(){
 if(history.state?.unfinished==='room')history.back();else navigate('',null,true);
}
function putBack(){
 if(history.state?.unfinished==='item')history.back();else navigate('#storeroom','room',true);
}
function resetTilt(){
 cancelAnimationFrame(tiltFrame);tiltFrame=0;
 const tilt=inspector.querySelector('.uf-tilt');if(tilt){tilt.style.setProperty('--rx','0deg');tilt.style.setProperty('--ry','0deg');}
}
function closeInspection(){
 stopInspectMotion();resetTilt();if(inspector.open)inspector.close();activeId='';panel.classList.remove('is-inspecting');
 focusSource?.focus({preventScroll:true});focusSource=null;
}
function artImage(item,cls=''){const image=node('img',cls);image.src=assets+item.art+'.webp?v='+(['envelope','photograph'].includes(item.art)?'20261201-blank':'20261201-hq');image.alt='';image.draggable=false;image.decoding='async';return image;}
function renderBoard(){
 board.replaceChildren();
 items.forEach((item,i)=>{
  const slot=node('div','uf-slot');slot.dataset.art=item.art;
  const piece=node('div','uf-piece');piece.style.setProperty('--turn',`${[-3,2,-4,-2,4][i]}deg`);
  const button=node('button','uf-object');button.type='button';button.dataset.fragment=item.id;button.setAttribute('aria-label','Inspect '+item.title);button.setAttribute('aria-haspopup','dialog');
  button.append(artImage(item,'uf-object-image'),node('span','uf-object-label',item.title));
  button.addEventListener('click',()=>{focusSource=button;navigate('#storeroom/'+item.id,'item');});
  piece.append(button);slot.append(piece);board.append(slot);
 });
}
async function load(){
 if(loaded)return;if(loadPromise)return loadPromise;
 message.hidden=false;message.textContent='Loading…';
 loadPromise=(async()=>{
  try{
   const response=await fetch('/storeroom/entries.json',{cache:'no-cache'});if(!response.ok)throw Error('Unavailable');
   const posts=await response.json();if(!Array.isArray(posts))throw Error('Invalid fragments');
   // Published Markdown is rendered by the same safe compiler as Blog. Private drafts never enter this feed.
   items=objects.map(item=>({...item,entries:posts.filter(p=>(p.fragment||'envelope')===item.art)}));
   loaded=true;renderBoard();message.hidden=true;
  }catch{
   message.replaceChildren(document.createTextNode('Unable to load fragments. '));
   const retry=node('button','','Retry');retry.type='button';retry.onclick=()=>renderRoute();message.append(retry);
  }finally{loadPromise=null;}
 })();return loadPromise;
}
function inspect(item){
 if(activeId===item.id&&inspector.open)return;
 stopBoardMotion();motionTicket++;resetTilt();activeId=item.id;focusSource=[...board.querySelectorAll('[data-fragment]')].find(el=>el.dataset.fragment===item.id)||null;
 const visual=inspector.querySelector('.uf-inspect-visual');visual.replaceChildren();
 const tilt=node('div','uf-tilt');
 for(let i=3;i>=1;i--){const edge=artImage(item,'uf-paper-edge');edge.style.transform=`translate3d(${i*.7}px,${i*.9}px,${-i*.8}px)`;edge.setAttribute('aria-hidden','true');tilt.append(edge);}
 const front=artImage(item,'uf-paper-front');front.alt=item.title;tilt.append(front);visual.append(tilt);
 inspector.querySelector('#uf-inspect-title').textContent=item.title;
 const body=inspector.querySelector('.uf-reading');body.replaceChildren();body.hidden=false;
 // The date marks when the milestone happened, not when its text was edited.
 const entries=[...(item.entries||[])].sort((a,b)=>a.date.localeCompare(b.date)||(a.slug||'').localeCompare(b.slug||''));
 body.setAttribute('aria-label',item.title+' milestones');
 const header=node('header','uf-reading-header');
 header.append(node('p','uf-reading-kicker','STOREROOM / '+String(items.indexOf(item)+1).padStart(2,'0')),node('h2','',item.title));
 const records=node('div','uf-milestones');records.tabIndex=0;records.setAttribute('role','region');records.setAttribute('aria-label',item.title+' monthly milestones');
 body.append(header,records);
 if(!entries.length)records.append(node('p','uf-empty','No milestones yet.'));
 let currentDate='',section;
 for(const entry of entries){
  const month=entry.date.slice(0,7);
  if(month!==currentDate){
   currentDate=month;section=node('section','uf-entry');
   const heading=node('h3','uf-milestone-date');const date=node('time','',month.replace('-','.'));date.dateTime=month;
   heading.append(date);section.append(heading);records.append(section);
  }
  const prose=node('div','uf-prose');prose.innerHTML=entry.html||'';
  // A one-line entry can be published using just the title; longer notes use the body.
  if(!prose.textContent.trim()&&!prose.querySelector('img,video,audio,hr'))prose.append(node('p','',entry.title));
  if(entry.cover){const cover=node('img','uf-reading-cover');cover.src=entry.cover;cover.alt=entry.coverAlt||'';cover.style.objectPosition=`50% ${entry.coverPosition??50}%`;section.append(cover);}
  section.append(prose);
 }
 records.scrollTop=0;inspector.classList.add('has-writing');
 const index=items.findIndex(i=>i.id===item.id);inspector.querySelector('.uf-position').textContent=`${String(index+1).padStart(2,'0')} / ${String(items.length).padStart(2,'0')}`;
 panel.classList.add('is-inspecting');if(!inspector.open)inspector.showModal();
 stopInspectMotion();stopInspectMotion=animatePapers([visual],{reduced:reduced.matches,inspection:true});
 inspector.querySelector('[data-put-back]').focus({preventScroll:true});
}
async function renderRoute(){
 if(/^#unfinished(?:\/|$)/.test(location.hash))history.replaceState(history.state,'',location.pathname+location.search+location.hash.replace(/^#unfinished/,'#storeroom'));
 const ticket=++sequence,open=isOpen(),wasOpen=panel.classList.contains('is-open');
 panel.classList.toggle('is-open',open);panel.inert=!open;panel.setAttribute('aria-hidden',String(!open));
 opener.setAttribute('aria-expanded',String(open));document.body.classList.toggle('unfinished-open',open);
 ocean.inert=open||document.body.classList.contains('blog-open');
 document.dispatchEvent(new Event('house-entrances-reset'));document.dispatchEvent(new Event('unfinishedvisibilitychange'));
 if(!open){motionTicket++;stopBoardMotion();closeInspection();if(wasOpen){if(!document.body.classList.contains('blog-open'))document.title='LinusLab';ocean.focus({preventScroll:true});}return;}
 document.title='Storeroom · LinusLab';if(!wasOpen){openedAt=performance.now();panel.scrollTop=0;panel.querySelector('[data-uf-close]').focus({preventScroll:true});}
 await load();if(ticket!==sequence||!loaded)return;
 if(!wasOpen||!board.dataset.animated){enterBoard();board.dataset.animated='true';}
 const id=location.hash.slice('#storeroom/'.length),item=items.find(item=>item.id===id);
 if(location.hash==='#storeroom'){closeInspection();return;}
 if(item)inspect(item);else{closeInspection();navigate('#storeroom','room',true);}
}
opener.addEventListener('click',openUnfinished);
panel.querySelector('[data-uf-close]').addEventListener('click',closeRoom);
inspector.querySelector('[data-put-back]').addEventListener('click',putBack);
inspector.addEventListener('cancel',e=>{e.preventDefault();putBack();});
inspector.querySelectorAll('[data-step]').forEach(button=>button.addEventListener('click',()=>{
 const index=items.findIndex(item=>item.id===activeId);const next=items[(index+Number(button.dataset.step)+items.length)%items.length];
 navigate('#storeroom/'+next.id,'item',true);
}));
const stage=inspector.querySelector('.uf-inspect-visual');
stage.addEventListener('pointermove',e=>{
 if(reduced.matches||e.pointerType==='touch'||!inspector.open)return;
 const r=stage.getBoundingClientRect(),x=Math.max(-1,Math.min(1,(e.clientX-r.left)/r.width*2-1)),y=Math.max(-1,Math.min(1,(e.clientY-r.top)/r.height*2-1));
 cancelAnimationFrame(tiltFrame);tiltFrame=requestAnimationFrame(()=>{const tilt=stage.querySelector('.uf-tilt');if(tilt){tilt.style.setProperty('--rx',`${-y*3}deg`);tilt.style.setProperty('--ry',`${x*4}deg`);}tiltFrame=0;});
});
stage.addEventListener('pointerleave',resetTilt);reduced.addEventListener('change',()=>{resetTilt();if(reduced.matches){stopBoardMotion();stopInspectMotion();}});
document.addEventListener('visibilitychange',()=>{if(document.hidden){stopBoardMotion();stopInspectMotion();}});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&isOpen()&&!inspector.open){e.preventDefault();closeRoom();}});
addEventListener('popstate',renderRoute);addEventListener('hashchange',renderRoute);renderRoute();
export function createUnfinishedEntrance({canvas,camera,house}){
 return createHouseEntrance({canvas,camera,house,opener,isOpen,onOpen:openUnfinished,labelOffsetX:-16});
}
