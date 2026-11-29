import assert from 'node:assert/strict';
import {FishSchool} from '../dist/fish-school.js';
const event={seed:808,count:220};
const a=new FishSchool(event),b=new FishSchool(event);
const start=a.members.map(f=>({...f}));
for(let frame=1;frame<=600;frame++){
 a.update(frame/60);
 for(const f of a.members){
  assert.ok(Number.isFinite(f.x+f.y+f.z+f.tail));
  assert.ok(f.y<=-1.7&&f.y>=-10.5,'Never intersects the water surface');
  assert.ok(Math.hypot(f.vx,f.vy,f.vz)<=3.75001,'Bounded swim speed');
 }
}
for(let frame=1;frame<=300;frame++)b.update(frame/30);
for(let i=0;i<a.members.length;i++){
 assert.ok(Math.abs(a.members[i].x-b.members[i].x)<1e-8,'30/60 fps must yield the same trajectory');
 assert.ok(Math.abs(a.members[i].z-b.members[i].z)<1e-8);
}
const snapshot=JSON.stringify(a.members);a.update(10);assert.equal(JSON.stringify(a.members),snapshot,'Paused simulation is unchanged');
const displacement=a.members.map((f,i)=>f.z-start[i].z);
assert.ok(Math.max(...displacement)-Math.min(...displacement)>2,'Individual trajectories cannot be one rigid translation');
assert.ok(a.members.some(f=>Math.abs(f.vz)>.3),'Fish turn along their curved migration corridor');
// Changing a nearby fish must change its neighbour's steering, rather than simply
// drawing independently prescribed sine paths.
const c=new FishSchool(event),d=new FishSchool(event);
d.members[1].x=d.members[0].x+.3;d.members[1].y=d.members[0].y;d.members[1].z=d.members[0].z+.2;
c.update(.1);d.update(.1);
assert.ok(Math.abs(c.members[0].vz-d.members[0].vz)>.001,'Local separation responds to neighbour positions');
console.log('PASS: neighbour-driven steering, independent curved tracks, depth/speed limits, pause and frame-rate independence.');
