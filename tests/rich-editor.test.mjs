import {test} from 'node:test';
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';

test('Milkdown converts Markdown shortcuts in place and round-trips rich blocks without losing content',async()=>{
 const dom=new JSDOM('<!doctype html><html><body><div id="editor"></div></body></html>',{url:'http://localhost/',pretendToBeVisual:true});
 const previous=new Map();const set=(key,value)=>{previous.set(key,Object.getOwnPropertyDescriptor(globalThis,key));Object.defineProperty(globalThis,key,{value,writable:true,configurable:true});};
 for(const key of ['window','document','navigator','Node','HTMLElement','SVGElement','Element','DocumentFragment','MutationObserver','DOMParser','DOMRect','HTMLInputElement','HTMLImageElement','File','Blob','Event','CustomEvent','KeyboardEvent','getComputedStyle'])set(key,typeof dom.window[key]==='function'&&key==='getComputedStyle'?dom.window[key].bind(dom.window):dom.window[key]);
 for(const name of ['addEventListener','removeEventListener','dispatchEvent','getSelection'])set(name,dom.window[name].bind(dom.window));set('innerHeight',768);set('innerWidth',1024);
 set('requestAnimationFrame',dom.window.requestAnimationFrame.bind(dom.window));set('cancelAnimationFrame',dom.window.cancelAnimationFrame.bind(dom.window));
 const observer=class{observe(){}unobserve(){}disconnect(){}};set('ResizeObserver',observer);set('IntersectionObserver',observer);dom.window.ResizeObserver=observer;dom.window.IntersectionObserver=observer;
 const rectangle=()=>({x:0,y:0,left:0,top:0,bottom:20,right:100,width:100,height:20,toJSON(){return this;}});dom.window.Range.prototype.getBoundingClientRect=rectangle;dom.window.Range.prototype.getClientRects=()=>[];
 let rich;
 try{
  const {createRichEditor}=await import('../tools/writer/rich-editor.js');const {editorViewCtx}=await import('@milkdown/kit/core');
  rich=await createRichEditor({root:document.getElementById('editor'),markdown:'',onUpload:async()=>'/draft-assets/writer-test.png'});
  const view=rich.editor.action(ctx=>ctx.get(editorViewCtx));
  // Feed actual ProseMirror text-input handlers, not an imitation of heading rules.
  for(const char of ['#',' ']){const {from,to}=view.state.selection;const handled=view.someProp('handleTextInput',handler=>handler(view,from,to,char));if(!handled)view.dispatch(view.state.tr.insertText(char,from,to));}
  assert.equal(view.state.doc.firstChild.type.name,'heading');assert.equal(view.state.doc.firstChild.attrs.level,1);view.dispatch(view.state.tr.insertText('直接显示的标题'));assert.match(rich.getMarkdown(),/^# 直接显示的标题/);assert.equal(document.querySelector('.ProseMirror h1').textContent,'直接显示的标题');
  const markdown='## 内容\n\n正文 **加粗** 和 [链接](https://example.com)。\n\n- [x] 已完成\n- [ ] 待办\n\n> 一段引用\n\n| 名称 | 内容 |\n| --- | --- |\n| 岛屿 | 海浪 |\n\n![船|0.75](/assets/blog/boat.jpg "照片说明")\n\n```js\nconst sea = 1;\n```\n';
  rich.replace(markdown);const saved=rich.getMarkdown();assert.match(saved,/\*\*加粗\*\*/);assert.match(saved,/\[链接\]\(https:\/\/example.com\)/);assert.match(saved,/\[x\] 已完成/);assert.match(saved,/海浪/);assert.match(saved,/船\|0.75/);assert.match(saved,/照片说明/);assert.match(saved,/const sea = 1/);assert.ok(document.querySelector('.ProseMirror table'));assert.ok(document.querySelector('.ProseMirror blockquote'));
  await rich.destroy();rich=await createRichEditor({root:document.getElementById('editor'),markdown:saved,onUpload:async()=>''});assert.equal(rich.getMarkdown(),saved);
  const formulas=String.raw`| Quantity | Formula |
| --- | --- |
| Sum | $a+b$ |
| Share | $\frac{a}{a+b}\times100\%$ |
| Ratio | $\frac{b}{h^2}$ |`;
  rich.replace('');
  const pasteView=rich.editor.action(ctx=>ctx.get(editorViewCtx));
  const event={clipboardData:{getData:type=>type==='text/plain'?formulas:'<pre>copied markdown</pre>'}};
  assert.ok(pasteView.someProp('handlePaste',handler=>handler(pasteView,event,null)));
  const mathDraft=rich.getMarkdown();
  rich.replace(mathDraft);
  assert.equal(document.querySelectorAll('.ProseMirror table .katex').length,3);
  const {parsePost}=await import('../scripts/build-blog.mjs');
  const post=parsePost('---\ntitle: Check\ndate: 2026-12-08\n---\n'+rich.getMarkdown(),'check.md');
  const article=new dom.window.DOMParser().parseFromString(post.html,'text/html');
  assert.equal(article.querySelectorAll('tbody tr').length,3);
  assert.equal(article.querySelectorAll('td math').length,3);
  assert.equal(article.querySelectorAll('td mfrac').length,2);
  assert.equal(article.querySelectorAll('td msup').length,1);
  assert.equal(article.querySelector('tr:nth-child(2) annotation').textContent,String.raw`\frac{a}{a+b}\times100\%`);
  rich.setReadonly(true);assert.equal(document.querySelector('.ProseMirror').getAttribute('contenteditable'),'false');
 }finally{if(rich)await rich.destroy();dom.window.close();for(const [key,descriptor] of previous){if(descriptor)Object.defineProperty(globalThis,key,descriptor);else delete globalThis[key];}}
});
