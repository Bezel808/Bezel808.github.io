import assert from 'node:assert/strict';
import {normalizeMap} from '../dist/travel-data.js';
import '../dist/travel-map.js';
const {project,unproject,routePath}=globalThis.LinusTravelMap;
for(const [lon,lat] of [[0,0],[121.47,31.23],[-122.4,37.8],[-180,-90],[180,90]]){
 const p=project(lon,lat),q=unproject(...p);assert.ok(Math.abs(lon-q.lon)<1e-9&&Math.abs(lat-q.lat)<1e-9);
}
const map=normalizeMap({pins:[{id:'a',label:'A',lon:170,lat:25},{id:'b',lon:-170,lat:30},{id:'a',lon:0,lat:0},{id:'bad',lon:200,lat:0}],routes:[{title:'Pacific',pins:['a','missing','b']}]});
assert.equal(map.pins.length,2);assert.deepEqual(map.routes[0].pins,['a','b']);
const d=routePath(map.pins.map(p=>project(p.lon,p.lat)));
assert.equal(d.split('M').length-1,2,'Cross-dateline journeys split at map edges');
assert.ok(!/NaN|Infinity/.test(d));assert.equal(routePath([]),'');assert.equal(routePath([[0,0]]),'');
assert.deepEqual(normalizeMap(null),{pins:[],routes:[]});
console.log('PASS: map coordinate round-trip, invalid/duplicate pins, orphan route stops and dateline wrapping.');
