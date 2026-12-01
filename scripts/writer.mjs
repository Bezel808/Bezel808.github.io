import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {randomBytes,randomUUID,createHash,timingSafeEqual} from 'node:crypto';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {parse,stringify} from 'yaml';
import {parsePost,page,isStoreroom,contentPath} from './build-blog.mjs';
import {buildWriter,writerVersion} from './build-writer.mjs';
import {optimizeImage} from './optimize-images.mjs';
import {normalizeTravel,normalizeVisits} from '../dist/travel-data.js';

const execute=promisify(execFile);
const project=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const slugPattern=/^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const assetPattern=/^writer-[a-f0-9]{32}\.(?:png|jpg|gif|webp)$/;
const hash=value=>createHash('sha256').update(value).digest('hex');
const fail=(message,status=400)=>Object.assign(new Error(message),{status});
const exists=async file=>{try{await fs.access(file);return true;}catch{return false;}};
const equal=(a,b)=>typeof a==='string'&&typeof b==='string'&&a.length===b.length&&timingSafeEqual(Buffer.from(a),Buffer.from(b));
async function atomic(file,data){await fs.mkdir(path.dirname(file),{recursive:true,mode:0o700});const temp=file+'.'+randomUUID()+'.tmp';await fs.writeFile(temp,data,{mode:0o600});await fs.rename(temp,file);}
function fields(input){
 const pick=(key,max,fallback='')=>{const value=input[key]??fallback;if(typeof value!=='string'||value.length>max)throw fail('文章内容过长或格式不正确。');return value;};
 const doc={title:pick('title',300),date:pick('date',10),slug:pick('slug',100),category:pick('category',100,'Notes'),fragment:pick('fragment',30),summary:pick('summary',2000),body:pick('body',1000000),pinned:input.pinned===true,updated:pick('updated',10),cover:pick('cover',1000),coverAlt:pick('coverAlt',300),coverPosition:Number(input.coverPosition??50)};
 if(!slugPattern.test(doc.slug)||doc.slug==='about')throw fail('文章地址请使用英文小写、数字和短横线，且不能是 about。');
 if(doc.updated&&!/^\d{4}-\d{2}-\d{2}$/.test(doc.updated))throw fail('更新日期格式不正确。');
 parsePost(source({...doc,title:doc.title.trim()||'未命名文章'}),'draft.md');return doc;
}
export function source(doc){const {title,date,slug,category,fragment,summary,pinned,updated,body,cover,coverAlt,coverPosition}=doc;return '---\n'+stringify({title,date,slug,category,summary,pinned,...(fragment?{fragment}:{}),...(cover?{cover,coverAlt,coverPosition}:{}),...(updated?{updated}:{}),draft:false})+'---\n\n'+body;}
export function imageExtension(buffer){
 if(buffer.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])))return 'png';
 if(buffer[0]===255&&buffer[1]===216&&buffer[2]===255)return 'jpg';
 if(/^GIF8[79]a$/.test(buffer.subarray(0,6).toString()))return 'gif';
 if(buffer.subarray(0,4).toString()==='RIFF'&&buffer.subarray(8,12).toString()==='WEBP')return 'webp';
 throw fail('请使用 PNG、JPG、GIF 或 WebP 图片（HEIC 请先导出为 JPG）。');
}
async function published(root){const result=[];for(const file of await fs.readdir(path.join(root,'content/posts'))){if(!file.endsWith('.md'))continue;const raw=await fs.readFile(path.join(root,'content/posts',file),'utf8');const post=parsePost(raw,file);if(post.draft)continue;const match=raw.replace(/\r\n/g,'\n').match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);const meta=parse(match[1]);result.push({id:'published-'+post.slug,...fields({...meta,slug:post.slug,date:post.date,body:match[2].replace(/^\n/,'')}),postFile:file,baseHash:hash(raw),revision:0,savedAt:null,published:true});}return result;}

export async function verifyPublishedPage({url,sourceHash,sha,kind}){
 for(let attempt=0;attempt<6;attempt++){
  try{const response=await fetch(url+'?publication='+sha,{signal:AbortSignal.timeout(6000),redirect:'error',headers:{'Cache-Control':'no-cache'}});if(response.ok){const text=await response.text();if(kind==='travel'?hash(text)===sourceHash:text.includes(`<meta name="linuslab-post" content="${sourceHash}">`))return true;}}catch{}
  await new Promise(resolve=>setTimeout(resolve,1500));
 }
 return false;
}
export async function createWriter({root=project,port=4318,run=async(command,args,cwd)=>{try{return (await execute(command,args,{cwd,timeout:120000,maxBuffer:2*1024*1024,env:{...process.env,GIT_TERMINAL_PROMPT:'0'}})).stdout.trim();}catch(error){throw fail(`${command} 操作未完成：${(error.stderr||error.message).slice(0,900)}`,500);}},pollMs=4000,deployTimeout=600000,verifyPublished=verifyPublishedPage}={}){
 const local=path.join(root,'.writer'),draftDir=path.join(local,'drafts'),imageDir=path.join(local,'images');
 await fs.mkdir(draftDir,{recursive:true,mode:0o700});await fs.mkdir(imageDir,{recursive:true,mode:0o700});
 const token=randomBytes(32).toString('hex'),session=randomBytes(32).toString('hex');let origin,activeJob=null;const jobs=new Map();let writeTail=Promise.resolve();
 const serial=fn=>{const result=writeTail.then(fn);writeTail=result.catch(()=>{});return result;};
 const draftFile=id=>{if(typeof id!=='string'||!slugPattern.test(id)||id.length>140)throw fail('无效的文章编号。');return path.join(draftDir,id+'.json');};
 async function documents(){const items=await published(root);for(const filename of await fs.readdir(draftDir)){if(!filename.endsWith('.json'))continue;const doc=JSON.parse(await fs.readFile(path.join(draftDir,filename),'utf8'));const i=items.findIndex(p=>p.id===doc.id||doc.postFile&&p.postFile===doc.postFile);if(i>=0)items.splice(i,1);items.push(doc);}return items.sort((a,b)=>(b.savedAt||b.date).localeCompare(a.savedAt||a.date));}
 async function readDoc(id){const file=draftFile(id);if(await exists(file))return JSON.parse(await fs.readFile(file,'utf8'));const doc=(await published(root)).find(p=>p.id===id);if(!doc)throw fail('找不到这篇文章。',404);return doc;}
 async function saveDoc(input){return serial(async()=>{const previous=await readDoc(input.id);if(input.revision!==previous.revision)throw fail('这篇文章已在另一个窗口更新。请刷新后再编辑，当前文字仍保留在页面中。',409);const data=fields(input);if(previous.postFile&&data.slug!==previous.slug)throw fail('已发布文章的地址不能在这里修改。');const doc={...previous,...data,revision:previous.revision+1,hasChanges:true,savedAt:new Date().toISOString()};await atomic(draftFile(doc.id),JSON.stringify(doc));return doc;});}
 const persistJob=async job=>{jobs.set(job.id,job);await atomic(path.join(local,'jobs',job.id+'.json'),JSON.stringify(job));};
 async function waitForDeployment(job,phase){
   const started=Date.now();let complete=false,runId=null,retryCount=0,rerunAfter=0;
   while(Date.now()-started<deployTimeout){
    if(!runId){
     const rows=JSON.parse(await run('gh',['run','list','--repo','Bezel808/Bezel808.github.io','--workflow','pages.yml','--commit',job.sha,'--limit','1','--json','databaseId,status,conclusion'],root));
     runId=rows[0]?.databaseId;
    }
    if(runId){
     job.actionsUrl=`https://github.com/Bezel808/Bezel808.github.io/actions/runs/${runId}`;
     const action=JSON.parse(await run('gh',['run','view',String(runId),'--repo','Bezel808/Bezel808.github.io','--json','attempt,status,conclusion'],root));
     // A rerun keeps the same run ID. Ignore the previous attempt until GitHub exposes the new one.
     if(action.attempt>rerunAfter&&action.status==='completed'){
      if(action.conclusion==='success'){complete=true;break;}
      if(retryCount>=1)throw fail('文章已上传，但重新发布仍未完成。草稿已保留，可查看发布记录后再重试。',500);
      rerunAfter=action.attempt;retryCount++;job.retryCount=retryCount;
      await run('gh',['run','rerun',String(runId),'--repo','Bezel808/Bezel808.github.io'],root);
      await phase('retrying','上次发布未完成，正在重新生成并发布网页…');
     }
    }
    await new Promise(resolve=>setTimeout(resolve,pollMs));
   }
   return complete;
 }
 async function readTravel(){
  const file=path.join(local,'travel.json');if(await exists(file))return JSON.parse(await fs.readFile(file,'utf8'));
  const raw=await fs.readFile(path.join(root,'dist/content/travel.json'),'utf8');
  return {revision:0,baseHash:hash(raw),data:normalizeTravel(JSON.parse(raw)),hasChanges:false};
 }
 async function validateTravel(input,base=root){
  const visits=normalizeVisits(input);const world=JSON.parse(await fs.readFile(path.join(base,'dist/assets/map/world.geojson'),'utf8'));
  const countries=new Map(world.features.map(f=>[f.properties.id,f.properties.name]));const regions=new Map();
  for(const visit of visits){
   if(!countries.has(visit.country))throw fail('找不到这个国家，请重新选择。');
   if(!regions.has(visit.country))regions.set(visit.country,JSON.parse(await fs.readFile(path.join(base,'dist/assets/map/adm1',visit.country+'.geojson'),'utf8')).features);
   const region=regions.get(visit.country).find(f=>f.properties.id===visit.region);if(!region)throw fail('省级行政区与国家不匹配，请重新选择。');
   visit.countryName=countries.get(visit.country);visit.regionName=region.properties.name;
  }
  return visits;
 }
 async function publishTravel(job,snapshot){
  const git=(args,cwd=root)=>run('git',args,cwd);let worktree,terminal;
  const phase=async(status,message)=>{Object.assign(job,{status,message});await persistJob(job)};
  try{
   await phase('preparing','正在检查旅行记录…');
   const remote=await git(['remote','get-url','origin']);if(!/^(?:https:\/\/github\.com\/|git@github\.com:)Bezel808\/Bezel808\.github\.io(?:\.git)?\/?$/i.test(remote))throw fail('发布目标不是你的个人网站，已停止。');
   await git(['fetch','origin','main']);worktree=path.join(local,'worktrees',job.id);await fs.mkdir(path.dirname(worktree),{recursive:true,mode:0o700});await git(['worktree','add','--detach',worktree,'origin/main']);
   const relative='dist/content/travel.json',target=path.join(worktree,relative),previous=await fs.readFile(target,'utf8');
   const data={...snapshot.data,visits:await validateTravel(snapshot.data.visits,worktree)},raw=JSON.stringify(data,null,2)+'\n';
   if(hash(previous)!==snapshot.baseHash&&hash(previous)!==hash(raw))throw fail('线上旅行记录已有其他修改，请重新打开最新记录后再发布。',409);
   await fs.writeFile(target,raw);await git(['add','--',relative],worktree);
   if(await git(['diff','--cached','--name-only'],worktree))await git(['-c','user.name=Linus Bao','-c','user.email=180863250+Bezel808@users.noreply.github.com','commit','-m','更新旅行地图：点亮到访地区并展示日期和短评','-m','文件：'+relative],worktree);
   job.sha=await git(['rev-parse','HEAD'],worktree);job.sourceHash=hash(raw);await phase('uploading','正在上传旅行记录…');await git(['push','origin','HEAD:main'],worktree);job.submitted=true;job.url='https://bezel808.github.io/#atlas';
   await serial(async()=>{const latest=await readTravel();await atomic(path.join(local,'travel.json'),JSON.stringify({...latest,baseHash:hash(raw),hasChanges:true,publicationStatus:'pending',revision:latest.revision+1}))});
   await phase('deploying','旅行记录已上传，正在等待网站更新…');let complete=await waitForDeployment(job,phase);
   if(complete){await phase('verifying','正在确认公开地图中的旅行记录…');complete=await verifyPublished({url:'https://bezel808.github.io/content/travel.json',sourceHash:hash(raw),sha:job.sha,kind:'travel'})}
   await serial(async()=>{const latest=await readTravel();await atomic(path.join(local,'travel.json'),JSON.stringify({...latest,hasChanges:!complete||JSON.stringify(latest.data)!==JSON.stringify(data),publicationStatus:complete?'published':'pending',revision:latest.revision+1}))});
   terminal=[complete?'published':'submitted',complete?'旅行地图已更新。':'已上传，公开地图尚未确认更新。'];
   try{await git(['fetch','origin','main']);if(!(await git(['status','--porcelain'])))await git(['merge','--ff-only','origin/main'])}catch{}
  }catch(error){terminal=['error',error.message];}
  finally{if(worktree){try{await git(['worktree','remove','--force',worktree])}catch{}}activeJob=null;await phase(...terminal)}
 }
 async function publishJob(job,doc){
  const git=(args,cwd=root)=>run('git',args,cwd);let worktree,terminal;
  const phase=async(status,message)=>{Object.assign(job,{status,message});await persistJob(job);};
  try{
   await phase('preparing','正在检查文章和 GitHub 连接…');
   if(!doc.title.trim())throw fail('先给文章取一个标题。');
   await run('gh',['auth','status'],root);
   const remote=await git(['remote','get-url','origin']);
   if(!/^(?:https:\/\/github\.com\/|git@github\.com:)Bezel808\/Bezel808\.github\.io(?:\.git)?\/?$/i.test(remote))throw fail('发布目标不是你的个人网站，已停止。');
   await git(['fetch','origin','main']);
   worktree=path.join(local,'worktrees',job.id);await fs.mkdir(path.dirname(worktree),{recursive:true,mode:0o700});
   await git(['worktree','add','--detach',worktree,'origin/main']);
   const posts=await published(worktree);const current=posts.find(p=>p.slug===doc.slug);
   
   const postFile=doc.postFile||doc.slug+'.md';if(path.basename(postFile)!==postFile)throw fail('文章文件名不正确。');
   if(!doc.postFile&&!current&&await exists(path.join(worktree,'content/posts',postFile)))throw fail('这个文件名已有文章或手动保存的草稿，请换一个文章地址。',409);
   let body=doc.body,cover=doc.cover||'';const uploadFiles=[];
   const refs=[...new Set([...(body+'\n'+cover).matchAll(/\/draft-assets\/(writer-[a-f0-9]{32}\.(?:png|jpg|gif|webp))/g)].map(m=>m[1]))];
   for(const name of refs){const buffer=await fs.readFile(path.join(imageDir,name));imageExtension(buffer);const rel='dist/assets/blog/'+name;await fs.mkdir(path.dirname(path.join(worktree,rel)),{recursive:true});await fs.writeFile(path.join(worktree,rel),buffer);uploadFiles.push(rel);body=body.replaceAll('/draft-assets/'+name,'/assets/blog/'+name);cover=cover.replaceAll('/draft-assets/'+name,'/assets/blog/'+name);}
   if(body.includes('/draft-assets/')||cover.includes('/draft-assets/'))throw fail('正文中有无效的草稿图片地址，请重新插入图片。');
   const posted={...doc,body,cover};const relative='content/posts/'+postFile;const markdown=source(posted);
   const alreadyUploaded=current?.baseHash===hash(markdown);
   if(!alreadyUploaded){
    if(doc.postFile){if(!current||current.postFile!==doc.postFile||current.baseHash!==doc.baseHash)throw fail('线上文章已经有其他修改。请从最新文章重新编辑，避免覆盖。',409);}
    else if(current)throw fail('这个文章地址已经使用，请在文章设置里换一个。',409);
   }
   parsePost(markdown,postFile);await fs.writeFile(path.join(worktree,relative),markdown);
   // Only the selected post and images actually referenced by it enter commits.
   for(const file of [...uploadFiles,relative]){await git(['add','--',file],worktree);const changed=await git(['diff','--cached','--name-only'],worktree);if(changed)await git(['-c','user.name=Linus Bao','-c','user.email=180863250+Bezel808@users.noreply.github.com','commit','-m',file===relative?`${doc.postFile?'更新':'发布'}${isStoreroom(doc)?'Storeroom 记录':'博客文章'}：${doc.title}`:`添加「${doc.title}」的配图`,'-m','文件：'+file],worktree);}
   job.sha=await git(['rev-parse','HEAD'],worktree);job.sourceHash=hash(markdown);
   await phase('uploading','正在上传这篇文章和配图…');await git(['push','origin','HEAD:main'],worktree);
   job.submitted=true;job.url='https://bezel808.github.io'+contentPath(doc);job.actionsUrl='https://github.com/Bezel808/Bezel808.github.io/actions';
   // Persist successful submission before waiting for Pages; a network interruption is not a lost draft.
   await serial(async()=>{const latest=await readDoc(doc.id);await atomic(draftFile(doc.id),JSON.stringify({...latest,...(latest.revision===doc.revision?{body,cover}:{}),postFile,baseHash:hash(markdown),publicationStatus:'pending',hasChanges:true,revision:latest.revision+1,submittedAt:new Date().toISOString()}));});
   await phase('deploying','文章已上传，正在等待网站更新…');
   let complete=await waitForDeployment(job,phase);
   if(complete){await phase('verifying','网站构建完成，正在确认公开文章…');complete=await verifyPublished({url:job.url,sourceHash:hash(markdown),sha:job.sha});}
   await serial(async()=>{const latest=await readDoc(doc.id);await atomic(draftFile(doc.id),JSON.stringify({...latest,publicationStatus:complete?'published':'pending',...(complete?{published:true,publishedAt:new Date().toISOString()}:{}),hasChanges:!complete||hash(source(latest))!==hash(markdown),revision:latest.revision+1}));});
   terminal=[complete?'published':'submitted',complete?(isStoreroom(doc)?'已发布到 Storeroom，Blog 不会收录这条记录。':'已发布，大家可以访问这篇文章了。'):'内容已上传，公开页面还未确认更新。请稍后查看发布记录。'];
   // Bring the user's checkout forward only when it has no unrelated edits or local commits.
   try{await git(['fetch','origin','main']);if(!(await git(['status','--porcelain'])))await git(['merge','--ff-only','origin/main']);}catch{/* Publishing already succeeded; never reset the user's local work. */}
  }catch(error){if(job.submitted)await serial(async()=>{const latest=await readDoc(doc.id);await atomic(draftFile(doc.id),JSON.stringify({...latest,publicationStatus:'failed',hasChanges:true,revision:latest.revision+1}));});terminal=['error',error.message];}
  finally{if(worktree){try{await git(['worktree','remove','--force',worktree]);}catch{}}activeJob=null;await phase(...terminal);}
 }
 async function body(req,limit=1400000){let size=0;const chunks=[];for await(const chunk of req){size+=chunk.length;if(size>limit)throw fail('文件太大，请压缩后再试（图片最多 15 MB）。',413);chunks.push(chunk);}return Buffer.concat(chunks);}
 const json=(res,value,status=200)=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify(value));};
 const mime={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.png':'image/png','.jpg':'image/jpeg','.gif':'image/gif','.webp':'image/webp','.svg':'image/svg+xml','.woff2':'font/woff2','.ttf':'font/ttf'};
 async function serve(res,base,relative){const target=path.resolve(base,relative),realBase=await fs.realpath(base);let real;try{real=await fs.realpath(target);}catch{throw fail('找不到文件。',404);}if(!real.startsWith(realBase+path.sep))throw fail('不能访问这个路径。',403);res.writeHead(200,{'Content-Type':mime[path.extname(real)]||'application/octet-stream'});res.end(await fs.readFile(real));}
 const server=http.createServer(async(req,res)=>{
  res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','no-referrer');res.setHeader('X-Frame-Options','SAMEORIGIN');res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' https: data: blob:; frame-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'");
  try{
   if(req.headers.host!==new URL(origin).host)throw fail('只允许从本机写作窗口访问。',403);
   const url=new URL(req.url,origin),route=url.pathname;
   if(req.method!=='GET'&&req.headers.origin!==origin)throw fail('请从本机写作窗口操作。',403);
   if(route==='/api/ping'&&req.method==='GET'){if(!equal(req.headers['x-writer-token'],token))throw fail('请双击“打开博客写作”启动。',401);return json(res,{writer:true,publishing:!!activeJob});}
   if(route==='/api/session'&&req.method==='POST'){const input=JSON.parse((await body(req,1000)).toString());if(!equal(input.token,token))throw fail('请重新双击“打开博客写作”启动。',401);res.setHeader('Set-Cookie',`writer=${session}; HttpOnly; SameSite=Strict; Path=/`);return json(res,{ok:true});}
   if(req.method==='GET'&&route==='/')return await serve(res,path.join(root,'tools/writer'),'index.html');
   if(req.method==='GET'&&['/writer.css','/writer.js'].includes(route))return await serve(res,path.join(root,'.writer/ui'),route.slice(1));
   const cookie=req.headers.cookie?.split(';').map(v=>v.trim()).find(v=>v.startsWith('writer='))?.slice(7);
   if(!equal(cookie,session))throw fail('请双击“打开博客写作”启动这个私人后台。',401);
   if(route==='/api/travel'&&req.method==='GET')return json(res,await readTravel());
   if(route==='/api/travel'&&req.method==='POST'){
    const input=JSON.parse((await body(req)).toString());return json(res,await serial(async()=>{const previous=await readTravel();if(input.revision!==previous.revision)throw fail('旅行记录已在另一个窗口更新，请刷新后再编辑。',409);const doc={...previous,data:{...previous.data,visits:await validateTravel(input.visits)},revision:previous.revision+1,hasChanges:true};await atomic(path.join(local,'travel.json'),JSON.stringify(doc));return doc}));
   }
   if(route==='/api/travel/publish'&&req.method==='POST'){
    const input=JSON.parse((await body(req,1000)).toString());const doc=await readTravel();if(doc.revision!==input.revision)throw fail('旅行记录已经更新，请保存后重试。',409);if(activeJob)throw fail('正在发布其他内容，请稍等。',409);
    const job={id:randomUUID(),kind:'travel',status:'queued',message:'准备发布旅行记录…',createdAt:new Date().toISOString()};activeJob=job.id;await persistJob(job);json(res,job,202);void publishTravel(job,doc);return;
   }
   if(req.method==='GET'&&route==='/travel')return await serve(res,path.join(root,'tools/writer'),'travel.html');
   if(req.method==='GET'&&route==='/travel-editor.js')return await serve(res,path.join(root,'tools/writer'),'travel-editor.js');
   if(req.method==='GET'&&['/travel-atlas.js','/travel-map.css','/travel-data.js'].includes(route))return await serve(res,path.join(root,'dist'),route.slice(1));
   if(route==='/api/documents'&&req.method==='GET')return json(res,await documents());
   if(route==='/api/jobs'&&req.method==='GET'){const id=url.searchParams.get('id');if(!slugPattern.test(id||''))throw fail('无效的发布记录。');const job=jobs.get(id)||JSON.parse(await fs.readFile(path.join(local,'jobs',id+'.json'),'utf8'));return json(res,job);}
   if(route==='/api/new'&&req.method==='POST'){const input=JSON.parse((await body(req)).toString());if(input.kind&&!['blog','storeroom'].includes(input.kind))throw fail('请选择 Blog 或 Storeroom。');const fragment=input.kind==='storeroom';const date=new Date().toLocaleDateString('en-CA',{timeZone:'Asia/Shanghai'});const id=randomUUID();const doc={id,...fields({title:'',date:fragment?date.slice(0,7):date,slug:(fragment?'note-':'post-')+date+'-'+id.slice(0,6),body:'',...(fragment?{category:'Storeroom',fragment:'envelope'}:{})}),revision:0,published:false,savedAt:new Date().toISOString()};await atomic(draftFile(id),JSON.stringify(doc));return json(res,doc,201);}
   if(route==='/api/save'&&req.method==='POST')return json(res,await saveDoc(JSON.parse((await body(req)).toString())));
   if(route==='/api/preview'&&req.method==='POST'){const doc=fields(JSON.parse((await body(req)).toString()));const post=parsePost(source({...doc,title:doc.title.trim()||'未命名文章'}),'preview.md');const site=JSON.parse(await fs.readFile(path.join(root,'content/site.json'),'utf8'));let html=page([post],post,site).replace(/<script\b[^>]*>[\s\S]*?<\/script>/g,'');html=html.replace('</head>','<style>html{scrollbar-gutter:stable}a{pointer-events:none}.post-neighbours,.blog-return{display:none!important}#blog-layout{grid-template-columns:1fr}.blog-sidebar{display:none}.blog-main{padding:48px 40px}.blog-masthead{display:none}.blog-footer{margin-top:50px}</style></head>');return json(res,{html});}
   if(route==='/api/image'&&req.method==='POST'){
    const original=await body(req,15*1024*1024),originalExt=imageExtension(original),originalName='writer-'+hash(original).slice(0,32)+'.'+originalExt;
    await atomic(path.join(imageDir,originalName),original);
    const buffer=await optimizeImage(original),name='writer-'+hash(buffer).slice(0,32)+'.'+imageExtension(buffer);
    if(buffer!==original)await atomic(path.join(imageDir,name),buffer);
    return json(res,{url:'/draft-assets/'+name,optimized:buffer!==original,originalBytes:original.length,bytes:buffer.length});
   }
   if(route==='/api/publish'&&req.method==='POST'){if(activeJob)throw fail('已有一篇文章正在发布，请稍等。',409);const input=JSON.parse((await body(req,1000)).toString());const doc=await readDoc(input.id);if(doc.revision!==input.revision)throw fail('草稿已经更新，请保存后重试。',409);if(!doc.title.trim())throw fail('先给文章取一个标题。');const job={id:randomUUID(),docId:doc.id,status:'queued',message:'准备发布…',createdAt:new Date().toISOString()};if(activeJob)throw fail('已有一篇文章正在发布，请稍等。',409);activeJob=job.id;await persistJob(job);json(res,job,202);void publishJob(job,doc);return;}
   if(req.method==='GET'&&route.startsWith('/assets/blog/')&&assetPattern.test(route.slice(13))&&!await exists(path.join(root,'dist',route.slice(1)))&&await exists(path.join(imageDir,route.slice(13))))return await serve(res,imageDir,route.slice(13));
   if(req.method==='GET'&&route==='/blog.css')return await serve(res,path.join(root,'dist'),'blog.css');
   if(req.method==='GET'&&route.startsWith('/assets/')&&await exists(path.join(root,'.writer/ui',decodeURIComponent(route.slice(1)))))return await serve(res,path.join(root,'.writer/ui/assets'),decodeURIComponent(route.slice(8)));
   if(req.method==='GET'&&route.startsWith('/assets/'))return await serve(res,path.join(root,'dist/assets'),decodeURIComponent(route.slice(8)));
   if(req.method==='GET'&&route.startsWith('/draft-assets/')){const name=route.slice(14);if(!assetPattern.test(name))throw fail('找不到图片。',404);return await serve(res,imageDir,name);}
   throw fail('找不到这个页面。',404);
  }catch(error){if(!res.headersSent)json(res,{error:error.code==='ENOENT'?'找不到文件。':error.message},error.status||400);else res.end();}
 });
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(port,'127.0.0.1',resolve);});origin='http://127.0.0.1:'+server.address().port;
 const access={pid:process.pid,origin,url:origin+'/#'+token,token};
 return {server,access,local,close:()=>new Promise(resolve=>{server.close(resolve);server.closeAllConnections();})};
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===path.resolve(process.argv[1])){
 await buildWriter();
 const version=await writerVersion();const requestedPort=Number(process.env.LINUSLAB_WRITER_PORT||0);const writer=await createWriter({port:Number.isInteger(requestedPort)&&requestedPort>=0&&requestedPort<=65535?requestedPort:0});writer.access.version=version;
 const jobDir=path.join(writer.local,'jobs');
 if(await exists(jobDir))for(const name of await fs.readdir(jobDir)){if(!name.endsWith('.json'))continue;const file=path.join(jobDir,name);const job=JSON.parse(await fs.readFile(file,'utf8'));if(!['published','submitted','error'].includes(job.status)){job.status='error';job.message='写作后台已重启，草稿仍在本机。若已有发布记录，请先查看；也可以重新发布。';await atomic(file,JSON.stringify(job));}}
 await atomic(path.join(writer.local,'session.json'),JSON.stringify(writer.access));console.log('博客写作后台已在本机启动。');
}
