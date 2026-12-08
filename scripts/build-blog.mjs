import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {katex} from '@mdit/plugin-katex';
import MarkdownIt from 'markdown-it';
import cjkFriendly from 'markdown-it-cjk-friendly';
import {parse} from 'yaml';
import {createHash} from 'node:crypto';
import taskLists from 'markdown-it-task-lists';
import {preparePostImages} from './optimize-images.mjs';
const md = new MarkdownIt({html:false,linkify:true,typographer:true})
  .use(cjkFriendly)
  .use(taskLists,{enabled:false})
  .use(katex,{output:'mathml',trust:false});
// The editor writes empty paragraphs as bare break tags. Keep all other HTML
// escaped, including tags with attributes. Code spans and fences keep their text.
md.inline.ruler.before('html_inline', 'writer_break', (state, silent) => {
  if (state.src.charCodeAt(state.pos) !== 60) return false;
  const match = /^<br\s*\/?>/i.exec(state.src.slice(state.pos, state.posMax));
  if (!match) return false;
  if (!silent) state.push('hardbreak', 'br', 0);
  state.pos += match[0].length;
  return true;
});

// Preserve Milkdown image captions and its alt|ratio resize convention in published articles.
const renderImage=md.renderer.rules.image;
md.renderer.rules.image=(tokens,index,options,env,renderer)=>{
 const token=tokens[index],raw=token.content;let alt=raw,ratio=1;
 const sized=raw.match(/^(.*)\|(\d+\.\d{2})$/),legacy=raw.match(/^\d+\.\d+$/);
 if(sized){alt=sized[1];ratio=Number(sized[2]);}else if(legacy){alt='';ratio=Number(raw);}
 if(!Number.isFinite(ratio)||ratio<=0)ratio=1;ratio=Math.min(1,Math.max(.1,ratio));
 token.children=[{type:'text',content:alt,children:null}];token.attrSet('style',`width:${Math.round(ratio*100)}%`);
 token.attrSet('loading','lazy');token.attrSet('decoding','async');
 const caption=token.attrGet('title');const image=renderImage(tokens,index,options,env,renderer);
 return caption?`<span class="blog-image">${image}<span class="blog-image-caption">${escape(caption)}</span></span>`:image;
};
export const escape = value => String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function parsePost(source, filename) {
  const match=source.replace(/\r\n/g,'\n').match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  if(!match) throw new Error(`${filename}：文章开头需要 --- 包住的标题、日期等设置。`);
  const meta=parse(match[1]);
  if(!meta||typeof meta.title!=='string'||!meta.title.trim())throw new Error(`${filename}：请填写 title。`);
  const date=String(meta.date??'');
  const isMilestone=['storeroom','unfinished'].includes(String(meta.category??'').trim().toLowerCase());
  const validMonth=isMilestone&&/^\d{4}-(0[1-9]|1[0-2])$/.test(date);
  if(!validMonth&&(!/^\d{4}-\d{2}-\d{2}$/.test(date)||Number.isNaN(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date))throw new Error(`${filename}：date 请使用有效的 YYYY-MM-DD 日期；Storeroom 也可使用 YYYY-MM 月份。`);
  const slug=String(meta.slug??path.basename(filename,'.md'));
  if(!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug))throw new Error(`${filename}：slug 请使用小写英文、数字和短横线。`);
  if(meta.draft!==undefined&&typeof meta.draft!=='boolean')throw new Error(`${filename}：draft 请使用 true 或 false，不要加引号。`);
  const rawCategory=String(meta.category??'Notes');
  const category=rawCategory.trim().toLowerCase()==='unfinished'?'Storeroom':rawCategory, body=match[2];
  const fragment=String(meta.fragment??'');
  if(fragment&&!['envelope','sketch','photograph','question','letter'].includes(fragment))throw new Error(`${filename}：fragment 请选择五件纸件之一。`);
 const cover=String(meta.cover??''),coverAlt=String(meta.coverAlt??''),coverPosition=Number(meta.coverPosition??50);
 if(cover&&!/^\/(?:assets\/blog|draft-assets)\/[a-zA-Z0-9_-]+\.(?:png|jpe?g|gif|webp)$/.test(cover))throw new Error(`${filename}：封面请使用本地上传的图片。`);
 if(!Number.isFinite(coverPosition)||coverPosition<0||coverPosition>100)throw new Error(`${filename}：封面位置需要在 0 到 100 之间。`);
  const tokens=md.parse(body,{}), toc=[];
  for(let i=0;i<tokens.length;i++)if(tokens[i].type==='heading_open'){
    const title=(tokens[i+1]?.children??[]).map(child => ['text','code_inline','math_inline','image'].includes(child.type) ? child.content : '').join(''),id=`section-${toc.length+1}`;tokens[i].attrSet('id',id);toc.push({title,id,level:Number(tokens[i].tag.slice(1))});
  }
  const plain=body.replace(/!\[[^\]]*\]\([^)]*\)/g,'').replace(/\[([^\]]+)\]\([^)]*\)/g,'$1').replace(/[#*`>_~]/g,'').replace(/\s+/g,' ').trim();
  return {fragment,cover,coverAlt,coverPosition,sourceHash:createHash('sha256').update(source).digest('hex'),title:meta.title.trim(),date,slug,category,draft:meta.draft===true,summary:String(meta.summary??plain.slice(0,180)),pinned:meta.pinned===true,updated:/^\d{4}-\d{2}-\d{2}$/.test(String(meta.updated??''))?String(meta.updated):'',html:md.renderer.render(tokens,md.options,{}),toc};
}
const coverMarkup=(post,lazy=false)=>post.cover?`<div class="blog-cover"><img decoding="async" loading="${lazy?'lazy':'eager'}" src="${escape(post.cover)}" alt="${escape(post.coverAlt||post.title)}" style="object-position:50% ${post.coverPosition}%"></div>`:'';
export const isStoreroom=post=>['storeroom','unfinished'].includes(String(post.category??'').trim().toLowerCase());
export const contentPath=post=>`/${isStoreroom(post)?'storeroom':'blog'}/${post.slug}/`;
const objectIds={envelope:'object-envelope',sketch:'object-sketch',photograph:'object-photograph',question:'object-question',letter:'object-letter'};
// Stable share URLs open the original paper, including links from the old Blog feed.
function fragmentRedirect(post){const href='/#storeroom/'+(objectIds[post.fragment]||objectIds.envelope);return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="linuslab-post" content="${post.sourceHash}"><meta http-equiv="refresh" content="0;url=${href}"><title>${escape(post.title)} · Storeroom</title><style>body{background:#191918;color:#c9c8be;font:20px Georgia,serif;padding:10vw}a{color:inherit}</style></head><body><a href="${href}">Open in Storeroom</a></body></html>`;}
const link=post=>`/blog/${post.slug}/`;
const defaults={name:'LinusLab',avatar:'/assets/avatar.jpg',bio:'',github:'https://github.com/Bezel808',about:[],friends:[]};
const paths={home:'M3 11 12 3l9 8M5 10v11h5v-7h4v7h5V10',person:'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8M5 21v-2a7 7 0 0 1 14 0v2',grid:'M3 3h6v6H3zM15 3h6v6h-6zM3 15h6v6H3zM15 15h6v6h-6z',archive:'M3 3h18v5H3zM5 8v13h14V8M9 12h6',search:'M10 17a7 7 0 1 0 0-14 7 7 0 0 0 0 14m5-2 6 6',calendar:'M4 5h16v16H4zM4 10h16M8 2v6M16 2v6',folder:'M2 6h8l2 3h10v12H2z',pin:'m9 3 12 5-2 3-3-1-3 6-3-1-5 7 2-9-3-2 5-5-2-1z',globe:'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20M2 12h20M12 2c-6 6-6 14 0 20 6-6 6-14 0-20'};
const icon=name=>`<svg viewBox="0 0 24 24" aria-hidden="true" class="blog-icon"><path d="${paths[name]||paths.home}"/></svg>`;

function navigation(posts){const count=new Set(posts.map(p=>p.category)).size;return `<nav class="blog-nav" aria-label="Blog navigation">${[['/blog/','home','Home',''],['/blog/about/','person','About',''],['/blog/?view=categories','grid','Categories',count],['/blog/?view=archive','archive','Archive',posts.length],['/blog/?view=search','search','Search','']].map(([href,name,label,n])=>`<a href="${href}" data-blog-route>${icon(name)}<span>${label}${n!==''?` <small>${n}</small>`:''}</span></a>`).join('')}</nav>`;}
export function layout(posts,current=null,site=defaults){
 posts=posts.filter(p=>!isStoreroom(p));
 const categories=[...new Set(posts.map(p=>p.category))];
 const authorName=site.authorName||site.name;
 const sidebar=`<aside class="blog-sidebar"><a class="blog-monogram" href="/blog/about/" data-blog-route aria-label="About ${escape(authorName)}"><img src="${escape(site.avatar)}" alt="${escape(authorName)}" width="104" height="104"></a><a class="blog-author" href="/blog/about/" data-blog-route>${escape(authorName)}</a>${site.bio?`<p class="blog-bio">${escape(site.bio)}</p>`:''}<div class="blog-counts"><a href="/blog/" data-blog-route><strong>${posts.length}</strong><span>Posts</span></a><a href="/blog/?view=categories" data-blog-route><strong>${categories.length}</strong><span>Categories</span></a></div>${site.friends?.length?`<section class="blog-friends"><h2>${icon('globe')} Friends</h2><div>${site.friends.map(f=>`<a href="${escape(f.url)}" target="_blank" rel="noopener noreferrer">${escape(f.name)}</a>`).join('')}</div></section>`:''}${current?.toc.length?`<nav class="blog-toc" aria-label="Article contents"><h2>Contents</h2>${current.toc.map(h=>`<a href="#${h.id}" data-section="${h.id}" class="toc-level-${h.level}">${escape(h.title)}</a>`).join('')}</nav>`:''}</aside>`;
 const metadata=p=>`<p class="blog-meta"><time datetime="${p.date}">${icon('calendar')} ${p.date}</time>${p.updated?`<span>${icon('calendar')} Updated ${p.updated}</span>`:''}<a href="/blog/?view=categories" data-blog-route>${icon('folder')} ${escape(p.category)}</a></p>`;
 let body;
 if(current?.slug==='about'){body=`<article class="blog-article"><header class="post-heading"><h1 tabindex="-1">About</h1></header><div class="blog-prose"><h2>${escape(site.name)}</h2>${site.about.map(p=>`<p>${escape(p)}</p>`).join('')}</div></article>`;}
 else if(current){const i=posts.findIndex(p=>p.slug===current.slug);body=`<article class="blog-article">${coverMarkup(current)}<header class="post-heading"><h1 tabindex="-1">${escape(current.title)}</h1>${metadata(current)}</header><div class="blog-prose">${current.html}</div></article><nav class="post-neighbours" aria-label="Other posts">${[posts[i-1],posts[i+1]].filter(Boolean).map(p=>`<a href="${link(p)}" data-blog-route>${escape(p.title)}</a>`).join('')}</nav>`;}
 else body=`<section class="blog-index" aria-label="Posts"><h1 class="blog-list-title" tabindex="-1">Posts</h1><div class="blog-filters" hidden><label class="blog-search-label" hidden>Search<input type="search" class="blog-search" placeholder="Search posts" autocomplete="off"></label><div class="blog-categories" hidden><button data-category="" aria-pressed="true">All</button>${categories.map(c=>`<button data-category="${escape(c)}" aria-pressed="false">${escape(c)}</button>`).join('')}</div></div><div class="blog-posts">${posts.map(p=>`<article class="post-preview" data-category="${escape(p.category)}" data-search="${escape(`${p.title} ${p.category} ${p.summary}`.toLocaleLowerCase())}">${coverMarkup(p,true)}<h2><a href="${link(p)}" data-blog-route>${p.pinned?icon('pin'):''}${escape(p.title)}</a></h2>${metadata(p)}<p class="post-excerpt">${escape(p.summary)}</p><a class="post-read" href="${link(p)}" data-blog-route>Read more</a></article>`).join('')}</div><p class="blog-empty" ${posts.length?'hidden':''}>${posts.length?'No matching posts.':'No posts yet.'}</p></section>`;
 return `<div id="blog-layout" data-post="${current?.slug??''}">${sidebar}<a href="/" class="blog-return" data-harbour>Back to harbour</a><main class="blog-main"><header class="blog-masthead">${navigation(posts)}</header>${body}<footer class="blog-footer">LinusLab</footer></main></div>`;
}
export function page(posts,current=null,site=defaults){return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="linuslab-post" content="${current?.sourceHash??''}"><meta name="theme-color" content="#e8e8e6"><title>${escape(current?.title??'Blog')} · LinusLab</title><meta name="description" content="${escape(current?.summary??'LinusLab — Blog')}"><link rel="icon" href="/assets/favicon.svg"><link rel="stylesheet" href="/blog.css?v=20261209-reading"></head><body class="standalone-blog">${layout(posts,current,site)}<script type="module" src="/blog-page.js"></script><script type="module" src="/visitor-tracking.js?v=20261208"></script></body></html>`;}
export async function build(root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..')){
 let site={...defaults};try{site={...site,...JSON.parse(await fs.readFile(path.join(root,'content/site.json'),'utf8'))};}catch(e){if(e.code!=='ENOENT')throw e;}
 if(!/^https:\/\//.test(site.github)||!/^\/assets\/[a-zA-Z0-9_./-]+$/.test(site.avatar))throw new Error('site.json：请使用有效的 GitHub 链接和本地头像路径。');
 if(!Array.isArray(site.about)||!Array.isArray(site.friends)||site.friends.some(f=>!/^https:\/\//.test(f.url)))throw new Error('site.json：about 和 friends 需要是列表，友链需以 https:// 开头。');
 const files=(await fs.readdir(path.join(root,'content/posts'))).filter(f=>f.endsWith('.md'));
 const posts=[];const slugs=new Set();
 for(const file of files){const post=parsePost(await fs.readFile(path.join(root,'content/posts',file),'utf8'),file);if(post.draft)continue;if(post.slug==='about'||slugs.has(post.slug))throw new Error(`重复的文章地址：${post.slug}`);slugs.add(post.slug);posts.push(post);}
 posts.sort((a,b)=>Number(b.pinned)-Number(a.pinned)||b.date.localeCompare(a.date)||a.slug.localeCompare(b.slug));
 await preparePostImages(root,posts);
 // Generated pages are replaced as a whole, so removed posts do not survive publishing.
 const output=path.join(root,'dist/blog');await fs.rm(output,{recursive:true,force:true});await fs.mkdir(output,{recursive:true});
 const articles=posts.filter(p=>!isStoreroom(p)),notes=posts.filter(isStoreroom);
 const storeroom=path.join(root,'dist/storeroom');await fs.rm(storeroom,{recursive:true,force:true});await fs.mkdir(storeroom,{recursive:true});
 await fs.writeFile(path.join(output,'index.html'),page(articles,null,site));
 await fs.mkdir(path.join(output,'about'));await fs.writeFile(path.join(output,'about/index.html'),page(articles,{slug:'about',title:'About',toc:[]},site));
 for(const p of articles){await fs.mkdir(path.join(output,p.slug));await fs.writeFile(path.join(output,p.slug,'index.html'),page(articles,p,site));}
 for(const p of notes){for(const base of [storeroom,output]){await fs.mkdir(path.join(base,p.slug));await fs.writeFile(path.join(base,p.slug,'index.html'),fragmentRedirect(p));}}
 const fragments=notes.sort((a,b)=>b.date.localeCompare(a.date)||a.slug.localeCompare(b.slug)).map(({slug,title,date,updated,html,summary,cover,coverAlt,coverPosition,fragment})=>({slug,title,date,updated,html,summary,cover,coverAlt,coverPosition,fragment}));
 await fs.writeFile(path.join(storeroom,'entries.json'),JSON.stringify(fragments));
 // Cached older clients still request this feed during an upgrade.
 await fs.writeFile(path.join(output,'unfinished.json'),JSON.stringify(fragments));
 console.log(`已生成 Blog ${articles.length} 篇文章、Storeroom ${notes.length} 条记录。草稿不会生成网页。`);return posts;
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===path.resolve(process.argv[1]))await build();
