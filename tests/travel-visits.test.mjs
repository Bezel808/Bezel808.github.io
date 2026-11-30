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

test('Travel notes sort by visit time newest first, including same-day times, without rewriting input',()=>{
 const input=[{...visit,id:'old',date:'2024-06-30T09:45'},{...visit,id:'morning',date:'2024-10-31T07:10'},{...visit,id:'evening',date:'2024-10-31T19:20'},{...visit,id:'date-only',date:'2024-10-31'}];
 assert.deepEqual(normalizeVisits(input).map(v=>v.id),['evening','morning','date-only','old']);
 assert.deepEqual(input.map(v=>v.id),['old','morning','evening','date-only']);
});
