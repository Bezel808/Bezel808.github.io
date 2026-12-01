import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Vector3} from '../dist/vendor/three.module.js';
import {createHarbourSheep,isSheepGround} from '../dist/harbour-sheep.js';
import {terrainHeight} from '../dist/harbour-village.js';

test('An adult and two lambs remain safe while grazing, following and occasionally hopping',()=>{
 const flock=createHarbourSheep(),states=flock.animals.map(()=>new Set()),origins=flock.animals.map(s=>[s.x,s.z]);
 assert.deepEqual(flock.animals.map(s=>s.lamb),[false,true,true]);
 assert.equal(flock.animals[0].scale,.8);assert.ok(flock.animals.slice(1).every(s=>s.scale<.8*.7));
 const moved=[false,false,false],grazing=[0,0,0];
 for(let frame=0;frame<18000;frame++){
  flock.update(.05);
  for(const [i,s] of flock.animals.entries()){
   assert.ok(isSheepGround(s.x,s.z),'Stay on safe inset ground');states[i].add(s.state);
   if(['graze','nibble-step'].includes(s.state))grazing[i]++;
   if(Math.hypot(s.x-origins[i][0],s.z-origins[i][1])>.6)moved[i]=true;
   for(const t of flock.animals)if(s!==t)assert.ok(Math.hypot(s.x-t.x,s.z-t.z)>.75*(s.scale+t.scale)+.149,'No overlapping sheep');
   assert.ok(Number.isFinite(s.root.position.y));assert.ok(s.hopHeight>=0&&s.hopHeight<=.12);
   assert.ok(Math.abs(s.root.position.y+s.shadow.position.y*s.scale-terrainHeight(s.x,s.z)-.018)<1e-8,'Hop shadow stays on the ground');
  }
 }
 assert.deepEqual(moved,[true,true,true]);
 for(const count of grazing)assert.ok(count>18000*.6,'Most of the time is quietly spent grazing');
 for(const state of states)for(const expected of ['graze','look','walk','nibble-step'])assert.ok(state.has(expected));
 assert.equal(states[0].has('hop'),false);
 for(const state of states.slice(1)){assert.ok(state.has('follow'));assert.ok(state.has('hop'));}
 assert.ok(flock.animals.slice(1).every(s=>s.hopCount<12),'Hops stay rare, not a repeated bouncing loop');
 for(const [x,z] of [[19,-17],[23.9,-15],[-4.5,-24.9],[2.65,-35.5],[12.8,-45.86],[0,0]])assert.equal(isSheepGround(x,z),false);
});
test('A separated lamb looks up before returning to its parent around the fence',()=>{
 const flock=createHarbourSheep(),[adult,lamb]=flock.animals;
 adult.remaining=150;adult.nextNibble=Infinity;lamb.x=13;lamb.z=-24;lamb.followAfter=0;
 assert.ok(isSheepGround(lamb.x,lamb.z));flock.update(.05);assert.equal(lamb.state,'look');assert.equal(lamb.lookPurpose,'follow');
 const states=new Set();for(let i=0;i<1800;i++){flock.update(.05);states.add(lamb.state);}
 assert.ok(states.has('follow'));assert.ok(Math.hypot(lamb.x-adult.x,lamb.z-adult.z)<4,'Lamb rejoins the family without teleporting');
});
test('Pausing freezes movement and individual ear, tail and hop clocks',()=>{
 const flock=createHarbourSheep();for(let i=0;i<2000;i++)flock.update(.05);
 const snapshot=()=>JSON.stringify(flock.animals.map(s=>({x:s.x,z:s.z,yaw:s.yaw,state:s.state,remaining:s.remaining,step:s.step,head:s.neck.rotation.toArray(),jaw:s.jaw.position.toArray(),ears:s.ears.map(e=>e.rotation.toArray()),tail:s.tail.rotation.toArray(),nextEar:s.nextEar,tailStart:s.tailStart,hopAge:s.hopAge,hopHeight:s.hopHeight,root:s.root.position.toArray()})));
 const before=snapshot();for(let i=0;i<100;i++)flock.update(0);assert.equal(snapshot(),before);
});

test('Every leg is one pointed pyramid; gait preserves the rigid shape and planted tip',()=>{
 const flock=createHarbourSheep();
 for(const sheep of flock.animals)for(const leg of sheep.legs){
  assert.equal(leg.hip.children.length,1);const mesh=leg.hip.children[0];assert.ok(mesh.isMesh);
  assert.equal(mesh.geometry.attributes.position.count,5);assert.equal(mesh.geometry.index.count,18);
  assert.equal(leg.knee,undefined);assert.deepEqual(mesh.scale.toArray(),[1,1,1]);
 }
 for(let i=0;i<600;i++)flock.update(.05);
 for(const sheep of flock.animals)for(const leg of sheep.legs){assert.ok(Number.isFinite(leg.hip.rotation.z));assert.ok(Math.abs(leg.hip.rotation.z)<.4);assert.deepEqual(leg.hip.children[0].scale.toArray(),[1,1,1]);}
});


test('The adult and lower-headed lambs keep their faces and rigid foot tips above uneven ground',()=>{
 const point=new Vector3();
 for(const seed of [8083,17,2026]){
  const flock=createHarbourSheep({seed});
  for(let frame=0;frame<12000;frame++){
   flock.update(.05);if(frame%5)continue;flock.group.updateMatrixWorld(true);
   for(const sheep of flock.animals){
    const positions=sheep.jaw.geometry.attributes.position;
    for(let i=0;i<positions.count;i++){
     point.fromBufferAttribute(positions,i).applyMatrix4(sheep.jaw.matrixWorld);
     assert.ok(point.y>terrainHeight(point.x,point.z),`Face stays above grass during ${sheep.state}`);
    }
    for(const leg of sheep.legs){
     const mesh=leg.hip.children[0];point.fromBufferAttribute(mesh.geometry.attributes.position,4).applyMatrix4(mesh.matrixWorld);
     assert.ok(point.y>terrainHeight(point.x,point.z),'Pyramid tip follows the ground without sinking');
    }
   }
  }
 }
});
