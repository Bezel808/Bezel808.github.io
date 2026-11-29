import assert from 'node:assert/strict';
import {AbyssSchedule} from '../dist/abyss-events.js';
const schedule=new AbyssSchedule(()=>.5);
assert.equal(schedule.update(19).event,null);
let fish=schedule.update(27).event;assert.equal(fish.kind,'fish');assert.ok(fish.count>=170&&fish.count<=270);
assert.equal(schedule.update(27).event,fish,'Pause must not reschedule');
let end=fish.start+fish.duration;schedule.update(end);
assert.ok(schedule.nextFish-end>=58&&schedule.nextFish-end<=105);
assert.equal(schedule.update(end+57).event,null);
for(const r of [0,.2,.8,.99999]){const a=new AbyssSchedule(()=>r);assert.ok(a.nextFish>=20&&a.nextFish<=34);}
for(let time=0;time<7200;time++)assert.ok(schedule.update(time).event?.kind!=='eye','Shelved eye must never be scheduled');
console.log('PASS: sparse fish encounters, pause stability, long rest periods, no eye events.');
