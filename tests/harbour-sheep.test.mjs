import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHarbourSheep,isSheepGround} from '../dist/harbour-sheep.js';

test('Three sheep graze and wander without entering buildings, the sea or each other',()=>{
 const flock=createHarbourSheep(),states=flock.animals.map(()=>new Set()),origins=flock.animals.map(s=>[s.x,s.z]);
 assert.equal(flock.animals.length,3);
 const moved=[false,false,false];
 for(let frame=0;frame<12000;frame++){
  flock.update(.05);
  for(const [i,s] of flock.animals.entries()){
   assert.ok(isSheepGround(s.x,s.z),'Stay on safe inset ground');states[i].add(s.state);
   if(Math.hypot(s.x-origins[i][0],s.z-origins[i][1])>.6)moved[i]=true;
   for(const t of flock.animals)if(s!==t)assert.ok(Math.hypot(s.x-t.x,s.z-t.z)>1.84,'No overlapping sheep');
   assert.ok(Number.isFinite(s.root.position.y));
  }
 }
 assert.deepEqual(moved,[true,true,true]);
 for(const state of states)assert.deepEqual([...state].sort(),['graze','look','walk']);
 for(const [x,z] of [[19,-17],[23.9,-15],[-4.5,-24.9],[2.65,-35.5],[12.8,-45.86],[0,0]])assert.equal(isSheepGround(x,z),false);
});
test('Pausing freezes sheep as well as their grazing pose',()=>{
 const flock=createHarbourSheep();for(let i=0;i<300;i++)flock.update(.05);
 const snapshot=()=>JSON.stringify(flock.animals.map(s=>({x:s.x,z:s.z,yaw:s.yaw,state:s.state,remaining:s.remaining,step:s.step,head:s.neck.rotation.toArray(),jaw:s.jaw.position.toArray(),ears:s.ears.map(e=>e.rotation.toArray())})));
 const before=snapshot();for(let i=0;i<100;i++)flock.update(0);assert.equal(snapshot(),before);
});
