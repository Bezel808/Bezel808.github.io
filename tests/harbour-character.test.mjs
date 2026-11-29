import assert from 'node:assert/strict';
import * as THREE from '../dist/vendor/three.module.js';
import {createVillage,villageLots,dockRoutes} from '../dist/harbour-village.js';
import {barnSmokePose,reduceHarbourFog} from '../dist/harbour-atmosphere.js';
const village=createVillage(),shed=village.getObjectByName('repair-shed'),barn=village.getObjectByName('storehouse');
assert.equal(shed.userData.chimney,undefined,'Low workshop has no chimney');
assert.ok(barn.userData.chimney,'Barn has a smoke emitter above its chimney');
assert.ok(barn.userData.windowLights.length>=2);
assert.ok(barn.userData.windowLights.every(w=>Math.abs(w.normal[0])>.99),'Barn glazing belongs on side walls only');
for(const id of ['west-water-house','east-water-house']){const lot=villageLots.find(l=>l.id===id),front=new THREE.Vector3(0,0,1).applyAxisAngle(new THREE.Vector3(0,1,0),lot.yaw);assert.ok(id.startsWith('west')?front.x>.5:front.x<-.5,'Doors face toward their requested sides');}
// Branches meet at oblique angles and join outside the rotated house footprint.
for(const route of dockRoutes){const a=new THREE.Vector2(...route[1]).sub(new THREE.Vector2(...route[0])).normalize(),b=new THREE.Vector2(...route[2]).sub(new THREE.Vector2(...route[1])).normalize();assert.ok(Math.abs(a.dot(b))>.2&&Math.abs(a.dot(b))<.99);}
const west=villageLots.find(l=>l.id==='west-water-house'),entry=new THREE.Vector3(dockRoutes[0][0][0]-west.x,0,dockRoutes[0][0][1]-west.z).applyAxisAngle(new THREE.Vector3(0,1,0),-west.yaw);assert.ok(entry.z>west.d/2,'West gangway joins its front deck, not through a wall');
const origin=new THREE.Vector3(1,7,2);for(const time of [0,1,8,44])for(let i=0;i<20;i++){const p=barnSmokePose(time,i,origin);assert.ok(Object.values(p).every(Number.isFinite));assert.ok(p.y>=origin.y);assert.ok(p.opacity>=0&&p.opacity<.23);assert.deepEqual(p,barnSmokePose(time,i,origin),'Paused clock preserves smoke pose');}
reduceHarbourFog(village,.2);const material=shed.children.find(o=>o.material).material;const shader={fragmentShader:'#include <fog_fragment>'};material.onBeforeCompile(shader);assert.match(shader.fragmentShader,/fogFactor \* 0.200/);
console.log('PASS: barn side-only windows, chimney distinction, opposite door headings, oblique walkways, door clearance, smoke pause and reduced building fog.');
