import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {parsePost,build,page} from '../scripts/build-blog.mjs';
const source=(extra='',body='## 标题\n正文 **加粗**')=>`---\ntitle: 测试文章\ndate: "2026-11-29"\nslug: test-post\n${extra}\n---\n${body}`;
test('Markdown supports headings, code, images and safe text',()=>{const p=parsePost(source('','## 标题\n**正文**\n![图片](/assets/blog/test.jpg)\n<script>alert(1)</script>\n[x](javascript:alert(1))'),'a.md');assert.match(p.html,/<strong>正文<\/strong>/);assert.match(p.html,/id="section-1"/);assert.match(p.html,/<img src="\/assets\/blog\/test.jpg"/);assert.doesNotMatch(p.html,/<script>|href="javascript:/);assert.equal(p.toc[0].title,'标题');});
test('Invalid dates, slugs and quoted draft flags fail clearly',()=>{assert.throws(()=>parsePost(source().replace('2026-11-29','2026-02-30'),'a.md'));assert.throws(()=>parsePost(source().replace('test-post','../secret'),'a.md'));assert.throws(()=>parsePost(source('draft: "false"'),'a.md'));});
test('Build excludes drafts, sorts dates and removes obsolete generated pages',async()=>{const root=await fs.mkdtemp(path.join(os.tmpdir(),'linus-blog-'));try{await fs.mkdir(path.join(root,'content/posts'),{recursive:true});await fs.writeFile(path.join(root,'content/posts/a.md'),source());await fs.writeFile(path.join(root,'content/posts/b.md'),source('draft: true').replace('test-post','draft-post'));await fs.writeFile(path.join(root,'content/posts/c.md'),source().replace('test-post','older-post').replace('2026-11-29','2026-10-20'));let posts=await build(root);assert.deepEqual(posts.map(p=>p.slug),['test-post','older-post']);await assert.rejects(fs.stat(path.join(root,'dist/blog/draft-post')));const html=await fs.readFile(path.join(root,'dist/blog/index.html'),'utf8');assert.match(html,/\/blog\/test-post\//);await fs.unlink(path.join(root,'content/posts/a.md'));await build(root);await assert.rejects(fs.stat(path.join(root,'dist/blog/test-post')));}finally{await fs.rm(root,{recursive:true,force:true});}});
test('Metadata cannot inject HTML and empty blog contains no invented posts',()=>{const p=parsePost(source().replace('测试文章','"<img src=x onerror=alert(1)>"'),'a.md');assert.doesNotMatch(page([p],p),/<img src=x onerror/);assert.match(page([]),/No posts yet/);});

test('Covers, image captions and sizes, tables and task lists survive rich-editor publishing',()=>{
 const p=parsePost(source('cover: /assets/blog/cover.jpg\ncoverAlt: 海边\ncoverPosition: 30','![船|0.75](/assets/blog/boat.jpg "船的说明")\n\n- [x] 已完成\n- [ ] 未完成\n\n| 地点 | 日期 |\n| --- | --- |\n| 海岛 | 今天 |'),'rich.md');
 assert.match(p.html,/width:75%/);assert.match(p.html,/alt="船"/);assert.match(p.html,/blog-image-caption">船的说明/);assert.match(p.html,/type="checkbox"/);assert.match(p.html,/checked/);assert.match(p.html,/<table>/);
 const html=page([p],p);assert.match(html,/class="blog-cover"/);assert.match(html,/object-position:50% 30%/);assert.match(html,new RegExp('name="linuslab-post" content="'+p.sourceHash+'"'));
 assert.throws(()=>parsePost(source('cover: javascript:alert(1)'),'bad.md'));assert.throws(()=>parsePost(source('cover: /assets/blog/a.jpg\ncoverPosition: .nan'),'bad.md'));
 const caption=parsePost(source('','![x](/assets/blog/a.jpg "<script>bad</script>")'),'caption.md');assert.doesNotMatch(caption.html,/<script>/);
});

test('Storeroom is separate from Blog lists, counts, categories, neighbours and search; old links still open the paper',async()=>{
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'linus-fragments-'));
 try{
  await fs.mkdir(path.join(root,'content/posts'),{recursive:true});
  await fs.writeFile(path.join(root,'content/posts/note.md'),source('category: Unfinished\nfragment: sketch','## 卡在哪里\n\n<script>bad()</script>'));
  await fs.writeFile(path.join(root,'content/posts/private.md'),source('category: Unfinished\ndraft: true','Private secret').replace('test-post','private-post'));
  await fs.writeFile(path.join(root,'content/posts/blog.md'),source().replace('test-post','regular-post'));
  await build(root);const feed=JSON.parse(await fs.readFile(path.join(root,'dist/storeroom/entries.json'),'utf8'));
  assert.equal(feed.length,1);assert.equal(feed[0].slug,'test-post');assert.equal(feed[0].fragment,'sketch');const index=await fs.readFile(path.join(root,'dist/blog/index.html'),'utf8');assert.doesNotMatch(index,/Storeroom|test-post|卡在哪里/);assert.match(index,/<strong>1<\/strong><span>Posts/);assert.match(index,/<strong>1<\/strong><span>Categories/);const article=await fs.readFile(path.join(root,'dist/blog/regular-post/index.html'),'utf8');assert.doesNotMatch(article,/test-post|Storeroom/);for(const base of ['blog','storeroom']){const entry=await fs.readFile(path.join(root,'dist',base,'test-post/index.html'),'utf8');assert.match(entry,/\/#storeroom\/object-sketch/);assert.match(entry,/name="linuslab-post"/);assert.doesNotMatch(entry,/blog-layout|blog-nav/);}assert.equal(await fs.readFile(path.join(root,'dist/blog/unfinished.json'),'utf8'),JSON.stringify(feed));assert.match(feed[0].html,/卡在哪里/);assert.doesNotMatch(feed[0].html,/<script>/);assert.doesNotMatch(JSON.stringify(feed),/Private secret|regular-post/);await fs.unlink(path.join(root,'content/posts/note.md'));await build(root);await assert.rejects(fs.stat(path.join(root,'dist/storeroom/test-post')));await assert.rejects(fs.stat(path.join(root,'dist/blog/test-post')));
 }finally{await fs.rm(root,{recursive:true,force:true});}
});

test('Paper assignment survives Markdown parsing and invalid assignments fail clearly',()=>{assert.equal(parsePost(source('fragment: question'),'a.md').fragment,'question');assert.throws(()=>parsePost(source('fragment: missing'),'a.md'),/fragment/);});

 test('Storeroom accepts month precision without relaxing Blog date validation',()=>{
  for(const category of ['Storeroom','Unfinished'])assert.equal(parsePost(source('category: '+category).replace('2026-11-29','2026-09'),'a.md').date,'2026-09');
  for(const date of ['2026-00','2026-13','2026-2','2026-02-30'])assert.throws(()=>parsePost(source('category: Storeroom').replace('2026-11-29',date),'a.md'));
  assert.throws(()=>parsePost(source().replace('2026-11-29','2026-09'),'a.md'));
 });

test('Writer line breaks render without enabling arbitrary HTML or changing code examples', () => {
  const body = ['## **标题** 与 `code`', '甲<br />乙', '', '<br>', '',
    '`<br />`', '', '```html', '<br />', '```', '', '<br onclick="bad()">'].join('\n');
  const post = parsePost(source('', body), 'breaks.md');
  assert.equal(post.toc[0].title, '标题 与 code');
  assert.match(post.html, /甲<br>\s*乙/);
  assert.match(post.html, /<p><br>\s*<\/p>/);
  assert.match(post.html, /<code>&lt;br \/&gt;<\/code>/);
  assert.match(post.html, /<pre><code class="language-html">&lt;br \/&gt;/);
  assert.doesNotMatch(post.html, /<br onclick/);
});

test('Chinese emphasis adjacent to punctuation renders while escaped asterisks stay literal', () => {
  const post = parsePost(source('', String.raw`语言的**概念化方式。**同一个事件，保留\*\*星号\*\*。`), 'chinese.md');
  assert.match(post.html, /语言的<strong>概念化方式。<\/strong>同一个事件，保留\*\*星号\*\*。/);
});
