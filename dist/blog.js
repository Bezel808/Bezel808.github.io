import {enhanceBlog} from './blog-page.js';
const panel=document.querySelector('#blog-panel'),ocean=document.querySelector('#ocean-view');
let sequence=0;
const isBlog=()=>/^#blog(?:\/|$|\?)/.test(location.hash);
function routeURL(){
 const value=location.hash.slice(1),match=value.match(/^blog(?:\/([a-z0-9]+(?:-[a-z0-9]+)*))?\/?(\?[^#]*)?$/);
 return match?new URL(`/blog/${match[1]?match[1]+'/':''}${match[2]||''}`,location.origin):new URL('/blog/',location.origin);
}
export function openBlog(){if(isBlog())return;history.pushState({linusBlog:true},'','#blog');renderRoute();}
function closeBlog(){
 history.pushState(null,'',location.pathname+location.search);renderRoute();
}
async function renderRoute(){
 const ticket=++sequence,open=isBlog(),wasOpen=panel.classList.contains('is-open');
 panel.classList.toggle('is-open',open);panel.inert=!open;panel.setAttribute('aria-hidden',String(!open));ocean.inert=open||/^#(?:unfinished|storeroom)(?:\/|$)/.test(location.hash);
 document.body.classList.toggle('blog-open',open);document.dispatchEvent(new Event('blogvisibilitychange'));
 for(const link of document.querySelectorAll('[data-open-blog]'))link.setAttribute('aria-expanded',String(open));
 if(!open){if(!/^#(?:unfinished|storeroom)(?:\/|$)/.test(location.hash))document.title='LinusLab';panel.removeAttribute('aria-busy');if(wasOpen)ocean.focus({preventScroll:true});return;}
 const url=routeURL();panel.setAttribute('aria-busy','true');
 if(!panel.children.length)panel.innerHTML='<div class="blog-panel-message">Loading…</div>';
 panel.focus({preventScroll:true});
 try{
  const response=await fetch(url,{cache:'no-cache'});if(!response.ok)throw new Error('unavailable');
  const doc=new DOMParser().parseFromString(await response.text(),'text/html'),layout=doc.querySelector('#blog-layout');
  if(!layout)throw new Error('invalid');if(ticket!==sequence)return;
  panel.replaceChildren(document.importNode(layout,true));panel.scrollTop=0;document.title=doc.title;enhanceBlog(panel,url.search);
  panel.querySelector('h1')?.focus({preventScroll:true});
 }catch{if(ticket!==sequence)return;panel.innerHTML='<div class="blog-panel-message"><p>The blog could not be loaded.</p><button data-blog-retry>Retry</button> · <a href="/" data-harbour>Back to harbour</a></div>';}
 finally{if(ticket===sequence)panel.removeAttribute('aria-busy');}
}
for(const link of document.querySelectorAll('[data-open-blog]'))link.addEventListener('click',event=>{if(event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;event.preventDefault();openBlog();});
panel.addEventListener('click',event=>{
 if(event.target.closest('[data-blog-retry]')){renderRoute();return;}
 const a=event.target.closest('a');if(!a||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;
 if(a.hasAttribute('data-harbour')){event.preventDefault();closeBlog();return;}
 if(a.hasAttribute('data-section')){event.preventDefault();panel.querySelector(`#${a.dataset.section}`)?.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth',block:'start'});return;}
 if(a.hasAttribute('data-blog-route')){event.preventDefault();const url=new URL(a.href);history.pushState({linusBlog:true},'',`#${url.pathname.replace(/^\//,'').replace(/\/$/,'')}${url.search}`);renderRoute();}
});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&isBlog()){e.preventDefault();closeBlog();}});
addEventListener('popstate',renderRoute);addEventListener('hashchange',renderRoute);renderRoute();
