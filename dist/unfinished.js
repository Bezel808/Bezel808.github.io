import {createHouseEntrance} from './house-entrance.js?v=20261201-fragments';

const panel=document.querySelector('#unfinished-panel');
const opener=document.querySelector('#unfinished-door');
const ocean=document.querySelector('#ocean-view');
const board=panel.querySelector('.uf-board');
const message=panel.querySelector('.uf-message');
const inspector=document.querySelector('#unfinished-inspector');
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const assets='/assets/unfinished/';
export const objects=[
 {id:'object-envelope',title:'An unsent letter',art:'envelope'},
 {id:'object-sketch',title:'Halfway there',art:'sketch'},
 {id:'object-photograph',title:'A nearly kept memory',art:'photograph'},
 {id:'object-fragment',title:'Words left behind',art:'fragment'},
 {id:'object-question',title:'Still no answer',art:'question'},
 {id:'object-letter',title:'A different path',art:'letter'},
];
let items=[],loaded=false,loadPromise,sequence=0,activeId='',focusSource=null,tiltFrame=0;
const isOpen=()=>/^#unfinished(?:\/|$)/.test(location.hash);
const node=(tag,cls,text)=>{const el=document.createElement(tag);if(cls)el.className=cls;if(text!==undefined)el.textContent=text;return el;};
function navigate(hash,kind,replace=false){
 if(location.hash===hash)return;
 history[replace?'replaceState':'pushState']({unfinished:kind},'',location.pathname+location.search+hash);
 dispatchEvent(new PopStateEvent('popstate'));
}
export function openUnfinished(){if(!isOpen())navigate('#unfinished','room');}
function closeRoom(){
 if(history.state?.unfinished==='room')history.back();else navigate('',null,true);
}
function putBack(){
 if(history.state?.unfinished==='item')history.back();else navigate('#unfinished','room',true);
}
function resetTilt(){
 cancelAnimationFrame(tiltFrame);tiltFrame=0;
 const tilt=inspector.querySelector('.uf-tilt');if(tilt){tilt.style.setProperty('--rx','0deg');tilt.style.setProperty('--ry','0deg');}
}
function closeInspection(){
 resetTilt();if(inspector.open)inspector.close();activeId='';panel.classList.remove('is-inspecting');
 focusSource?.focus({preventScroll:true});focusSource=null;
}
function artImage(item,cls=''){const image=node('img',cls);image.src=assets+item.art+'.webp';image.alt='';image.draggable=false;image.decoding='async';return image;}
function renderBoard(){
 board.replaceChildren();
 items.forEach((item,i)=>{
  const slot=node('div','uf-slot');slot.dataset.art=item.art;slot.style.setProperty('--delay',`${.46+(i%6)*.055}s`);
  const piece=node('div','uf-piece');piece.style.setProperty('--turn',`${[-3,2,-4,3,-2,4][i%6]}deg`);
  const button=node('button','uf-object');button.type='button';button.dataset.fragment=item.id;button.setAttribute('aria-label','Inspect '+item.title);button.setAttribute('aria-haspopup','dialog');
  button.append(artImage(item,'uf-object-image'),node('span','uf-object-label',item.title));
  button.addEventListener('click',()=>{focusSource=button;navigate('#unfinished/'+item.id,'item');});
  piece.append(button);slot.append(piece);board.append(slot);
 });
}
async function load(){
 if(loaded)return;if(loadPromise)return loadPromise;
 message.hidden=false;message.textContent='Loading…';
 loadPromise=(async()=>{
  try{
   const response=await fetch('/blog/unfinished.json',{cache:'no-cache'});if(!response.ok)throw Error('Unavailable');
   const posts=await response.json();if(!Array.isArray(posts))throw Error('Invalid fragments');
   // Published Markdown is rendered by the same safe compiler as Blog. Private drafts never enter this feed.
   items=posts.length?posts.map((p,i)=>({...p,id:p.slug,art:p.art||objects[i%objects.length].art})):objects.map(item=>({...item,study:true}));
   loaded=true;renderBoard();message.hidden=true;
  }catch{
   message.replaceChildren(document.createTextNode('Unable to load fragments. '));
   const retry=node('button','','Retry');retry.type='button';retry.onclick=()=>renderRoute();message.append(retry);
  }finally{loadPromise=null;}
 })();return loadPromise;
}
function inspect(item){
 if(activeId===item.id&&inspector.open)return;
 resetTilt();activeId=item.id;focusSource=[...board.querySelectorAll('[data-fragment]')].find(el=>el.dataset.fragment===item.id)||null;
 const visual=inspector.querySelector('.uf-inspect-visual');visual.replaceChildren();
 const tilt=node('div','uf-tilt');
 for(let i=3;i>=1;i--){const edge=artImage(item,'uf-paper-edge');edge.style.transform=`translate3d(${i*.7}px,${i*.9}px,${-i*.8}px)`;edge.setAttribute('aria-hidden','true');tilt.append(edge);}
 const front=artImage(item,'uf-paper-front');front.alt=item.title;tilt.append(front);visual.append(tilt);
 inspector.querySelector('#uf-inspect-title').textContent=item.title;
 const body=inspector.querySelector('.uf-reading');body.replaceChildren();body.hidden=!item.html;
 if(item.html){const heading=node('h2','',item.title);const date=node('time','',item.updated||item.date);date.dateTime=item.updated||item.date;const prose=node('div','uf-prose');prose.innerHTML=item.html;if(item.cover){const cover=node('img','uf-reading-cover');cover.src=item.cover;cover.alt=item.coverAlt||'';cover.style.objectPosition=`50% ${item.coverPosition??50}%`;body.append(cover);}body.append(date,heading,prose);body.scrollTop=0;}
 inspector.classList.toggle('has-writing',!!item.html);
 const index=items.findIndex(i=>i.id===item.id);inspector.querySelector('.uf-position').textContent=`${String(index+1).padStart(2,'0')} / ${String(items.length).padStart(2,'0')}`;
 panel.classList.add('is-inspecting');if(!inspector.open)inspector.showModal();
 inspector.querySelector('[data-put-back]').focus({preventScroll:true});
}
async function renderRoute(){
 const ticket=++sequence,open=isOpen(),wasOpen=panel.classList.contains('is-open');
 panel.classList.toggle('is-open',open);panel.inert=!open;panel.setAttribute('aria-hidden',String(!open));
 opener.setAttribute('aria-expanded',String(open));document.body.classList.toggle('unfinished-open',open);
 ocean.inert=open||document.body.classList.contains('blog-open');
 document.dispatchEvent(new Event('house-entrances-reset'));document.dispatchEvent(new Event('unfinishedvisibilitychange'));
 if(!open){closeInspection();if(wasOpen){if(!document.body.classList.contains('blog-open'))document.title='LinusLab';ocean.focus({preventScroll:true});}return;}
 document.title='Unfinished · LinusLab';if(!wasOpen){panel.scrollTop=0;panel.querySelector('[data-uf-close]').focus({preventScroll:true});}
 await load();if(ticket!==sequence||!loaded)return;
 const id=location.hash.slice('#unfinished/'.length),item=items.find(item=>item.id===id);
 if(location.hash==='#unfinished'){closeInspection();return;}
 if(item)inspect(item);else{closeInspection();navigate('#unfinished','room',true);}
}
opener.addEventListener('click',openUnfinished);
panel.querySelector('[data-uf-close]').addEventListener('click',closeRoom);
inspector.querySelector('[data-put-back]').addEventListener('click',putBack);
inspector.addEventListener('cancel',e=>{e.preventDefault();putBack();});
inspector.querySelectorAll('[data-step]').forEach(button=>button.addEventListener('click',()=>{
 const index=items.findIndex(item=>item.id===activeId);const next=items[(index+Number(button.dataset.step)+items.length)%items.length];
 navigate('#unfinished/'+next.id,'item',true);
}));
const stage=inspector.querySelector('.uf-inspect-visual');
stage.addEventListener('pointermove',e=>{
 if(reduced.matches||e.pointerType==='touch'||!inspector.open)return;
 const r=stage.getBoundingClientRect(),x=Math.max(-1,Math.min(1,(e.clientX-r.left)/r.width*2-1)),y=Math.max(-1,Math.min(1,(e.clientY-r.top)/r.height*2-1));
 cancelAnimationFrame(tiltFrame);tiltFrame=requestAnimationFrame(()=>{const tilt=stage.querySelector('.uf-tilt');if(tilt){tilt.style.setProperty('--rx',`${-y*3}deg`);tilt.style.setProperty('--ry',`${x*4}deg`);}tiltFrame=0;});
});
stage.addEventListener('pointerleave',resetTilt);reduced.addEventListener('change',resetTilt);
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&isOpen()&&!inspector.open){e.preventDefault();closeRoom();}});
addEventListener('popstate',renderRoute);addEventListener('hashchange',renderRoute);renderRoute();
export function createUnfinishedEntrance({canvas,camera,house}){
 return createHouseEntrance({canvas,camera,house,opener,isOpen,onOpen:openUnfinished,labelGap:6});
}
