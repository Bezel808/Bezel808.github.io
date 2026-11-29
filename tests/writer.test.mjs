import {test} from 'node:test';
import http from 'node:http';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {createWriter} from '../scripts/writer.mjs';
const exec=promisify(execFile),project=path.resolve(import.meta.dirname,'..');
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jQ1sAAAAASUVORK5CYII=','base64');
async function fixture(t,{git=false,pushFailure=false,verifyOK=true}={}){
 const temp=await fs.mkdtemp(path.join(os.tmpdir(),'linus-writer-')),root=path.join(temp,'site'),remote=path.join(temp,'remote.git');
 await fs.mkdir(path.join(root,'content/posts'),{recursive:true});await fs.mkdir(path.join(root,'dist/assets/blog'),{recursive:true});await fs.writeFile(path.join(root,'content/posts/.gitkeep'),'');await fs.copyFile(path.join(project,'content/site.json'),path.join(root,'content/site.json'));await fs.copyFile(path.join(project,'dist/blog.css'),path.join(root,'dist/blog.css'));await fs.mkdir(path.join(root,'tools'),{recursive:true});await fs.cp(path.join(project,'tools/writer'),path.join(root,'tools/writer'),{recursive:true});await fs.writeFile(path.join(root,'.gitignore'),'.writer/\ndist/blog/\n');
 const command=async(args,cwd=root)=>(await exec('git',args,{cwd})).stdout.trim();
 if(git){await command(['init','--bare',remote],temp);await command(['init','-b','main']);await command(['config','user.name','Writer Test']);await command(['config','user.email','writer@example.test']);await command(['add','.']);await command(['commit','-m','Initial site']);await command(['remote','add','origin',remote]);await command(['push','-u','origin','main']);}
 await fs.cp(path.join(project,'.writer/ui'),path.join(root,'.writer/ui'),{recursive:true});
 let failPush=pushFailure;const verified=[];
 const run=async(cmd,args,cwd)=>{if(cmd==='gh'){if(args[0]==='auth')return 'ok';return JSON.stringify([{databaseId:123,status:'completed',conclusion:'success'}]);}if(args.join(' ')==='remote get-url origin')return 'https://github.com/Bezel808/Bezel808.github.io.git';if(args[0]==='push'&&failPush){failPush=false;throw new Error('测试网络中断');}return command(args,cwd);};
 const writer=await createWriter({root,port:0,run,pollMs:1,deployTimeout:500,verifyPublished:async input=>{verified.push(input);return verifyOK;}});t.after(async()=>{await writer.close();await fs.rm(temp,{recursive:true,force:true});});
 const base=writer.access.origin;let cookie='';
 async function request(route,payload,{headers={},raw=false}={}){const response=await fetch(base+route,{method:payload===undefined?'GET':'POST',headers:{Cookie:cookie,...(payload===undefined?{}:{Origin:base,'Content-Type':raw?'application/octet-stream':'application/json'}),...headers},body:payload===undefined?undefined:raw?payload:JSON.stringify(payload)});return response;}
 const login=await request('/api/session',{token:writer.access.token});cookie=login.headers.get('set-cookie').split(';')[0];
 const api=async(route,payload,options)=>{const response=await request('/api/'+route,payload,options);const data=await response.json();assert.equal(response.status<400,true,JSON.stringify(data));return data;};
 async function waitJob(job){for(let i=0;i<200;i++){const status=await api('jobs?id='+job.id);if(['published','submitted','error'].includes(status.status))return status;await new Promise(resolve=>setTimeout(resolve,20));}throw new Error('Job did not finish');}
 return {root,remote,base,writer,request,api,command,waitJob,verified};
}
test('Writer is loopback only; rejects unauthenticated, cross-origin and forged Host access',async t=>{
 const f=await fixture(t);assert.equal(f.writer.server.address().address,'127.0.0.1');
 assert.equal((await fetch(f.base+'/api/documents')).status,401);
 assert.equal((await f.request('/api/new',{}, {headers:{Origin:'https://evil.example'}})).status,403);
 const forged=await new Promise((resolve,reject)=>{const req=http.get(f.base+'/api/documents',{headers:{Host:'evil.example'}},res=>{res.resume();resolve(res.statusCode);});req.on('error',reject);});assert.equal(forged,403);
 assert.equal((await f.request('/api/session',{token:'wrong'})).status,401);
 assert.equal((await f.request('/api/new',{}, {headers:{Origin:''}})).status,403);
 assert.equal((await f.request('/writer.js')).status,200);
 await fs.writeFile(path.join(f.root,'private.txt'),'secret');await fs.symlink(path.join(f.root,'private.txt'),path.join(f.root,'dist/assets/leak.txt'));
 assert.equal((await f.request('/assets/leak.txt')).status,403);
});
test('Draft autosave survives reopening; stale saves cannot overwrite newer text; preview uses actual blog styling safely',async t=>{
 const f=await fixture(t);const doc=await f.api('new',{});doc.title='第一篇';doc.body='## 测试\n\n**你好**\n\n<script>alert(1)</script>';
 const saved=await f.api('save',doc);assert.equal(saved.revision,1);assert.equal((await f.api('documents'))[0].body,doc.body);
 assert.equal((await f.request('/api/save',{...doc,body:'stale'})).status,409);
 assert.equal((await f.request('/api/save',{...saved,id:'../secret'})).status,400);
 const preview=await f.api('preview',saved);assert.match(preview.html,/blog.css\?v=/);assert.match(preview.html,/<strong>你好<\/strong>/);assert.doesNotMatch(preview.html,/<script[ >]/);
 const images=await f.api('image',png,{raw:true});assert.match(images.url,/^\/draft-assets\/writer-/);assert.equal((await f.request(images.url)).status,200);assert.equal((await fetch(f.base+images.url)).status,401);
 assert.equal((await f.request('/api/image',Buffer.from('<svg onload="alert(1)"/>'),{raw:true})).status,400);
 assert.equal((await fs.readdir(path.join(f.root,'content/posts'))).length,1);
 const reopened=await createWriter({root:f.root,port:0});t.after(()=>reopened.close());const auth=await fetch(reopened.access.origin+'/api/session',{method:'POST',headers:{Origin:reopened.access.origin,'Content-Type':'application/json'},body:JSON.stringify({token:reopened.access.token})});const docs=await(await fetch(reopened.access.origin+'/api/documents',{headers:{Cookie:auth.headers.get('set-cookie').split(';')[0]}})).json();assert.equal(docs[0].body,doc.body);
});
test('Publishing commits only selected article and referenced images, preserves unrelated local changes and private drafts',async t=>{
 const f=await fixture(t,{git:true});let selected=await f.api('new',{});const privateDoc=await f.api('new',{});await f.api('save',{...privateDoc,title:'不要公开',body:'private secret'});
 const image=await f.api('image',png,{raw:true});const unused=await f.api('image',Buffer.concat([png,Buffer.from('unused')]),{raw:true});
 const cover=await f.api('image',Buffer.concat([png,Buffer.from('cover')]),{raw:true});
 selected=await f.api('save',{...selected,title:'准备发布',cover:cover.url,coverAlt:'旅行封面',coverPosition:30,body:'## 正文\n![一张图片]('+image.url+')'});
 await fs.writeFile(path.join(f.root,'dist/blog.css'),'UNRELATED LOCAL STYLE');
 const job=await f.api('publish',{id:selected.id,revision:selected.revision});const result=await f.waitJob(job);assert.equal(result.status,'published',result.message);assert.equal(f.verified.length,1);assert.match(f.verified[0].sourceHash,/^[a-f0-9]{64}$/);
 const names=await f.command(['--git-dir',f.remote,'ls-tree','-r','--name-only','main']);assert.match(names,new RegExp('content/posts/'+selected.slug+'.md'));assert.doesNotMatch(names,/\.writer|private secret/);assert.equal(names.includes(unused.url.split('/').at(-1)),false);
 const post=await f.command(['--git-dir',f.remote,'show','main:content/posts/'+selected.slug+'.md']);assert.match(post,/\/assets\/blog\/writer-/);assert.doesNotMatch(post,/draft-assets/);assert.match(post,/cover: \/assets\/blog\/writer-/);assert.match(post,/coverPosition: 30/);
 assert.equal(await fs.readFile(path.join(f.root,'dist/blog.css'),'utf8'),'UNRELATED LOCAL STYLE');
 assert.equal((await f.api('documents')).find(doc=>doc.id===privateDoc.id).body,'private secret');
 const log=await f.command(['--git-dir',f.remote,'log','--format=%s','-2','main']);assert.match(log,/发布博客文章：准备发布/);assert.match(log,/添加「准备发布」的配图/);
 // Retry after a completed submission is idempotent, not a duplicate slug failure.
 const latest=(await f.api('documents')).find(doc=>doc.id===selected.id);assert.equal(latest.published,true);const second=await f.waitJob(await f.api('publish',{id:latest.id,revision:latest.revision}));assert.equal(second.status,'published',second.message);
});
test('Failed uploads keep drafts, can retry, and later editing an existing article updates the same URL',async t=>{
 const f=await fixture(t,{git:true,pushFailure:true});let doc=await f.api('new',{});doc=await f.api('save',{...doc,title:'失败后仍在',body:'正文'});
 let result=await f.waitJob(await f.api('publish',{id:doc.id,revision:doc.revision}));assert.equal(result.status,'error');assert.match(result.message,/网络中断/);assert.equal((await f.api('documents'))[0].body,'正文');
 result=await f.waitJob(await f.api('publish',{id:doc.id,revision:doc.revision}));assert.equal(result.status,'published',result.message);
 doc=(await f.api('documents')).find(p=>p.id===doc.id);assert.equal(doc.published,true);assert.equal((await f.request('/api/save',{...doc,slug:'renamed'})).status,400);
 doc=await f.api('save',{...doc,body:'更新正文'});result=await f.waitJob(await f.api('publish',{id:doc.id,revision:doc.revision}));assert.equal(result.status,'published',result.message);
 const post=await f.command(['--git-dir',f.remote,'show','main:content/posts/'+doc.slug+'.md']);assert.match(post,/更新正文/);
});

test('Writing UI saves the newest text even when a previous autosave is still in flight',async t=>{
 const {default:vm}=await import('node:vm');const f=await fixture(t);const elements=new Map(),timers=new Set(),storage=new Map();let browserCookie='',blockNextSave=false,releaseSave,saveStarted;
 class Element{
  constructor(){this.value='';this.checked=false;this.disabled=false;this.hidden=false;this.textContent='';this.children=[];this.listeners={};this.dataset={};this.style={};this.classList={toggle(){},add(){},remove(){}};this.contentDocument={documentElement:{scrollTop:0}};this.contentWindow={scrollTo(){}};}
  replaceChildren(...children){this.children=children;}append(...children){this.children.push(...children);}setAttribute(name,value){this[name]=value;}removeAttribute(name){delete this[name];}addEventListener(name,fn){this.listeners[name]=fn;}focus(){}setRangeText(text,start,end){this.value=this.value.slice(0,start)+text+this.value.slice(end);this.selectionStart=this.selectionEnd=start+text.length;}
 }
 const element=id=>{if(!elements.has(id))elements.set(id,new Element());return elements.get(id);};
 element('form').elements=['title','date','category','slug','summary','pinned','body'].map(element);
 const window={addEventListener(){}};const document={getElementById:element,createElement:()=>new Element(),createTextNode:text=>({textContent:text}),querySelectorAll:()=>[],addEventListener(){},body:new Element()};
 const fetchBrowser=async(route,options={})=>{if(route==='/api/save'&&blockNextSave){blockNextSave=false;saveStarted();await new Promise(resolve=>releaseSave=resolve);}const response=await fetch(f.base+route,{...options,headers:{Cookie:browserCookie,...(options.method?{Origin:f.base}:{}),...options.headers}});if(response.headers.get('set-cookie'))browserCookie=response.headers.get('set-cookie').split(';')[0];return response;};
 let activeEditor;
 const createRichEditor=async({markdown,onChange})=>{let value=markdown;return activeEditor={getMarkdown:()=>value,setReadonly(){},destroy:async()=>{},edit(text){value=text;onChange();}};};
 const context=vm.createContext({createRichEditor,document,window,location:{hash:'#'+f.writer.access.token},history:{replaceState(){}},localStorage:{getItem:key=>storage.get(key)??null,setItem:(key,value)=>storage.set(key,value),removeItem:key=>storage.delete(key)},fetch:fetchBrowser,setTimeout:(fn,ms)=>{const timer=setTimeout(fn,ms);timers.add(timer);return timer;},clearTimeout,console,URL});
 t.after(()=>{for(const timer of timers)clearTimeout(timer);});
 const script=await fs.readFile(path.join(project,'tools/writer/writer.js'),'utf8');vm.runInContext(script.replace(/^import .*;$/gm,''),context);
 for(let i=0;i<100&&element('save-status').textContent!=='私人写作后台 · 仅本机';i++)await new Promise(resolve=>setTimeout(resolve,10));
 assert.equal(element('save-status').textContent,'私人写作后台 · 仅本机');await element('new').onclick();assert.equal(element('workspace').hidden,false);
 element('title').value='实时写作';activeEditor.edit('第一段');
 const started=new Promise(resolve=>saveStarted=resolve);blockNextSave=true;const save=element('save').onclick();await started;
 activeEditor.edit('第一段\n\n继续写的第二段');releaseSave();await save;
 const docs=await f.api('documents');assert.equal(docs[0].body,'第一段\n\n继续写的第二段');assert.equal(storage.size,0);assert.equal(element('save-status').textContent,'已自动保存到本机');
 await element('new').onclick();assert.equal((await f.api('documents')).length,2);assert.equal(activeEditor.getMarkdown(),'');
});

test('An uploaded article is not reported live until its public page is verified',async t=>{
 const f=await fixture(t,{git:true,verifyOK:false});let doc=await f.api('new',{});doc=await f.api('save',{...doc,title:'等待公开页面',body:'文字'});
 const result=await f.waitJob(await f.api('publish',{id:doc.id,revision:doc.revision}));assert.equal(result.status,'submitted');assert.match(result.message,/还未确认/);assert.equal(f.verified.length,1);
});
