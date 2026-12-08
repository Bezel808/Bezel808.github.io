import '@milkdown/crepe/theme/common/latex.css';
import '@milkdown/crepe/theme/common/prosemirror.css';
import '@milkdown/crepe/theme/common/reset.css';
import '@milkdown/crepe/theme/common/block-edit.css';
import '@milkdown/crepe/theme/common/cursor.css';
import '@milkdown/crepe/theme/common/list-item.css';
import '@milkdown/crepe/theme/common/image-block.css';
import '@milkdown/crepe/theme/common/link-tooltip.css';
import '@milkdown/crepe/theme/common/placeholder.css';
import '@milkdown/crepe/theme/common/toolbar.css';
import '@milkdown/crepe/theme/common/table.css';
import '@milkdown/crepe/theme/common/code-mirror.css';
import '@milkdown/crepe/theme/frame.css';
import './writer.css';
import {createRichEditor} from './rich-editor.js';
const $=id=>document.getElementById(id);
let current=null,documents=[],rich=null,dirty=false,change=0,saving=null,saveTimer,busy=false,uploading=0,loading=false,cover='';
let workspaceSection='blog',switching=false;
const sectionOf=doc=>['storeroom','unfinished'].includes(String(doc?.category??'').trim().toLowerCase())?'storeroom':'blog';
const fields=['title','date','category','fragment','slug','summary','pinned'];
const data=()=>({...current,...Object.fromEntries(fields.map(key=>[key,key==='pinned'?$(key).checked:$(key).value])),body:rich?.getMarkdown()??current?.body??'',cover,coverAlt:$('cover-alt').value,coverPosition:Number($('cover-position').value)});
const status=text=>{$('save-status').textContent=text;};
function notice(text,error=false,link){const el=$('notice');el.replaceChildren();el.hidden=!text;el.className=error?'error':'';el.append(document.createTextNode(text));if(link){const a=document.createElement('a');a.href=link.href;a.textContent=link.text;a.target='_blank';a.rel='noopener noreferrer';el.append(a);}}
async function api(route,payload,raw=false){const response=await fetch('/api/'+route,payload===undefined?{}:{method:'POST',headers:raw?{'Content-Type':'application/octet-stream'}:{'Content-Type':'application/json'},body:raw?payload:JSON.stringify(payload)});const value=await response.json();if(!response.ok)throw new Error(value.error||'连接失败，请重新打开写作窗口。');return value;}
function controls(){const blocked=busy||loading;$('new').disabled=blocked||!!uploading;$('new-fragment').disabled=blocked||!!uploading;$('start').disabled=blocked;$('publish').disabled=blocked||!!uploading||!current;$('save').disabled=blocked||!current;for(const el of $('form').elements)el.disabled=blocked;for(const id of ['image','add-cover','change-cover','remove-cover','position-cover','cover-position'])$(id).disabled=blocked||!!uploading;if(current?.postFile)$('slug').disabled=true;rich?.setReadonly(blocked);document.body.classList.toggle('busy',busy);}
function list(){const nav=$('documents');nav.replaceChildren();for(const doc of documents.filter(d=>sectionOf(d)===workspaceSection)){const button=document.createElement('button');button.className='document';button.setAttribute('aria-current',String(doc.id===current?.id));const title=document.createElement('span');title.className='document-title';title.textContent=doc.title||'未命名文章';const meta=document.createElement('span');meta.className='document-meta';meta.textContent=`${sectionOf(doc)==='storeroom'?doc.date.slice(0,7):doc.date} · ${doc.publicationStatus==='failed'?'更新未上线':doc.publicationStatus==='pending'?'已上传 · 待上线':doc.published?(doc.hasChanges?'已发布 · 修改草稿':'已发布'):'本机草稿'}`;button.append(title,meta);button.onclick=()=>select(doc.id).catch(showError);nav.append(button);}}
const showError=error=>{notice(error.message,true);status('操作未完成，文字仍保留在这里');};
async function refresh(){documents=await api('documents');list();}
function coverView(){$('cover-frame').hidden=!cover;$('add-cover').hidden=!!cover;if(cover)$('cover-image').src=cover;else $('cover-image').removeAttribute('src');$('cover-image').alt=$('cover-alt').value||'文章封面';$('cover-image').style.objectPosition=`50% ${$('cover-position').value}%`;}
async function loadDocument(doc){loading=true;controls();try{if(rich){await rich.destroy();rich=null;}$('editor').replaceChildren();current={...doc,category:doc.category?.trim().toLowerCase()==='unfinished'?'Storeroom':doc.category};dirty=false;for(const key of fields){if(key==='pinned')$(key).checked=current[key];else {if(key==='date')$(key).type=current.date?.length===7?'month':'date';$(key).value=current[key]||'';}}cover=current.cover||'';$('cover-alt').value=current.coverAlt||'';$('cover-position').value=current.coverPosition??50;let markdown=current.body;
 const recovery=JSON.parse(localStorage.getItem('writer-backup-'+doc.id)||'null');if(recovery&&recovery.revision===current.revision&&recovery.at>(current.savedAt||'')){for(const key of fields){if(key==='pinned')$(key).checked=recovery.value[key];else {if(key==='date')$(key).type=recovery.value.date?.length===7?'month':'date';$(key).value=recovery.value[key]||'';}}cover=recovery.value.cover||'';$('cover-alt').value=recovery.value.coverAlt||'';$('cover-position').value=recovery.value.coverPosition??50;markdown=recovery.value.body;dirty=true;notice('已恢复上次窗口尚未保存的文字。');}
 $('welcome').hidden=true;$('workspace').hidden=false;coverView();fragmentView();$('optional-body').open=!isFragment()||!!markdown?.trim();rich=await createRichEditor({root:$('editor'),markdown,onChange:changed,onUpload:uploadImage});current={...current,body:rich.getMarkdown()};list();count();$('publish').textContent=['failed','pending'].includes(current.publicationStatus)?'重试发布':current.published?'发布更新':isFragment()?'发布记录':'发布文章';status(current.published?'修改先保存在本机':'草稿已保存在本机');
 }finally{loading=false;controls();}if(dirty)changed();}
async function select(id){if(busy||uploading||loading)return;await flush();await refresh();const doc=documents.find(d=>d.id===id);if(doc){notice('');await loadDocument(doc);}}
async function newPost(fragment=false){if(busy||loading||uploading)return;await switchWorkspace(fragment?'storeroom':'blog');await flush();let doc=await api('new',{kind:fragment?'storeroom':'blog'});await refresh();await select(doc.id);$('title').focus();}
function backup(){if(current)localStorage.setItem('writer-backup-'+current.id,JSON.stringify({revision:current.revision,at:new Date().toISOString(),value:data()}));}
function isFragment(){return ['storeroom','unfinished'].includes($('category').value.trim().toLowerCase());}
function fragmentView(){
 const fragment=isFragment(),date=$('date'),value=date.value;
 $('fragment-field').hidden=!fragment;$('category-field').hidden=fragment;document.body.classList.toggle('milestone-mode',fragment);
 if(date.type!==(fragment?'month':'date')){date.type=fragment?'month':'date';date.value=fragment?value.slice(0,7):/^\d{4}-\d{2}$/.test(value)?value+'-01':value;}
 $('date-label').textContent=fragment?'月份':'日期';$('title').placeholder=fragment?'记下一件小事。':'未命名文章';$('title').setAttribute('aria-label',fragment?'简短 milestone':'文章标题');
 if(!fragment)$('optional-body').open=true;
}

function count(){$('word-count').textContent=(rich?.getMarkdown()||'').replace(/\s/g,'').length.toLocaleString()+' 字';}
function changed(){if(loading)return;fragmentView();dirty=true;change++;backup();status('正在保存…');count();clearTimeout(saveTimer);saveTimer=setTimeout(()=>save().catch(showError),700);}
async function save(){if(!current||!dirty)return;if(saving){await saving;if(dirty)return save();return;}const version=change,snapshot=data();saving=api('save',snapshot).then(doc=>{current={...current,revision:doc.revision,savedAt:doc.savedAt,hasChanges:doc.hasChanges,body:snapshot.body};if(change===version&&data().body===snapshot.body){dirty=false;localStorage.removeItem('writer-backup-'+doc.id);status('已自动保存到本机');}else{dirty=true;backup();}const i=documents.findIndex(p=>p.id===doc.id);if(i>=0)documents[i]=doc;list();}).finally(()=>{saving=null;});await saving;if(dirty)return save();}
async function flush(){clearTimeout(saveTimer);if(current&&rich&&data().body!==current.body)dirty=true;if(saving)await saving;while(dirty)await save();}
async function uploadImage(file){uploading++;controls();status('正在保存图片…');try{const result=await api('image',file,true);status(result.optimized?'图片已优化，本机原图已保留。':'图片已保存。');return result.url;}catch(error){showError(error);throw error;}finally{uploading--;controls();}}
async function images(files){if(!rich||busy||loading)return;for(const file of files){const url=await uploadImage(file);rich.insertImage(url,file.name.replace(/\.[^.]+$/,''));}await flush();}
async function setCover(file){if(!current||busy||!file)return;cover=await uploadImage(file);$('cover-position').value=50;coverView();changed();await flush();}
async function followJob(id){busy=true;controls();let job;try{while(true){job=await api('jobs?id='+encodeURIComponent(id));notice(job.message,job.status==='error',job.actionsUrl?{href:job.actionsUrl,text:'查看发布记录'}:null);status(job.message);if(['published','submitted','error'].includes(job.status))break;await new Promise(resolve=>setTimeout(resolve,2000));}if(job.status==='published')notice(job.message,false,{href:job.url,text:sectionOf(current)==='storeroom'?'查看纸件':'查看文章'});if(job.status==='error')throw new Error(job.message);
 }finally{busy=false;controls();if(job&&['published','submitted','error'].includes(job.status))localStorage.removeItem('writer-active-job');const id=current?.id;await refresh();if(id){const doc=documents.find(d=>d.id===id);if(doc)await loadDocument(doc);}if(job)status(job.message);}}
async function publish(){if(!current||busy||uploading||loading)return;busy=true;controls();try{await flush();if(!$('title').value.trim()){notice(isFragment()?'先写一句简短记录。':'先给文章取一个标题。',true);busy=false;controls();$('title').focus();return;}const job=await api('publish',{id:current.id,revision:current.revision});localStorage.setItem('writer-active-job',job.id);await followJob(job.id);}finally{busy=false;controls();}}
$('form').onsubmit=e=>e.preventDefault();for(const key of fields)$(key).addEventListener('input',changed);
$('new-fragment').onclick=()=>newPost(true).catch(showError);
$('new').onclick=()=>newPost().catch(showError);$('start').onclick=()=>newPost(workspaceSection==='storeroom').catch(showError);$('save').onclick=()=>flush().catch(showError);$('publish').onclick=()=>publish().catch(showError);
$('image').onclick=()=>$('image-input').click();$('image-input').onchange=()=>{images([...$('image-input').files]).catch(showError);$('image-input').value='';};
$('add-cover').onclick=$('change-cover').onclick=()=>$('cover-input').click();$('cover-input').onchange=()=>{setCover($('cover-input').files[0]).catch(showError);$('cover-input').value='';};$('remove-cover').onclick=()=>{cover='';coverView();changed();};$('position-cover').onclick=()=>{$('cover-position-control').hidden=!$('cover-position-control').hidden;};$('cover-position').addEventListener('input',()=>{coverView();changed();});$('cover-alt').addEventListener('input',()=>{coverView();changed();});
window.addEventListener('beforeunload',e=>{if(dirty||saving||uploading||current&&rich&&data().body!==current.body){e.preventDefault();e.returnValue='';}});document.addEventListener('keydown',e=>{if((e.metaKey||e.ctrlKey)&&e.key==='s'){e.preventDefault();flush().catch(showError);}});
async function start(){const token=location.hash.slice(1);history.replaceState(null,'','/');if(token)await api('session',{token});await refresh();$('blog-editor-link').disabled=false;$('storeroom-editor-link').disabled=false;$('travel-editor-link').disabled=false;controls();status('私人写作后台 · 仅本机');const pending=localStorage.getItem('writer-active-job');const first=documents.find(d=>sectionOf(d)==='blog');if(first)await select(first.id);if(pending)await followJob(pending);}
start().catch(error=>{$('welcome-message').textContent=error.message;notice(error.message,true);status('请双击“打开博客写作”重新打开');});

// Map stays alive; switching between document collections flushes edits before changing selection.
async function switchWorkspace(section){
 if(switching||section===workspaceSection)return;
 if(busy||loading||uploading){status('请等当前保存或发布完成后再切换。');return;}
 switching=true;
 try{
  await flush();
  if(section==='travel'){const frame=$('travel-frame');if(!frame.getAttribute('src'))frame.src='/travel?embedded=1';}
  workspaceSection=section;const travel=section==='travel',fragment=section==='storeroom';
  $('blog-panel').hidden=travel;$('blog-library').hidden=travel;
  $('travel-panel').hidden=!travel;$('travel-library').hidden=!travel;
  for(const key of ['blog','storeroom','travel'])$(key+'-editor-link').setAttribute('aria-pressed',String(key===section));
  $('new').hidden=fragment;$('new-fragment').hidden=!fragment;
  $('start').textContent=fragment?'新建 milestone':'新建文章';
  $('welcome-message').textContent=fragment?'选一件纸件，按月份记下一件小事。':'选一篇文章继续，或开始一个新草稿。';
  $('documents').setAttribute('aria-label',fragment?'Storeroom 记录':'Blog 文章');
  $('public-content-link').href='https://bezel808.github.io/#'+(travel?'atlas':section);
  $('public-content-link').textContent=travel?'查看公开足迹':fragment?'查看 Storeroom':'查看公开博客';
  document.title='Bezel · '+(travel?'Atlas':fragment?'Storeroom':'Blog')+' 写作';
  if(!travel&&(!current||sectionOf(current)!==section)){
   await refresh();const next=documents.find(d=>sectionOf(d)===section);
   if(next)await loadDocument(next);
   else {if(rich)await rich.destroy();rich=null;current=null;dirty=false;$('editor').replaceChildren();$('workspace').hidden=true;$('welcome').hidden=false;document.body.classList.remove('milestone-mode');controls();status(fragment?'Storeroom · 尚无记录':'Blog · 尚无文章');}
  }
  list();
 }finally{switching=false;}
}
$('travel-editor-link').onclick=()=>switchWorkspace('travel').catch(showError);
$('blog-editor-link').onclick=()=>switchWorkspace('blog').catch(showError);
$('storeroom-editor-link').onclick=()=>switchWorkspace('storeroom').catch(showError);
