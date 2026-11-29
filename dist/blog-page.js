export function enhanceBlog(root,search=location.search){
 const view=new URLSearchParams(search).get('view')||'posts';
 const post=(root.matches('[data-post]')?root:root.querySelector('[data-post]'))?.dataset.post;
 for(const a of root.querySelectorAll('.blog-nav a')){const v=new URL(a.href).searchParams.get('view')||'posts';if((post==='about'?a.pathname.endsWith('/about/'):!a.pathname.endsWith('/about/')&&v===view))a.setAttribute('aria-current','page');else a.removeAttribute('aria-current');}
 const index=root.querySelector('.blog-index');if(!index)return;
 root.querySelector('.blog-list-title').textContent=({posts:'Posts',categories:'Categories',archive:'Archive',search:'Search'})[view]||'Posts';
 index.classList.toggle('is-archive',view==='archive');
 const filters=root.querySelector('.blog-filters'),searchLabel=root.querySelector('.blog-search-label'),categoryList=root.querySelector('.blog-categories');
 filters.hidden=!['search','categories'].includes(view);searchLabel.hidden=view!=='search';categoryList.hidden=view!=='categories';
 const input=root.querySelector('.blog-search');let selected='';
 function filter(){let count=0;for(const card of root.querySelectorAll('.post-preview')){const show=(!selected||card.dataset.category===selected)&&card.dataset.search.includes(input.value.trim().toLocaleLowerCase());card.hidden=!show;if(show)count++;}root.querySelector('.blog-empty').hidden=count>0;}
 input.addEventListener('input',filter);
 for(const button of categoryList.querySelectorAll('button'))button.addEventListener('click',()=>{selected=button.dataset.category;for(const b of categoryList.querySelectorAll('button'))b.setAttribute('aria-pressed',String(b===button));filter();});
}
if(document.body.classList.contains('standalone-blog'))enhanceBlog(document.querySelector('#blog-layout'));
