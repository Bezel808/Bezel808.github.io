import assert from 'node:assert/strict';
import * as THREE from '../dist/vendor/three.module.js';
import {createVillage,createVillageGround,villageLots,shorePoint,shoreSampleCount,terrainHeight} from '../dist/harbour-village.js';
const village=createVillage();village.updateMatrixWorld(true);
function onLand(x,z){let inside=false;for(let i=0,j=shoreSampleCount-1;i<shoreSampleCount;j=i++){const a=shorePoint(i),b=shorePoint(j);if((a.y>z)!==(b.y>z)&&x<(b.x-a.x)*(z-a.y)/(b.y-a.y)+a.x)inside=!inside;}return inside;}
assert.equal(villageLots.length,5,'Five additions plus the retained keeper shack');
assert.equal(villageLots.filter(l=>l.stilt).length,2);
for(const l of villageLots){const house=village.getObjectByName(l.id);assert.ok(house);assert.equal(house.userData.buildingId,l.id);const bounds=new THREE.Box3().setFromObject(house),size=bounds.getSize(new THREE.Vector3());assert.ok(size.y<7.3,'House scale remains subordinate to the 22 m lighthouse');if(!l.stilt){for(const x of [-l.w/2,l.w/2])for(const z of [-l.d/2,l.d/2+.8]){const p=new THREE.Vector3(x,0,z).applyAxisAngle(new THREE.Vector3(0,1,0),l.yaw);assert.ok(onLand(l.x+p.x-20,l.z+p.z+17),`${l.id}: every wall and porch foot has land underneath`);assert.ok(Math.abs(terrainHeight(l.x+p.x,l.z+p.z)-3)<.015,`${l.id}: level foundation beneath each wall and porch foot`);}}else{assert.ok(!onLand(l.x-20,l.z+17),'Stilt house centre is over water');}}
// Existing structure must remain supported, including its extended canopy posts.
for(const x of [-2.75,2.5])for(const z of [-1.6,2.91]){const p=new THREE.Vector3(x,0,z).applyAxisAngle(new THREE.Vector3(0,1,0),.16);assert.ok(onLand(3.9+p.x,2+p.z),'Original keeper shack stays on ground');}
assert.ok(onLand(-1,0),'Original tower stays on land');
assert.ok(!onLand(-.6-20,1.9+17),'Boat anchor remains open water');
let meshes=0;for(const root of [village,createVillageGround()])root.traverse(o=>{if(o.isMesh){meshes++;for(const value of o.geometry.attributes.position.array)assert.ok(Number.isFinite(value),'Finite merged geometry');}});
assert.ok(meshes<60,'Static details batched rather than hundreds of new draw calls');
console.log(`PASS: six-house layout, foundation/porch support, stilt positions, boat clearance and finite geometry (${meshes} added meshes).`);

const heights=[];for(let x=-12;x<28;x+=1.5)for(let z=-44;z<-9;z+=1.5)if(onLand(x-20,z+17))heights.push(terrainHeight(x,z));
assert.ok(Math.max(...heights)-Math.min(...heights)>.35,'Visible but gentle topographic relief between building pads');
assert.ok(heights.every(h=>h>2.3&&h<3.7),'Relief stays modest');
console.log('PASS: level foundations inside a gently undulating island.');
