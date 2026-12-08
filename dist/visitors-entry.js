let pending;
async function route(){if(location.hash!=='#visitors')return;try{if(!pending)pending=import('./visitors.js?v=20261208-minimal').catch(e=>{pending=null;throw e;});(await pending).syncRoute();}catch{const opener=document.querySelector('#visitors-open');opener.textContent='Visitors · retry';opener.setAttribute('aria-label','Retry loading visitor statistics');}}
const opener=document.querySelector('#visitors-open');
opener.addEventListener('click',e=>{if(e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;e.preventDefault();if(location.hash!=='#visitors')history.pushState({visitors:true},'','#visitors');void route();});
addEventListener('popstate',route);addEventListener('hashchange',route);void route();
