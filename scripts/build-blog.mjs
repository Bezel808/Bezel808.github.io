import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import MarkdownIt from 'markdown-it';
import {parse} from 'yaml';
const md = new MarkdownIt({html:false,linkify:true,typographer:true});
export const escape = value => String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function parsePost(source, filename) {
  const match=source.replace(/\r\n/g,'\n').match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  if(!match) throw new Error(`${filename}：文章开头需要 --- 包住的标题、日期等设置。`);
  const meta=parse(match[1]);
  if(!meta||typeof meta.title!=='string'||!meta.title.trim())throw new Error(`${filename}：请填写 title。`);
  const date=String(meta.date??'');
  if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||Number.isNaN(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date)throw new Error(`${filename}：date 请使用有效的 YYYY-MM-DD 日期。`);
  const slug=String(meta.slug??path.basename(filename,'.md'));
  if(!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug))throw new Error(`${filename}：slug 请使用小写英文、数字和短横线。`);
  if(meta.draft!==undefined&&typeof meta.draft!=='boolean')throw new Error(`${filename}：draft 请使用 true 或 false，不要加引号。`);
  const category=String(meta.category??'Notes'), body=match[2];
  const tokens=md.parse(body,{}), toc=[];
  for(let i=0;i<tokens.length;i++)if(tokens[i].type==='heading_open'){
    const title=tokens[i+1]?.content??'',id=`section-${toc.length+1}`;tokens[i].attrSet('id',id);toc.push({title,id,level:Number(tokens[i].tag.slice(1))});
  }
  const plain=body.replace(/!\[[^\]]*\]\([^)]*\)/g,'').replace(/\[([^\]]+)\]\([^)]*\)/g,'$1').replace(/[#*`>_~]/g,'').replace(/\s+/g,' ').trim();
  return {title:meta.title.trim(),date,slug,category,draft:meta.draft===true,summary:String(meta.summary??plain.slice(0,180)),pinned:meta.pinned===true,updated:/^\d{4}-\d{2}-\d{2}$/.test(String(meta.updated??''))?String(meta.updated):'',html:md.renderer.render(tokens,md.options,{}),toc};
}
const link=post=>`/blog/${post.slug}/`;
const defaults={name:'LinusLab',avatar:'/assets/avatar.jpg',bio:'',github:'https://github.com/Bezel808',about:[],friends:[]};
const paths={home:'M3 11 12 3l9 8M5 10v11h5v-7h4v7h5V10',person:'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8M5 21v-2a7 7 0 0 1 14 0v2',grid:'M3 3h6v6H3zM15 3h6v6h-6zM3 15h6v6H3zM15 15h6v6h-6z',archive:'M3 3h18v5H3zM5 8v13h14V8M9 12h6',search:'M10 17a7 7 0 1 0 0-14 7 7 0 0 0 0 14m5-2 6 6',calendar:'M4 5h16v16H4zM4 10h16M8 2v6M16 2v6',folder:'M2 6h8l2 3h10v12H2z',pin:'m9 3 12 5-2 3-3-1-3 6-3-1-5 7 2-9-3-2 5-5-2-1z',globe:'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20M2 12h20M12 2c-6 6-6 14 0 20 6-6 6-14 0-20'};
const icon=name=>`<svg viewBox="0 0 24 24" aria-hidden="true" class="blog-icon"><path d="${paths[name]||paths.home}"/></svg>`;
const githubIcon='<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 2a10 10 0 0 0-3.16 19.49c.5.09.68-.22.68-.48v-1.86c-2.78.6-3.37-1.18-3.37-1.18-.45-1.16-1.11-1.47-1.11-1.47-.91-.62.07-.61.07-.61 1 .07 1.53 1.03 1.53 1.03.89 1.53 2.34 1.09 2.91.83.09-.65.35-1.09.64-1.34-2.22-.25-4.56-1.11-4.56-4.94 0-1.09.39-1.99 1.03-2.69-.1-.25-.45-1.27.1-2.65 0 0 .84-.27 2.75 1.03A9.6 9.6 0 0 1 12 6.82c.85 0 1.71.11 2.51.34 1.91-1.3 2.75-1.03 2.75-1.03.55 1.38.2 2.4.1 2.65.64.7 1.03 1.6 1.03 2.69 0 3.84-2.34 4.68-4.58 4.93.36.31.68.92.68 1.85v2.76c0 .27.18.58.69.48A10 10 0 0 0 12 2z"/></svg>';
function navigation(posts){const count=new Set(posts.map(p=>p.category)).size;return `<nav class="blog-nav" aria-label="Blog navigation">${[['/blog/','home','Home',''],['/blog/about/','person','About',''],['/blog/?view=categories','grid','Categories',count],['/blog/?view=archive','archive','Archive',posts.length],['/blog/?view=search','search','Search','']].map(([href,name,label,n])=>`<a href="${href}" data-blog-route>${icon(name)}<span>${label}${n!==''?` <small>${n}</small>`:''}</span></a>`).join('')}</nav>`;}
export function layout(posts,current=null,site=defaults){
 const categories=[...new Set(posts.map(p=>p.category))];
 const sidebar=`<aside class="blog-sidebar"><a class="blog-monogram" href="/blog/about/" data-blog-route aria-label="About LinusLab"><img src="${escape(site.avatar)}" alt="${escape(site.name)}" width="104" height="104"></a><a class="blog-author" href="/blog/about/" data-blog-route>${escape(site.name)}</a>${site.bio?`<p class="blog-bio">${escape(site.bio)}</p>`:''}<div class="blog-counts"><a href="/blog/" data-blog-route><strong>${posts.length}</strong><span>Posts</span></a><a href="/blog/?view=categories" data-blog-route><strong>${categories.length}</strong><span>Categories</span></a></div><a class="blog-github" href="${escape(site.github)}" target="_blank" rel="noopener noreferrer">${githubIcon} GitHub</a>${site.friends?.length?`<section class="blog-friends"><h2>${icon('globe')} Friends</h2><div>${site.friends.map(f=>`<a href="${escape(f.url)}" target="_blank" rel="noopener noreferrer">${escape(f.name)}</a>`).join('')}</div></section>`:''}${current?.toc.length?`<nav class="blog-toc" aria-label="Article contents"><h2>Contents</h2>${current.toc.map(h=>`<a href="#${h.id}" data-section="${h.id}" class="toc-level-${h.level}">${escape(h.title)}</a>`).join('')}</nav>`:''}<a href="/" class="blog-return" data-harbour>Back to harbour</a></aside>`;
 const metadata=p=>`<p class="blog-meta"><time datetime="${p.date}">${icon('calendar')} ${p.date}</time>${p.updated?`<span>${icon('calendar')} Updated ${p.updated}</span>`:''}<a href="/blog/?view=categories" data-blog-route>${icon('folder')} ${escape(p.category)}</a></p>`;
 let body;
 if(current?.slug==='about'){body=`<article class="blog-article"><header class="post-heading"><h1 tabindex="-1">About</h1></header><div class="blog-prose"><h2>${escape(site.name)}</h2>${site.about.map(p=>`<p>${escape(p)}</p>`).join('')}<p><a href="${escape(site.github)}" target="_blank" rel="noopener noreferrer">GitHub</a></p></div></article>`;}
 else if(current){const i=posts.findIndex(p=>p.slug===current.slug);body=`<article class="blog-article"><header class="post-heading"><h1 tabindex="-1">${escape(current.title)}</h1>${metadata(current)}</header><div class="blog-prose">${current.html}</div></article><nav class="post-neighbours" aria-label="Other posts">${[posts[i-1],posts[i+1]].filter(Boolean).map(p=>`<a href="${link(p)}" data-blog-route>${escape(p.title)}</a>`).join('')}</nav>`;}
 else body=`<section class="blog-index" aria-label="Posts"><h1 class="blog-list-title" tabindex="-1">Posts</h1><div class="blog-filters" hidden><label class="blog-search-label" hidden>Search<input type="search" class="blog-search" placeholder="Search posts" autocomplete="off"></label><div class="blog-categories" hidden><button data-category="" aria-pressed="true">All</button>${categories.map(c=>`<button data-category="${escape(c)}" aria-pressed="false">${escape(c)}</button>`).join('')}</div></div><div class="blog-posts">${posts.map(p=>`<article class="post-preview" data-category="${escape(p.category)}" data-search="${escape(`${p.title} ${p.category} ${p.summary}`.toLocaleLowerCase())}"><h2><a href="${link(p)}" data-blog-route>${p.pinned?icon('pin'):''}${escape(p.title)}</a></h2>${metadata(p)}<p class="post-excerpt">${escape(p.summary)}</p><a class="post-read" href="${link(p)}" data-blog-route>Read more</a></article>`).join('')}</div><p class="blog-empty" ${posts.length?'hidden':''}>${posts.length?'No matching posts.':'No posts yet.'}</p></section>`;
 return `<div id="blog-layout" data-post="${current?.slug??''}"><a class="github-corner" href="${escape(site.github)}" target="_blank" rel="noopener noreferrer" aria-label="LinusLab on GitHub">${githubIcon}</a>${sidebar}<main class="blog-main"><header class="blog-masthead"><a class="blog-brand" href="/blog/" data-blog-route>LinusLab</a>${navigation(posts)}</header>${body}<footer class="blog-footer">LinusLab</footer></main></div>`;
}
export function page(posts,current=null,site=defaults){return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="theme-color" content="#242424"><title>${escape(current?.title??'Blog')} · LinusLab</title><meta name="description" content="${escape(current?.summary??'LinusLab — Blog')}"><link rel="icon" href="/assets/favicon.svg"><link rel="stylesheet" href="/blog.css"></head><body class="standalone-blog">${layout(posts,current,site)}<script type="module" src="/blog-page.js"></script></body></html>`;}
export async function build(root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..')){
 let site={...defaults};try{site={...site,...JSON.parse(await fs.readFile(path.join(root,'content/site.json'),'utf8'))};}catch(e){if(e.code!=='ENOENT')throw e;}
 if(!/^https:\/\//.test(site.github)||!/^\/assets\/[a-zA-Z0-9_./-]+$/.test(site.avatar))throw new Error('site.json：请使用有效的 GitHub 链接和本地头像路径。');
 if(!Array.isArray(site.about)||!Array.isArray(site.friends)||site.friends.some(f=>!/^https:\/\//.test(f.url)))throw new Error('site.json：about 和 friends 需要是列表，友链需以 https:// 开头。');
 const files=(await fs.readdir(path.join(root,'content/posts'))).filter(f=>f.endsWith('.md'));
 const posts=[];const slugs=new Set();
 for(const file of files){const post=parsePost(await fs.readFile(path.join(root,'content/posts',file),'utf8'),file);if(post.draft)continue;if(post.slug==='about'||slugs.has(post.slug))throw new Error(`重复的文章地址：${post.slug}`);slugs.add(post.slug);posts.push(post);}
 posts.sort((a,b)=>Number(b.pinned)-Number(a.pinned)||b.date.localeCompare(a.date)||a.slug.localeCompare(b.slug));
 // Generated pages are replaced as a whole, so removed posts do not survive publishing.
 const output=path.join(root,'dist/blog');await fs.rm(output,{recursive:true,force:true});await fs.mkdir(output,{recursive:true});
 await fs.writeFile(path.join(output,'index.html'),page(posts,null,site));
 await fs.mkdir(path.join(output,'about'));await fs.writeFile(path.join(output,'about/index.html'),page(posts,{slug:'about',title:'About',toc:[]},site));
 for(const p of posts){await fs.mkdir(path.join(output,p.slug));await fs.writeFile(path.join(output,p.slug,'index.html'),page(posts,p,site));}
 console.log(`已生成博客：${posts.length} 篇公开文章。草稿不会生成网页。`);return posts;
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===path.resolve(process.argv[1]))await build();
