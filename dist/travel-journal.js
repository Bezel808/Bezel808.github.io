import {createHouseEntrance} from './house-entrance.js?v=20261130-single-click';
import {normalizeTravel} from './travel-data.js';

const dialog = document.querySelector('#travel-journal');
const opener = document.querySelector('#travel-door');
const content = document.querySelector('#travel-content');
const lightbox = document.querySelector('#travel-lightbox');
let data, loading, activeView = 'journal', photos = [], photoIndex = 0;
const node = (tag, className, text) => {
  const el = document.createElement(tag); if (className) el.className = className;
  if (text !== undefined) el.textContent = text; return el;
};
function imageFor(photo) {
  const img = node('img'); img.src = photo.src; img.alt = photo.alt; img.loading = 'lazy'; img.decoding = 'async';
  img.addEventListener('error', () => { img.hidden = true; img.parentElement.append(node('span', 'photo-unavailable', 'Photo unavailable')); }, {once:true});
  return img;
}
function showPhoto(index) {
  photoIndex = (index + photos.length) % photos.length;
  const photo = photos[photoIndex];
  const figure = lightbox.querySelector('figure'); figure.replaceChildren(imageFor(photo), node('figcaption', '', photo.caption || photo.trip));
  lightbox.querySelector('.photo-count').textContent = `${photoIndex + 1} / ${photos.length}`;
  for (const button of lightbox.querySelectorAll('[data-step]')) button.hidden = photos.length < 2;
  if (!lightbox.open) lightbox.showModal();
}
function photoButton(photo, index) {
  const button = node('button', 'travel-photo'); button.type = 'button';
  button.setAttribute('aria-label', `View photo: ${photo.caption || photo.alt}`);
  button.append(imageFor(photo)); button.addEventListener('click', () => showPhoto(index)); return button;
}
function render() {
  if (!data) return;
  document.querySelector('#travel-title').textContent = data.title;
  photos = data.entries.flatMap(entry => entry.photos.map(photo => ({...photo, trip:entry.title})));
  content.replaceChildren();
  for (const button of document.querySelectorAll('[data-travel-view]')) button.setAttribute('aria-pressed', String(button.dataset.travelView === activeView));
  if (activeView === 'map') {
    const section=node('div','travel-map-section');content.append(section);
    const map=globalThis.LinusTravelMap.create(section,{...data.map});
    if(data.map.pins.length){
      const places=node('div','map-places');
      for(const pin of data.map.pins){const b=node('button','',pin.label);b.addEventListener('click',()=>map.focusPin(pin.id));places.append(b)}section.append(places);
    }
    if(data.map.routes.length){const routes=node('div','map-routes');for(const r of data.map.routes)routes.append(node('span','',r.title));section.append(routes)}
    return;
  }
  if (!data.entries.length || (activeView === 'photos' && !photos.length)) {
    content.append(node('p','travel-empty',activeView === 'photos'?'No photos yet.':'No entries yet.')); return;
  }
  if (activeView === 'photos') {
    const grid = node('div', 'travel-grid'); photos.forEach((p,i) => grid.append(photoButton(p,i))); content.append(grid); return;
  }
  let offset = 0;
  for (const entry of data.entries) {
    const article = node('article', 'travel-entry');
    article.append(node('p', 'trip-meta', [entry.date, entry.location].filter(Boolean).join(' · ')), node('h3', '', entry.title));
    entry.paragraphs.forEach(p => article.append(node('p', 'trip-prose', p)));
    if (entry.photos.length) {
      const grid = node('div', 'travel-grid'); entry.photos.forEach((p,i) => grid.append(photoButton(p,offset+i))); article.append(grid);
    }
    offset += entry.photos.length; content.append(article);
  }
}
async function load() {
  if (data) return;
  if (loading) return loading;
  content.replaceChildren(node('p', 'travel-message', 'Loading…'));
  loading = (async () => {
    try {
      const response = await fetch('content/travel.json', {cache:'no-cache'});
      if (!response.ok) throw new Error('Travel content unavailable');
      data = normalizeTravel(await response.json()); render();
    } catch {
      content.replaceChildren(node('p', 'travel-message', 'Unable to load the journal.'));
      const retry = node('button', 'travel-retry', 'Retry'); retry.addEventListener('click', load); content.append(retry);
    } finally { loading = null; }
  })();
  return loading;
}
export function openTravelJournal() {
  if (!dialog.open) {opener.focus({preventScroll:true});dialog.showModal();}
  opener.setAttribute('aria-expanded', 'true');
  document.body.classList.add('journal-open');
  document.dispatchEvent(new Event('house-entrances-reset')); load();
}
opener.addEventListener('click', openTravelJournal);
dialog.querySelector('.travel-close').addEventListener('click', () => dialog.close());
dialog.addEventListener('close', () => {
  opener.setAttribute('aria-expanded', 'false'); document.body.classList.remove('journal-open');
  document.querySelector('#ocean-view').focus({preventScroll:true});
  document.dispatchEvent(new Event('house-entrances-reset'));
});
// A click must start and end on the backdrop; dragging out of the sheet does not close it.
for (const modal of [dialog,lightbox]) {
  let outside = false;
  const isOutside = e => {const r=modal.getBoundingClientRect();return e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom;};
  modal.addEventListener('pointerdown', e => {outside=isOutside(e);});
  modal.addEventListener('click', e => {if(outside&&isOutside(e)) modal.close();outside=false;});
}
for (const button of document.querySelectorAll('[data-travel-view]')) button.addEventListener('click', () => {activeView=button.dataset.travelView;render();});
lightbox.querySelector('.travel-close').addEventListener('click', () => lightbox.close());
for(const button of lightbox.querySelectorAll('[data-step]')) button.addEventListener('click', () => showPhoto(photoIndex+Number(button.dataset.step)));
lightbox.addEventListener('keydown', e => {if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();showPhoto(photoIndex+(e.key==='ArrowRight'?1:-1));}});

export function createTravelEntrance({canvas,camera,house}) {
  return createHouseEntrance({canvas,camera,house,opener,isOpen:()=>dialog.open,onOpen:openTravelJournal});
}
