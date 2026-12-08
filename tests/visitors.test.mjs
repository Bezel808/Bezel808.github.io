import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {visitorSnapshot,updateVisitors} from '../scripts/update-visitors.mjs';
import {chartGeometry} from '../tools/visitors/chart.js';
import {startTracking} from '../dist/visitor-tracking.js';
const config={code:'test-site',startedAt:'2026-12-01'},now=new Date('2026-12-08T10:10:00Z');
const raw={total:12,total_events:0,stats:[{day:'2026-12-08',daily:7},{day:'2026-12-07',daily:5}],secret:'must-not-publish',referrers:['private']};
test('Snapshot exposes only aggregate dates and counts, rejects broken numbers and calendar dates',()=>{
 const s=visitorSnapshot(raw,config,now);assert.equal(s.totalVisits,12);assert.deepEqual(s.days,[{date:'2026-12-07',visits:5},{date:'2026-12-08',visits:7}]);assert.doesNotMatch(JSON.stringify(s),/private|must-not-publish|referrers/);
 for(const daily of [-1,1.5,NaN])assert.throws(()=>visitorSnapshot({...raw,stats:[{day:'2026-12-01',daily}]},config,now));
 assert.throws(()=>visitorSnapshot({...raw,stats:[{day:'2026-02-30',daily:1}]},config,now));
 assert.throws(()=>visitorSnapshot({...raw,total_events:15},config,now));
 assert.equal(visitorSnapshot({total:0,stats:null},config,now).totalVisits,0);
});
test('Collector keeps credentials out of public data and preserves last snapshot on failure',async t=>{
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'linus-visitors-'));t.after(()=>fs.rm(root,{recursive:true,force:true}));await fs.mkdir(path.join(root,'dist/content'),{recursive:true});await fs.writeFile(path.join(root,'dist/content/analytics.json'),JSON.stringify(config));
 let calls=0;const state=await updateVisitors({root,token:'secret-test-token',now,fetcher:async(url,options)=>{calls++;assert.equal(new URL(url).hostname,'test-site.goatcounter.com');assert.equal(options.headers.Authorization,'Bearer secret-test-token');assert.equal(new URL(url).searchParams.get('include_paths'),'/');return {ok:true,json:async()=>raw};}});assert.equal(state,'ready');assert.equal(calls,1);
 const file=path.join(root,'dist/content/visitors.json'),snapshot=JSON.parse(await fs.readFile(file,'utf8'));assert.doesNotMatch(JSON.stringify(snapshot),/secret-test-token/);
 const cached=await updateVisitors({root,token:'secret-test-token',now,fetcher:async url=>{if(String(url).includes('goatcounter.com'))throw Error('private error');return {ok:true,json:async()=>snapshot};}});assert.equal(cached,'cached');assert.deepEqual(JSON.parse(await fs.readFile(file,'utf8')),snapshot);
 assert.equal(await updateVisitors({root,token:'',now,fetcher:async()=>{throw Error();}}),'unavailable');assert.equal(JSON.parse(await fs.readFile(file,'utf8')).totalVisits,null);
});
test('Chart preserves true daily coordinates, zero baseline, calendar spacing and single-day counts',()=>{
 const days=[{date:'2026-12-01',visits:0},{date:'2026-12-02',visits:8},{date:'2026-12-05',visits:0}];const g=chartGeometry(days);assert.equal(g.points[0].y,g.base);assert.equal(g.points[2].y,g.base);assert.ok(g.line.includes('C'));assert.ok(Math.abs((g.points[1].x-g.points[0].x)/(g.points[2].x-g.points[0].x)-.25)<.0001);assert.doesNotMatch(g.line,/NaN|Infinity/);assert.equal(chartGeometry([days[1]]).points.length,1);assert.equal(chartGeometry([]).line,'');
});
test('Tracking excludes local previews, DNT and automated tests; all pages share one deduplicated path',async()=>{
 let fetched=0,added=[];const document={querySelector:()=>added[0]||null,createElement:()=>({dataset:{}}),head:{append:n=>added.push(n)}};
 const options={document,location:{hostname:'bezel808.github.io'},navigator:{},fetch:async()=>{fetched++;return {ok:true,json:async()=>config};}};
 await startTracking({...options,location:{hostname:'localhost'}});await startTracking({...options,navigator:{webdriver:true}});await startTracking({...options,navigator:{doNotTrack:'1'}});assert.equal(fetched,0);
 await startTracking(options);await startTracking(options);assert.equal(added.length,1);assert.equal(added[0].dataset.goatcounter,'https://test-site.goatcounter.com/count');const settings=JSON.parse(added[0].dataset.goatcounterSettings);assert.equal(settings.path,'/');assert.equal(settings.no_events,true);assert.equal(settings.referrer,'');
});

test('An empty new account is verified without inventing visits when its root path does not exist yet',async t=>{
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'linus-visitors-empty-'));t.after(()=>fs.rm(root,{recursive:true,force:true}));await fs.mkdir(path.join(root,'dist/content'),{recursive:true});await fs.writeFile(path.join(root,'dist/content/analytics.json'),JSON.stringify(config));
 let calls=0;const state=await updateVisitors({root,token:'test-only',now,fetcher:async url=>{calls++;if(new URL(url).searchParams.has('include_paths'))return {ok:false,status:404};return {ok:true,json:async()=>({total:0,total_events:0,stats:null})};}});
 assert.equal(state,'ready');assert.equal(calls,2);const snapshot=JSON.parse(await fs.readFile(path.join(root,'dist/content/visitors.json'),'utf8'));assert.equal(snapshot.totalVisits,0);assert.deepEqual(snapshot.days,[]);
});

test('Daily snapshots follow the account midnight, retain today zero visits and exclude future days',()=>{
 const data={total:3,total_events:0,stats:[{day:'2026-12-08',daily:3},{day:'2026-12-09',daily:0},{day:'2026-12-10',daily:0}]};
 const shanghai={...config,timeZone:'Asia/Shanghai'};
 const before=visitorSnapshot(data,shanghai,new Date('2026-12-08T15:59:59Z'));
 assert.equal(before.timeZone,'Asia/Shanghai');assert.deepEqual(before.days,[{date:'2026-12-08',visits:3}]);
 const after=visitorSnapshot(data,shanghai,new Date('2026-12-08T16:00:00Z'));
 assert.deepEqual(after.days,[{date:'2026-12-08',visits:3},{date:'2026-12-09',visits:0}]);
 const utc=visitorSnapshot(data,config,new Date('2026-12-08T16:00:00Z'));
 assert.equal(utc.timeZone,'UTC');assert.deepEqual(utc.days,[{date:'2026-12-08',visits:3}]);
 assert.deepEqual(visitorSnapshot(data,config,new Date('2026-12-09T00:00:00Z')).days,after.days);
});
