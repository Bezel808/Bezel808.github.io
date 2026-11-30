import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {JSDOM} from 'jsdom';
import {geoArea,geoEquirectangular,geoPath} from 'd3-geo';
import {create,loadGeometry} from '../tools/travel-map.js';
const read=async name=>JSON.parse(await fs.readFile(new URL('../dist/assets/map/'+name,import.meta.url),'utf8'));
test('All country/province files have unique stable identifiers and correctly wound, renderable geometry',async()=>{
 const world=await read('world.geojson');const ids=new Set();
 for(const country of world.features){assert.equal(ids.has(country.properties.id),false);ids.add(country.properties.id);assert.ok(geoArea(country)<2*Math.PI);const regions=await read('adm1/'+country.properties.id+'.geojson');const regionIds=new Set();for(const f of regions.features){assert.equal(regionIds.has(f.properties.id),false);regionIds.add(f.properties.id);assert.equal(f.properties.country,country.properties.id);assert.ok(geoArea(f)<2*Math.PI);}}
 for(const id of ['CHN','JPN','USA','RUS','FJI']){const data=await read('adm1/'+id+'.geojson'),p=geoEquirectangular().fitSize([1000,560],data),d=geoPath(p)(data);assert.ok(d.length>100);assert.doesNotMatch(d,/NaN|Infinity/);}
});
test('Atlas lazily loads regions, caches successful data, lights up visits and ignores a stale country response',async t=>{
 const dom=new JSDOM('<main></main>');const saved={document:globalThis.document,fetch:globalThis.fetch};globalThis.document=dom.window.document;
 t.after(()=>{Object.assign(globalThis,saved);dom.window.close()});const calls=[];let releaseJapan;
 globalThis.fetch=async url=>{calls.push(url);if(url.endsWith('/JPN.geojson'))await new Promise(r=>releaseJapan=r);return {ok:true,json:()=>read(url.replace('/unit-atlas/',''))}};
 const china=await read('adm1/CHN.geojson'),hubei=china.features.find(f=>f.properties.name==='Hubei');
 const v={id:'test',country:'CHN',region:hubei.properties.id,lat:30.5,lon:114.3,date:'2026-11-30',comment:'Test'};
 const main=document.querySelector('main');let picked=null;const atlas=await create(main,{base:'/unit-atlas/',visits:[v],onPick:value=>picked=value});
 assert.deepEqual(calls,['/unit-atlas/world.geojson']);assert.equal(main.querySelector('.map-area.visited').dataset.area,'CHN');
 await atlas.showCountry('CHN');assert.ok(main.querySelector('[data-layer="countries"] [data-area="JPN"]'),'Neighbouring countries remain on the map');assert.equal(main.querySelectorAll('.map-province.visited').length,1);assert.equal(main.querySelector('.map-province.visited').dataset.area,hubei.properties.id);
 const select=main.querySelector('[aria-label="Province or state"]');select.value=hubei.properties.id;select.dispatchEvent(new dom.window.Event('change'));assert.equal(picked.region,hubei.properties.id);assert.equal(picked.country,'CHN');
 await atlas.showCountry('');await atlas.showCountry('CHN');assert.equal(calls.filter(u=>u.endsWith('CHN.geojson')).length,1);
 const japan=atlas.showCountry('JPN');await atlas.showCountry('USA');releaseJapan();await japan;assert.equal(atlas.getCountry(),'USA');assert.ok([...main.querySelectorAll('.map-area')].every(el=>el.getAttribute('aria-label')!=='Hubei'));assert.equal(main.querySelector('[aria-label="Country or territory"]').value,'USA');
});
test('A failed geometry request is retryable instead of permanently caching the failure',async t=>{
 const saved=globalThis.fetch;t.after(()=>globalThis.fetch=saved);let n=0;globalThis.fetch=async()=>{if(n++===0)throw Error('Offline');return {ok:true,json:async()=>({features:[]})}};
 await assert.rejects(loadGeometry('/retry-map'));assert.deepEqual(await loadGeometry('/retry-map'),{features:[]});assert.equal(n,2);
});
