const $=id=>document.getElementById(id);let snapshot,atlas,selection=null,editing=null,dirty=false,busy=false;
async function api(route,payload){const r=await fetch('/api/'+route,payload===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});const data=await r.json();if(!r.ok)throw Error(data.error||'操作未完成');return data;}
function status(text,error=false){$('status').textContent=text;$('status').classList.toggle('error',error)}
function controls(){for(const id of ['save','publish','new','remove'])$(id).disabled=busy||!snapshot;for(const el of $('visit-form').elements)el.disabled=busy;}
function place(){ $('place').textContent=selection?`${selection.countryName} · ${selection.regionName} (${selection.lat.toFixed(3)}, ${selection.lon.toFixed(3)})`:'请先在地图上选择国家与省份。';}
function backup(){dirty=true;localStorage.setItem('travel-form',JSON.stringify({editing,selection,date:$('date').value,label:$('label').value,comment:$('comment').value}));}
function clear(){editing=null;selection=null;dirty=false;$('date').value=new Date(Date.now()-new Date().getTimezoneOffset()*60000).toISOString().slice(0,16);$('label').value='';$('comment').value='';$('form-title').textContent='添加一次到访';$('remove').hidden=true;localStorage.removeItem('travel-form');atlas?.setMarker(null);place();}
function render(){atlas?.setData(snapshot.data.visits);$('records').replaceChildren();for(const v of snapshot.data.visits){const b=document.createElement('button');b.className='record';const title=document.createElement('strong'),meta=document.createElement('span');title.textContent=v.label||v.regionName;meta.textContent=`${v.date.replace('T',' ')} · ${v.countryName} · ${v.regionName}`;b.append(title,meta);b.onclick=()=>edit(v).catch(error=>status(error.message,true));$('records').append(b);}}
async function edit(v){if(busy)return;if(dirty){await save();v=snapshot.data.visits.find(item=>item.id===v.id)||v;}editing=v.id;selection={country:v.country,countryName:v.countryName,region:v.region,regionName:v.regionName,lat:v.lat,lon:v.lon};$('date').value=v.date.length===10?v.date+'T12:00':v.date;$('label').value=v.label;$('comment').value=v.comment;$('form-title').textContent='修改这次到访';$('remove').hidden=false;dirty=false;place();await atlas.focusVisit(v);atlas.setMarker(selection);}
async function save(){if(!selection)throw Error('请先选择国家和省份，并在地图上落针。');if(!$('date').value)throw Error('请填写旅行日期。');const visit={...selection,id:editing||crypto.randomUUID(),date:$('date').value,label:$('label').value,comment:$('comment').value};snapshot=await api('travel',{revision:snapshot.revision,visits:[...snapshot.data.visits.filter(v=>v.id!==visit.id),visit]});editing=visit.id;dirty=false;localStorage.removeItem('travel-form');$('remove').hidden=false;$('form-title').textContent='修改这次到访';render();status('旅行记录已保存在本机，尚未发布。');}
async function follow(job){while(true){const latest=await api('jobs?id='+job.id);status(latest.message,latest.status==='error');if(['published','submitted','error'].includes(latest.status)){localStorage.removeItem('travel-active-job');snapshot=await api('travel');render();return;}await new Promise(r=>setTimeout(r,2000));}}
async function action(fn){if(busy)return;busy=true;controls();try{await fn()}catch(e){status(e.message,true)}finally{busy=false;controls()}}
$('visit-form').onsubmit=e=>{e.preventDefault();action(save)};
$('visit-form').oninput=backup;
$('new').onclick=()=>action(async()=>{if(dirty)await save();clear()});
$('remove').onclick=()=>action(async()=>{if(!editing)return;snapshot=await api('travel',{revision:snapshot.revision,visits:snapshot.data.visits.filter(v=>v.id!==editing)});clear();render();status('已从本机记录中移除，发布后才会从公开地图移除。')});
$('publish').onclick=()=>action(async()=>{if(dirty)await save();const job=await api('travel/publish',{revision:snapshot.revision});localStorage.setItem('travel-active-job',job.id);await follow(job)});
window.addEventListener('beforeunload',e=>{if(dirty){e.preventDefault();e.returnValue=''}});
try{
 const recovered=localStorage.getItem('travel-form');snapshot=await api('travel');clear();
 atlas=await globalThis.LinusTravelAtlas.create($('map'),{visits:snapshot.data.visits,onSelect:v=>edit(v).catch(e=>status(e.message,true)),onPick:value=>{if(busy)return;selection=value;place();backup()}});
 render();controls();status('私人旅行记录 · 仅本机编辑');
 if(recovered){try{const form=JSON.parse(recovered);editing=form.editing;selection=form.selection;$('date').value=form.date;$('label').value=form.label;$('comment').value=form.comment;$('form-title').textContent=editing?'修改这次到访':'添加一次到访';$('remove').hidden=!editing;if(selection){await atlas.showCountry(selection.country);atlas.setMarker(selection)}place();backup();status('已恢复上次未保存的输入。')}catch{status('无法恢复上次输入。',true)}}
 const pending=localStorage.getItem('travel-active-job');if(pending)await action(()=>follow({id:pending}));
}catch(e){status(e.message,true)}
