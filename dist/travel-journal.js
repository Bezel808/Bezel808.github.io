import {createHouseEntrance} from './house-entrance.js?v=20261201-label-gap';
import {loadAtlas} from './atlas-loader.js';
import {normalizeTravel} from './travel-data.js?v=20261201-room-names';

const dialog = document.querySelector('#travel-journal');
const opener = document.querySelector('#travel-door');
const content = document.querySelector('#travel-content');
let data, loading, atlas, activeCountry='', activeRegion='',previousTitle='LinusLab';
const node=(tag,cls,text)=>{const el=document.createElement(tag);if(cls)el.className=cls;if(text!==undefined)el.textContent=text;return el;};
function renderNotes(list){
 list.replaceChildren();
 const visits=data.visits.filter(v=>(!activeCountry||v.country===activeCountry)&&(!activeRegion||v.region===activeRegion));
 if(!visits.length){list.append(node('p','travel-empty','No visits yet.'));return;}
 for(const visit of visits){
  const article=node('article','travel-note');article.dataset.visit=visit.id;
  const place=node('button','travel-note-place',visit.label||visit.regionName);place.type='button';place.onclick=()=>atlas?.focusVisit(visit);
  const date=node('time','',visit.date.replace('T',' · '));date.dateTime=visit.date;
  article.append(date,place,node('p','travel-note-location',[visit.regionName,visit.countryName].filter(Boolean).join(' · ')),node('p','travel-note-comment',visit.comment));list.append(article);
 }
}
async function render(){
 document.querySelector('#travel-title').textContent=data.title;
 content.replaceChildren();
 const layout=node('div','travel-atlas-layout'),section=node('div','travel-map-section'),rail=node('aside','travel-notes-rail'),list=node('div','travel-notes'),railHeader=node('div','travel-notes-heading');
 list.tabIndex=0;list.setAttribute('role','region');list.setAttribute('aria-label','Travel notes, newest first');
 railHeader.append(node('span','', 'FIELD NOTES'),node('span','travel-note-count',String(data.visits.length).padStart(2,'0')));rail.append(railHeader,list);layout.append(section,rail);content.append(layout);
 const countries=new Set(data.visits.map(v=>v.country)),regions=new Set(data.visits.map(v=>v.country+':'+v.region));
 let stats=dialog.querySelector('.travel-stats');if(!stats){stats=node('div','travel-stats');dialog.querySelector('.travel-heading').append(stats)}stats.replaceChildren();
 for(const [value,label] of [[countries.size,'COUNTRIES'],[regions.size,'REGIONS'],[data.visits.length,'VISITS']]){const item=node('span','travel-stat');item.append(node('b','',String(value).padStart(2,'0')),node('small','',label));stats.append(item)}
 renderNotes(list);
 atlas=await globalThis.LinusTravelAtlas.create(section,{visits:data.visits,pins:data.map.pins,onRegion(country,region){activeCountry=country;activeRegion=region;renderNotes(list);railHeader.lastChild.textContent=String(data.visits.filter(v=>(!country||v.country===country)&&(!region||v.region===region)).length).padStart(2,'0')},async onSelect(visit){
  await atlas?.focusVisit(visit);activeCountry=visit.country;activeRegion='';renderNotes(list);const target=[...list.children].find(el=>el.dataset.visit===visit.id);for(const el of list.children)el.classList.toggle('is-selected',el===target);if(target){const bounds=list.getBoundingClientRect(),note=target.getBoundingClientRect();const delta=note.top<bounds.top||note.height>list.clientHeight?note.top-bounds.top:Math.max(0,note.bottom-bounds.bottom);list.scrollTo({top:list.scrollTop+delta,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});}
 }});
}
async function load() {
  if (data) return;
  if (loading) return loading;
  content.replaceChildren(node('p', 'travel-message', 'Loading…'));
  loading = (async () => {
    try {
      const [response] = await Promise.all([fetch('content/travel.json', {cache:'no-cache'}),loadAtlas()]);
      if (!response.ok) throw new Error('Travel content unavailable');
      data = normalizeTravel(await response.json()); await render();
    } catch {
      data=null;
      content.replaceChildren(node('p', 'travel-message', 'Unable to load Atlas.'));
      const retry = node('button', 'travel-retry', 'Retry'); retry.addEventListener('click', load); content.append(retry);
    } finally { loading = null; }
  })();
  return loading;
}
export function openTravelJournal() {
  if (!dialog.open) {previousTitle=document.title;document.title='Atlas · LinusLab';opener.focus({preventScroll:true});dialog.showModal();}
  opener.setAttribute('aria-expanded', 'true');
  document.body.classList.add('journal-open');
  document.dispatchEvent(new Event('house-entrances-reset')); load();
}
opener.addEventListener('click', openTravelJournal);
dialog.querySelector('.travel-close').addEventListener('click', () => dialog.close());
dialog.addEventListener('close', () => {
  if(document.title==='Atlas · LinusLab')document.title=previousTitle;
  opener.setAttribute('aria-expanded', 'false'); document.body.classList.remove('journal-open');
  document.querySelector('#ocean-view').focus({preventScroll:true});
  document.dispatchEvent(new Event('house-entrances-reset'));
});
// A click must start and end on the backdrop; dragging out of the sheet does not close it.
{
  let outside=false;
  const isOutside=e=>{const r=dialog.getBoundingClientRect();return e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom;};
  dialog.addEventListener('pointerdown',e=>{outside=isOutside(e)});
  dialog.addEventListener('click',e=>{if(outside&&isOutside(e))dialog.close();outside=false});
}

export function createTravelEntrance({canvas,camera,house}) {
  return createHouseEntrance({canvas,camera,house,opener,isOpen:()=>dialog.open,onOpen:openTravelJournal,labelOffsetX:-16});
}

if(['#atlas','#travelog'].includes(location.hash))openTravelJournal();
