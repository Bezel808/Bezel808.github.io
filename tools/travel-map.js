import {geoEquirectangular,geoPath,geoCentroid,geoContains,geoGraticule10} from 'd3-geo';
const NS='http://www.w3.org/2000/svg',cache=new Map();
export const loadGeometry=url=>{
 if(!cache.has(url))cache.set(url,fetch(url).then(r=>{if(!r.ok)throw Error('Map unavailable');return r.json()}).catch(e=>{cache.delete(url);throw e}));
 return cache.get(url);
};
export const visitedAreas=visits=>({countries:new Set(visits.map(v=>v.country)),regions:new Set(visits.map(v=>v.country+':'+v.region))});
export async function create(container,{visits=[],pins=[],base='/assets/map/',onSelect,onPick,onRegion}={}){
 const make=(tag,attrs={})=>{const e=document.createElementNS(NS,tag);for(const[k,v]of Object.entries(attrs))e.setAttribute(k,v);return e};
 const el=(tag,cls,text)=>{const e=document.createElement(tag);e.className=cls||'';if(text)e.textContent=text;return e};
 const shell=el('div','world-map'),toolbar=el('div','map-toolbar'),countrySelect=el('select'),regionSelect=el('select'),status=el('span','map-status'),breadcrumb=el('button','map-breadcrumb','World atlas');
 countrySelect.setAttribute('aria-label','Country or territory');regionSelect.setAttribute('aria-label','Province or state');regionSelect.hidden=true;status.setAttribute('role','status');breadcrumb.type='button';breadcrumb.onclick=()=>showCountry('');
 const option=(value,label)=>{const o=el('option','',label);o.value=value;return o};
 const svg=make('svg',{viewBox:'0 0 1000 560',role:'group','aria-label':'Travel map',tabindex:0});
 const grid=make('path',{class:'map-graticule'}),land=make('g',{'data-layer':'countries'}),areas=make('g',{'data-layer':'provinces'}),labels=make('g',{'aria-hidden':'true',class:'map-labels'}),dots=make('g');svg.append(grid,land,areas,labels,dots);
 const controls=el('div','map-controls'),caption=el('p','map-caption','WORLD / 01'),legend=el('div','map-legend','Visited'),compass=el('div','map-compass','N');caption.setAttribute('aria-live','polite');
 const attribution=el('a','map-attribution','Natural Earth');attribution.href='https://www.naturalearthdata.com/';attribution.target='_blank';attribution.rel='noopener noreferrer';
 toolbar.append(breadcrumb,countrySelect,regionSelect,status);shell.append(svg,controls,compass,legend,attribution);container.append(toolbar,shell,caption);
 let labelLayout=new WeakMap();
 const labelFor=f=>{if(!labelLayout.has(f))labelLayout.set(f,{point:projection(geoCentroid(f)),bounds:path.bounds(f)});return labelLayout.get(f)};
 let world,country=null,regions=null,selectedRegion='',generation=0,projection,path,view=[0,0,1000,560],drag=null,moved=false,selectedPin=null,marker=null,frame=null;
 const apply=()=>{svg.setAttribute('viewBox',view.join(' '));if(projection){renderPins();renderLabels()}};
 function stop(){if(frame!==null&&globalThis.cancelAnimationFrame)cancelAnimationFrame(frame);frame=null;}
 function move(next,animate=false){stop();if(!animate||!globalThis.requestAnimationFrame||globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches){view=next;apply();return;}const initial=[...view];let start;const tick=time=>{start??=time;const t=Math.min(1,(time-start)/500),ease=1-Math.pow(1-t,3);view=initial.map((v,i)=>v+(next[i]-v)*ease);apply();if(t<1)frame=requestAnimationFrame(tick);else frame=null};frame=requestAnimationFrame(tick);}
 function frameFeature(feature){const b=path.bounds(feature),w=Math.max(25,Math.min(1000,(b[1][0]-b[0][0])*1.65> (b[1][1]-b[0][1])*1.65/.56?(b[1][0]-b[0][0])*1.65:(b[1][1]-b[0][1])*1.65/.56));return [(b[0][0]+b[1][0]-w)/2,(b[0][1]+b[1][1]-w*.56)/2,w,w*.56]}
 function zoom(factor,anchor){stop();const w=Math.max(10,Math.min(1100,view[2]*factor)),p=anchor||{x:view[0]+view[2]/2,y:view[1]+view[3]/2};move([p.x-(p.x-view[0])*w/view[2],p.y-(p.y-view[1])*w/view[2],w,w*.56]);
  if(!country&&w<430){const coords=projection.invert([p.x,p.y]),f=world.features.find(f=>geoContains(f,coords));if(f)void showCountry(f.properties.id,{fit:false});}else if(country&&w>750)void showCountry('',{fit:false});
 }
 for(const [label,text,fn]of [['Zoom in','+',()=>zoom(.72)],['Zoom out','−',()=>zoom(1.4)],['World map','↗',()=>showCountry('')]]){const b=el('button','',text);b.type='button';b.setAttribute('aria-label',label);b.onclick=fn;controls.append(b)}
 function renderPins(){dots.replaceChildren();for(const pin of visits.concat(pins).concat(marker?[{...marker,id:'draft-pin',label:'Selected location'}]:[])){
  const p=projection([pin.lon,pin.lat]);if(!p||!p.every(Number.isFinite))continue;
  const g=make('g',{transform:`translate(${p.join(' ')}) scale(${view[2]/(svg.clientWidth||1000)})`,tabindex:0,role:'button','data-pin':pin.id,'aria-label':[pin.date,pin.label||pin.regionName].filter(Boolean).join(' · '),class:selectedPin===pin.id?'selected':''});
  g.append(make('circle',{r:12,fill:'transparent'}),make('circle',{r:8,class:'pin-halo'}),make('circle',{r:3.7,class:'pin-dot'}));const title=make('title');title.textContent=[pin.date,pin.label||pin.regionName].filter(Boolean).join(' · ');g.append(title);
  const choose=()=>{selectedPin=pin.id;caption.textContent=title.textContent;renderPins();if(pin.id!=='draft-pin')onSelect?.(pin)};g.onclick=e=>{e.stopPropagation();choose()};g.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();e.stopPropagation();choose()}};dots.append(g);
 }}
 function renderLabels(){if(!world)return;labels.replaceChildren();const scale=view[2]/(svg.clientWidth||1000),occupied=[];
  const candidates=country?[(regions?.features.find(f=>f.properties.id===selectedRegion)||country),...(regions?.features||[]).filter(f=>f.properties.id!==selectedRegion),...world.features.filter(f=>f!==country)]:world.features;
  for(const f of candidates){const isRegion=!!f.properties.country;if(isRegion&&view[2]>300&&f.properties.id!==selectedRegion)continue;const p=labelFor(f).point;if(!p||p[0]<view[0]+scale*40||p[0]>view[0]+view[2]-scale*40||p[1]<view[1]+scale*35||p[1]>view[1]+view[3]-scale*35)continue;
   const b=labelFor(f).bounds;if((b[1][0]-b[0][0])/scale<44&&f.properties.id!==selectedRegion)continue;
   const text=f.properties.name,box={x:p[0]/scale,y:p[1]/scale,w:Math.min(130,text.length*5),h:20};if(occupied.some(o=>Math.abs(o.x-box.x)<(o.w+box.w)/2+10&&Math.abs(o.y-box.y)<20))continue;occupied.push(box);
   const label=make('text',{x:p[0],y:p[1],'font-size':(isRegion?10:11)*scale,'text-anchor':'middle','letter-spacing':scale*1.15,class:isRegion?'province-label':'country-label'});label.textContent=text;labels.append(label);
  }
 }
 function paint(){const lit=visitedAreas(visits);for(const shape of land.children){shape.classList.toggle('visited',lit.countries.has(shape.dataset.area));shape.classList.toggle('active-country',shape.dataset.area===country?.properties.id)}for(const shape of areas.children){shape.classList.toggle('visited',lit.regions.has(country?.properties.id+':'+shape.dataset.area));shape.classList.toggle('region-selected',shape.dataset.area===selectedRegion)}renderPins();renderLabels();}
 function drawWorld(){land.replaceChildren();grid.setAttribute('d',path(geoGraticule10()));for(const f of world.features){const p=f.properties,shape=make('path',{d:path(f)||'',class:'map-country map-area','data-area':p.id,tabindex:0,role:'button','aria-label':p.name});const title=make('title');title.textContent=p.name;shape.append(title);shape.onclick=()=>{if(!moved)void showCountry(p.id)};shape.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();void showCountry(p.id)}};land.append(shape)}paint();}
 function drawRegions(){areas.replaceChildren();for(const f of regions?.features||[]){const p=f.properties,shape=make('path',{d:path(f)||'',class:'map-province map-area','data-area':p.id,tabindex:0,role:'button','aria-label':p.name});const title=make('title');title.textContent=p.name;shape.append(title);
  shape.onclick=e=>{if(moved)return;chooseRegion(p.id);if(onPick){const q=point(e);pick(f,projection.invert([q.x,q.y]))}};shape.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();chooseRegion(p.id);if(onPick)pick(f,geoCentroid(f))}};areas.append(shape)}paint();}
 function pick(feature,coords){const value={country:country.properties.id,countryName:country.properties.name,region:feature.properties.id,regionName:feature.properties.name,lon:+coords[0].toFixed(5),lat:+coords[1].toFixed(5)};marker=value;renderPins();onPick?.(value);}
 function chooseRegion(id){selectedRegion=id;regionSelect.value=id;paint();const region=regions?.features.find(f=>f.properties.id===id);caption.textContent=region?region.properties.name:country?.properties.name||'World atlas';onRegion?.(country?.properties.id||'',id);}
 async function showCountry(id,{fit=true}={}){const ticket=++generation;country=world.features.find(f=>f.properties.id===id)||null;regions=null;selectedRegion='';countrySelect.value=country?.properties.id||'';regionSelect.hidden=true;marker=null;areas.replaceChildren();onRegion?.(country?.properties.id||'','');breadcrumb.textContent=country?'World /':'World atlas';
  // Preserve the world layer at every scale; move the longitude seam for dateline-spanning countries.
  if(!country){if(fit&&projection.rotate()[0]!==0){projection.rotate([0,0]).fitExtent([[40,50],[960,510]],world);labelLayout=new WeakMap();drawWorld();}if(fit)move([0,0,1000,560],true);paint();status.textContent='';caption.textContent='WORLD / 01';return;}
  const selected=country;if(fit){const bounds=path.bounds(selected);if(bounds[1][0]-bounds[0][0]>600){projection.rotate([-geoCentroid(selected)[0],0]).fitExtent([[40,50],[960,510]],world);labelLayout=new WeakMap();drawWorld();}move(frameFeature(selected),true);}paint();status.textContent='Loading…';caption.textContent=selected.properties.name;
  try{const loaded=await loadGeometry(base+'adm1/'+selected.properties.id+'.geojson');if(ticket!==generation)return;regions=loaded;if(loaded.features.length){drawRegions();regionSelect.replaceChildren(option('','All regions'),...loaded.features.map(f=>option(f.properties.id,f.properties.name)));regionSelect.hidden=false;status.textContent='';}else status.textContent='No province-level boundaries available';}
  catch{if(ticket!==generation)return;status.textContent='Regions unavailable · choose the country to retry';}
 }
 function point(e){const p=svg.createSVGPoint();p.x=e.clientX;p.y=e.clientY;return p.matrixTransform(svg.getScreenCTM().inverse())}
 countrySelect.onchange=()=>showCountry(countrySelect.value);regionSelect.onchange=()=>{chooseRegion(regionSelect.value);const f=regions?.features.find(f=>f.properties.id===selectedRegion);if(f){move(frameFeature(f),true);if(onPick)pick(f,geoCentroid(f));}};
 svg.addEventListener('pointerdown',e=>{if(e.button!==0||e.target.closest('[data-pin]'))return;stop();drag={x:e.clientX,y:e.clientY,view:[...view]};moved=false});
 svg.addEventListener('pointermove',e=>{if(!drag)return;const dx=e.clientX-drag.x,dy=e.clientY-drag.y;if(Math.hypot(dx,dy)>6)moved=true;if(moved){svg.setPointerCapture(e.pointerId);const scale=svg.getScreenCTM().a;view=[drag.view[0]-dx/scale,drag.view[1]-dy/scale,view[2],view[3]];apply()}});
 for(const event of ['pointerup','pointercancel','lostpointercapture','pointerleave'])svg.addEventListener(event,()=>{drag=null});
 svg.addEventListener('wheel',e=>{e.preventDefault();zoom(e.deltaY>0?1.12:.89,point(e))},{passive:false});
 svg.addEventListener('keydown',e=>{if(e.target!==svg)return;if(e.key==='+'||e.key==='=')zoom(.72);else if(e.key==='-')zoom(1.4);else if(e.key.startsWith('Arrow')){stop();const step=view[2]/10;view[0]+=e.key==='ArrowRight'?step:e.key==='ArrowLeft'?-step:0;view[1]+=e.key==='ArrowDown'?step:e.key==='ArrowUp'?-step:0;apply()}else return;e.preventDefault()});
 status.textContent='Loading atlas…';try{world=await loadGeometry(base+'world.geojson');projection=geoEquirectangular().fitExtent([[40,50],[960,510]],world);path=geoPath(projection);countrySelect.replaceChildren(option('','Explore a country'),...world.features.map(f=>option(f.properties.id,f.properties.name)));drawWorld();await showCountry('');}catch(e){status.textContent='Map unavailable. Refresh to retry.';throw e;}
 return {setData(next){visits=next;paint()},showCountry,async focusVisit(v){if(country?.properties.id!==v.country)await showCountry(v.country);chooseRegion(v.region);selectedPin=v.id;paint()},setMarker(value){marker=value;renderPins()},getCountry:()=>country?.properties.id||''};
}
globalThis.LinusTravelAtlas={create,loadGeometry,visitedAreas};
