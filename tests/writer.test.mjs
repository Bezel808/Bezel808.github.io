import {test} from 'node:test';
import http from 'node:http';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {createWriter} from '../scripts/writer.mjs';
import {build} from '../scripts/build-blog.mjs';
const exec=promisify(execFile),project=path.resolve(import.meta.dirname,'..');
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jQ1sAAAAASUVORK5CYII=','base64');
async function fixture(t,{git=false,pushFailure=false,verifyOK=true,workflowFailures=0}={}){
 const temp=await fs.mkdtemp(path.join(os.tmpdir(),'linus-writer-')),root=path.join(temp,'site'),remote=path.join(temp,'remote.git');
 await fs.mkdir(path.join(root,'content/posts'),{recursive:true});await fs.mkdir(path.join(root,'dist/assets/blog'),{recursive:true});await fs.writeFile(path.join(root,'content/posts/.gitkeep'),'');await fs.copyFile(path.join(project,'content/site.json'),path.join(root,'content/site.json'));await fs.copyFile(path.join(project,'dist/blog.css'),path.join(root,'dist/blog.css'));await fs.mkdir(path.join(root,'tools'),{recursive:true});await fs.cp(path.join(project,'tools/writer'),path.join(root,'tools/writer'),{recursive:true});await fs.writeFile(path.join(root,'.gitignore'),'.writer/\ndist/blog/\ndist/storeroom/\n');
 const command=async(args,cwd=root)=>(await exec('git',args,{cwd})).stdout.trim();
 if(git){await command(['init','--bare',remote],temp);await command(['init','-b','main']);await command(['config','user.name','Writer Test']);await command(['config','user.email','writer@example.test']);await command(['add','.']);await command(['commit','-m','Initial site']);await command(['remote','add','origin',remote]);await command(['push','-u','origin','main']);}
 await fs.cp(path.join(project,'.writer/ui'),path.join(root,'.writer/ui'),{recursive:true});
 let failPush=pushFailure;const verified=[];const workflow={attempt:1,reruns:0,staleReads:0,failures:workflowFailures};
 const run=async(cmd,args,cwd)=>{if(cmd==='gh'){if(args[0]==='auth')return 'ok';if(args[1]==='rerun'){workflow.attempt++;workflow.reruns++;workflow.staleReads=2;return '';}if(args[1]==='view'){const attempt=workflow.staleReads-->0?workflow.attempt-1:workflow.attempt;return JSON.stringify({attempt,status:'completed',conclusion:attempt<=workflow.failures?'failure':'success'});}return JSON.stringify([{databaseId:123,status:'completed',conclusion:workflow.attempt<=workflow.failures?'failure':'success'}]);}if(args.join(' ')==='remote get-url origin')return 'https://github.com/Bezel808/Bezel808.github.io.git';if(args[0]==='push'&&failPush){failPush=false;throw new Error('测试网络中断');}return command(args,cwd);};
 const writer=await createWriter({root,port:0,run,pollMs:1,deployTimeout:500,verifyPublished:async input=>{verified.push(input);return verifyOK;}});t.after(async()=>{await writer.close();await fs.rm(temp,{recursive:true,force:true});});
 const base=writer.access.origin;let cookie='';
 async function request(route,payload,{headers={},raw=false}={}){const response=await fetch(base+route,{method:payload===undefined?'GET':'POST',headers:{Cookie:cookie,...(payload===undefined?{}:{Origin:base,'Content-Type':raw?'application/octet-stream':'application/json'}),...headers},body:payload===undefined?undefined:raw?payload:JSON.stringify(payload)});return response;}
 const login=await request('/api/session',{token:writer.access.token});cookie=login.headers.get('set-cookie').split(';')[0];
 const api=async(route,payload,options)=>{const response=await request('/api/'+route,payload,options);const data=await response.json();assert.equal(response.status<400,true,JSON.stringify(data));return data;};
 async function waitJob(job){for(let i=0;i<200;i++){const status=await api('jobs?id='+job.id);if(['published','submitted','error'].includes(status.status))return status;await new Promise(resolve=>setTimeout(resolve,20));}throw new Error('Job did not finish');}
 return {root,remote,base,writer,request,api,command,waitJob,verified,workflow};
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
  replaceChildren(...children){this.children=children;}append(...children){this.children.push(...children);}setAttribute(name,value){this[name]=value;}getAttribute(name){return this[name]??null;}removeAttribute(name){delete this[name];}addEventListener(name,fn){this.listeners[name]=fn;}focus(){}setRangeText(text,start,end){this.value=this.value.slice(0,start)+text+this.value.slice(end);this.selectionStart=this.selectionEnd=start+text.length;}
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
 // Switching to Travelog flushes the newest Blog text without destroying either editor.
 activeEditor.edit('切换前正在写的文字');const originalEditor=activeEditor;
 await element('travel-editor-link').onclick();
 assert.equal(element('blog-panel').hidden,true);assert.equal(element('travel-panel').hidden,false);
 assert.equal(element('travel-frame').src,'/travel?embedded=1');
 assert.equal((await f.api('documents')).some(doc=>doc.body==='切换前正在写的文字'),true);
 const frame=element('travel-frame');let frameReloads=0;Object.defineProperty(frame,'src',{get:()=>'/travel?embedded=1',set:()=>frameReloads++});
 await element('blog-editor-link').onclick();assert.equal(element('blog-panel').hidden,false);
 assert.equal(activeEditor,originalEditor);assert.equal(activeEditor.getMarkdown(),'切换前正在写的文字');
 await element('travel-editor-link').onclick();assert.equal(frameReloads,0);
 assert.equal(element('public-content-link').href,'https://bezel808.github.io/#atlas');
 await element('storeroom-editor-link').onclick();assert.equal(element('documents').children.length,0);assert.equal(element('workspace').hidden,true);assert.equal(element('new').hidden,true);assert.equal(element('new-fragment').hidden,false);await element('new-fragment').onclick();assert.equal(element('category').value,'Storeroom');assert.equal(element('fragment').value,'envelope');assert.equal(element('date').type,'month');assert.match(element('date').value,/^\d{4}-\d{2}$/);assert.equal(element('optional-body').open,false);element('fragment').value='question';activeEditor.edit('留在问题纸片里的话');await element('save').onclick();assert.equal((await f.api('documents')).find(d=>d.category==='Storeroom').fragment,'question');assert.equal((await f.api('documents')).filter(d=>d.category==='Storeroom').length,1);
 assert.equal(element('documents').children.length,1);assert.equal(element('category-field').hidden,true);
 element('title').value='只属于纸件';activeEditor.edit('切换时自动保存的短记');
 await element('blog-editor-link').onclick();assert.equal(element('documents').children.length,2);assert.equal(element('new-fragment').hidden,true);assert.equal(element('category-field').hidden,false);assert.equal(element('category').value,'Notes');
 await element('storeroom-editor-link').onclick();assert.equal(element('documents').children.length,1);assert.equal(element('title').value,'只属于纸件');assert.equal(activeEditor.getMarkdown(),'切换时自动保存的短记');assert.equal(element('public-content-link').href,'https://bezel808.github.io/#storeroom');


});

test('An uploaded article is not reported live until its public page is verified',async t=>{
 const f=await fixture(t,{git:true,verifyOK:false});let doc=await f.api('new',{});doc=await f.api('save',{...doc,title:'等待公开页面',body:'文字'});
 const result=await f.waitJob(await f.api('publish',{id:doc.id,revision:doc.revision}));assert.equal(result.status,'submitted');assert.match(result.message,/还未确认/);assert.equal(f.verified.length,1);
});

test('A failed deployment really reruns and ignores stale results from the previous attempt',async t=>{
 const f=await fixture(t,{git:true,workflowFailures:1});let doc=await f.api('new',{});doc=await f.api('save',{...doc,title:'自动恢复发布',body:'新内容'});
 const result=await f.waitJob(await f.api('publish',{id:doc.id,revision:doc.revision}));assert.equal(result.status,'published',result.message);assert.equal(f.workflow.reruns,1);assert.equal(f.verified.length,1);
 const latest=(await f.api('documents'))[0];assert.equal(latest.publicationStatus,'published');assert.equal(latest.hasChanges,false);
});
test('Retrying identical content after failed deployment retries GitHub, without creating another article commit',async t=>{
 const f=await fixture(t,{git:true,workflowFailures:2});let doc=await f.api('new',{});doc=await f.api('save',{...doc,title:'重新发布原内容',body:'无需改文字就能重试'});
 let result=await f.waitJob(await f.api('publish',{id:doc.id,revision:doc.revision}));assert.equal(result.status,'error');doc=(await f.api('documents'))[0];assert.equal(doc.publicationStatus,'failed');assert.equal(doc.published,false);assert.equal(doc.hasChanges,true);assert.equal(doc.publishedAt,undefined);
 const before=await f.command(['--git-dir',f.remote,'rev-parse','main']);result=await f.waitJob(await f.api('publish',{id:doc.id,revision:doc.revision}));assert.equal(result.status,'published',result.message);assert.equal(f.workflow.reruns,2);assert.equal(await f.command(['--git-dir',f.remote,'rev-parse','main']),before);
});
test('The Pages workflow waits for eventual artifact visibility before deploying',async()=>{
 const {parse}=await import('yaml');const yaml=parse(await fs.readFile(path.join(project,'.github/workflows/pages.yml'),'utf8'));const steps=yaml.jobs.deploy.steps;const waitIndex=steps.findIndex(step=>step.name==='Wait until uploaded website is visible');assert.ok(waitIndex>steps.findIndex(step=>step.uses?.startsWith('actions/upload-pages-artifact')));assert.ok(waitIndex<steps.findIndex(step=>step.name==='Publish'));assert.equal(yaml.permissions.actions,'read');
 const execute=Object.getPrototypeOf(async()=>{}).constructor;let requests=0,waits=0;await new execute('github','context','core','setTimeout',steps[waitIndex].with.script)({rest:{actions:{listWorkflowRunArtifacts:async()=>({data:{artifacts:++requests===1?[]:[{name:'github-pages',expired:false}]}})}}},{repo:{owner:'test',repo:'site'},runId:1},{info(){}},resolve=>{waits++;resolve();});assert.equal(requests,2);assert.equal(waits,1);
});

test('A failed update keeps the previous live timestamp and remains marked as unpublished changes',async t=>{
 const f=await fixture(t,{git:true});let doc=await f.api('new',{});doc=await f.api('save',{...doc,title:'已发布的文章',body:'第一版'});
 assert.equal((await f.waitJob(await f.api('publish',{id:doc.id,revision:doc.revision}))).status,'published');doc=(await f.api('documents'))[0];const previous=doc.publishedAt;
 f.workflow.failures=2;doc=await f.api('save',{...doc,body:'第二版'});assert.equal((await f.waitJob(await f.api('publish',{id:doc.id,revision:doc.revision}))).status,'error');
 doc=(await f.api('documents'))[0];assert.equal(doc.published,true);assert.equal(doc.publishedAt,previous);assert.equal(doc.publicationStatus,'failed');assert.equal(doc.hasChanges,true);assert.equal(doc.body,'第二版');
});

test('Travel records are private until published; updates use one file and reject stale or mismatched regions',async t=>{
 const f=await fixture(t,{git:true});
 await fs.mkdir(path.join(f.root,'dist/content'),{recursive:true});await fs.writeFile(path.join(f.root,'dist/content/travel.json'),JSON.stringify({title:'Travelog',entries:[],visits:[],map:{pins:[],routes:[]}}));
 await fs.mkdir(path.join(f.root,'dist/assets/map/adm1'),{recursive:true});
 await fs.writeFile(path.join(f.root,'dist/assets/map/world.geojson'),JSON.stringify({features:[{properties:{id:'CHN',name:'China'}}]}));
 await fs.writeFile(path.join(f.root,'dist/assets/map/adm1/CHN.geojson'),JSON.stringify({features:[{properties:{id:'CN-HB',name:'Hubei'}}]}));
 await f.command(['add','dist']);await f.command(['commit','-m','Map fixture']);await f.command(['push','origin','main']);
 assert.equal((await fetch(f.base+'/api/travel')).status,401);
 let draft=await f.api('travel');const visit={id:'trip-a',date:'2026-11-30T16:00',country:'CHN',region:'CN-HB',lat:30.5,lon:114.3,comment:'River walk'};
 assert.equal((await f.request('/api/travel',{revision:0,visits:[{...visit,region:'USA-CA'}]})).status,400);
 draft=await f.api('travel',{revision:draft.revision,visits:[visit]});assert.equal(draft.data.visits[0].regionName,'Hubei');
 assert.equal((await f.request('/api/travel',{revision:0,visits:[]})).status,409);
 assert.equal(JSON.parse(await fs.readFile(path.join(f.root,'dist/content/travel.json'))).visits.length,0);
 let result=await f.waitJob(await f.api('travel/publish',{revision:draft.revision}));assert.equal(result.status,'published',result.message);assert.equal(f.verified[0].kind,'travel');
 let remote=JSON.parse(await f.command(['--git-dir',f.remote,'show','main:dist/content/travel.json']));assert.equal(remote.visits[0].comment,'River walk');
 draft=await f.api('travel');assert.equal(draft.hasChanges,false);draft=await f.api('travel',{revision:draft.revision,visits:[{...draft.data.visits[0],comment:'Updated note'}]});
 result=await f.waitJob(await f.api('travel/publish',{revision:draft.revision}));assert.equal(result.status,'published',result.message);
 remote=JSON.parse(await f.command(['--git-dir',f.remote,'show','main:dist/content/travel.json']));assert.equal(remote.visits.length,1);assert.equal(remote.visits[0].comment,'Updated note');
 const files=await f.command(['--git-dir',f.remote,'diff-tree','--no-commit-id','--name-only','-r','main']);assert.equal(files,'dist/content/travel.json');
});

test('Publishing and updating an Unfinished item preserves its paper assignment and safe body',async t=>{
 const f=await fixture(t,{git:true});let doc=await f.api('new',{});
 doc=await f.api('save',{...doc,title:'草图的说明',category:'Unfinished',fragment:'sketch',body:'第一版正文'});
 let result=await f.waitJob(await f.api('publish',{id:doc.id,revision:doc.revision}));assert.equal(result.status,'published',result.message);
 await build(f.root);let feed=JSON.parse(await fs.readFile(path.join(f.root,'dist/blog/unfinished.json'),'utf8'));assert.equal(feed[0].fragment,'sketch');
 doc=(await f.api('documents')).find(d=>d.id===doc.id);assert.equal(doc.fragment,'sketch');
 doc=await f.api('save',{...doc,fragment:'letter',body:'修改后的正文'});
 result=await f.waitJob(await f.api('publish',{id:doc.id,revision:doc.revision}));assert.equal(result.status,'published',result.message);
 await build(f.root);feed=JSON.parse(await fs.readFile(path.join(f.root,'dist/blog/unfinished.json'),'utf8'));assert.equal(feed.length,1);assert.equal(feed[0].fragment,'letter');assert.match(feed[0].html,/修改后的正文/);
});

test('Monthly title-only milestones publish and update without losing month precision',async t=>{
 const f=await fixture(t,{git:true});let doc=await f.api('new',{});
 doc=await f.api('save',{...doc,title:'放下一个计划。',date:'2026-09',category:'Storeroom',fragment:'sketch',body:''});
 let job=await f.waitJob(await f.api('publish',{id:doc.id,revision:doc.revision}));assert.equal(job.status,'published',job.message);
 doc=(await f.api('documents')).find(d=>d.id===doc.id);assert.equal(doc.date,'2026-09');assert.equal(doc.body.trim(),'');
 doc=await f.api('save',{...doc,title:'放下计划，留下草图。'});
 job=await f.waitJob(await f.api('publish',{id:doc.id,revision:doc.revision}));assert.equal(job.status,'published',job.message);
 await build(f.root);const feed=JSON.parse(await fs.readFile(path.join(f.root,'dist/blog/unfinished.json'),'utf8'));
 assert.equal(feed.length,1);assert.equal(feed[0].date,'2026-09');assert.equal(feed[0].title,'放下计划，留下草图。');assert.equal(feed[0].fragment,'sketch');assert.equal(feed[0].html.trim(),'');
});

test('Uploading a large photo keeps the original private and publishes only its smaller web copy',async t=>{
 const {default:sharp}=await import('sharp');const {createHash}=await import('node:crypto');
 const width=2600,height=800,pixels=Buffer.alloc(width*height*3);
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){const i=(y*width+x)*3;pixels[i]=x%256;pixels[i+1]=y%256;pixels[i+2]=(x+y)%256;}
 const original=await sharp(pixels,{raw:{width,height,channels:3}}).jpeg({quality:100,chromaSubsampling:'4:4:4'}).toBuffer();
 const originalName='writer-'+createHash('sha256').update(original).digest('hex').slice(0,32)+'.jpg';
 const f=await fixture(t,{git:true}),image=await f.api('image',original,{raw:true});
 assert.equal(image.optimized,true);assert.ok(image.bytes<image.originalBytes*.9);assert.match(image.url,/\.webp$/);
 assert.deepEqual(await fs.readFile(path.join(f.root,'.writer/images',originalName)),original);
 let doc=await f.api('new',{});doc=await f.api('save',{...doc,title:'Optimized photo',body:`![photo](${image.url})`});
 const job=await f.waitJob(await f.api('publish',{id:doc.id,revision:doc.revision}));assert.equal(job.status,'published',job.message);
 const files=await f.command(['--git-dir',f.remote,'ls-tree','-r','--name-only','main']);
 assert.ok(files.includes('dist/assets/blog/'+image.url.split('/').at(-1)));assert.ok(!files.includes(originalName));
});


test('Storeroom creation and publishing preserve month, paper assignment and separate share URL',async t=>{
 const f=await fixture(t,{git:true});let doc=await f.api('new',{kind:'storeroom'});
 assert.equal(doc.category,'Storeroom');assert.equal(doc.fragment,'envelope');assert.match(doc.date,/^\d{4}-\d{2}$/);
 doc=await f.api('save',{...doc,title:'决定放下',date:'2026-09',fragment:'sketch',body:''});
 const result=await f.waitJob(await f.api('publish',{id:doc.id,revision:doc.revision}));assert.equal(result.status,'published',result.message);assert.equal(result.url,'https://bezel808.github.io/storeroom/'+doc.slug+'/');assert.equal(f.verified[0].url,result.url);assert.match(result.message,/Blog 不会收录/);
 const raw=await f.command(['--git-dir',f.remote,'show','main:content/posts/'+doc.slug+'.md']);assert.match(raw,/category: Storeroom/);assert.match(raw,/fragment: sketch/);assert.match(raw,/2026-09/);
 const log=await f.command(['--git-dir',f.remote,'log','-1','--format=%s','main']);assert.match(log,/发布Storeroom 记录：决定放下/);
 await build(f.root);assert.doesNotMatch(await fs.readFile(path.join(f.root,'dist/blog/index.html'),'utf8'),/决定放下/);const entries=JSON.parse(await fs.readFile(path.join(f.root,'dist/storeroom/entries.json'),'utf8'));assert.equal(entries[0].title,'决定放下');
});
