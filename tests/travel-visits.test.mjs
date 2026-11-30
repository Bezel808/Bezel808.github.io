import {test} from 'node:test';
import assert from 'node:assert/strict';
import {normalizeVisits} from '../dist/travel-data.js';
import {contentOnly} from '../scripts/content-update.mjs';
const visit={id:'trip-a',date:'2026-11-30T15:30',country:'CHN',region:'CHN-1819',countryName:'China',regionName:'Hubei',label:'Wuhan',lat:30.59,lon:114.3,comment:'江边散步。'};
test('Visits preserve dates, location and short notes; invalid or duplicate records fail instead of disappearing',()=>{
 assert.deepEqual(normalizeVisits([visit]),[visit]);
 for(const patch of [{date:'2026-02-30'},{date:'2026-11-30T25:00'},{country:'../'},{region:'../secret'},{lat:91},{lon:Infinity},{comment:'x'.repeat(2001)}])assert.throws(()=>normalizeVisits([{...visit,...patch}]));
 assert.throws(()=>normalizeVisits([visit,visit]));
 assert.equal(normalizeVisits([{...visit,date:'2026-01-01'}, {...visit,id:'trip-b'}])[0].id,'trip-b');
});
test('Only article text, blog images and travel records qualify for the lightweight publishing path',()=>{
 assert.equal(contentOnly(['content/posts/test.md','dist/assets/blog/image.webp','dist/content/travel.json']),true);
 for(const files of [[],['package-lock.json'],['scripts/build-blog.mjs'],['content/site.json'],['content/posts/a.md','dist/harbour.js'],['dist/assets/blog/code.js']])assert.equal(contentOnly(files),false);
});
