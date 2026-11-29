import assert from 'node:assert/strict';
import * as THREE from '../dist/vendor/three.module.js';
import {createKeeperShack} from '../dist/harbour-details.js';
const box=new THREE.Box3().setFromObject(createKeeperShack()),size=box.getSize(new THREE.Vector3());
assert.ok(size.y<4.5,'Single storey plus chimney stays below one fifth of the tower');
assert.ok(size.x<6.5&&size.z<5.5,'Roof and canopy fit on the existing headland');
console.log('PASS: shack remains human-scale and fits the existing headland.');
