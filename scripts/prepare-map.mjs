// Run after downloading and simplifying the two Natural Earth sources; see assets/map/SOURCES.md.
import fs from 'node:fs/promises';
import {geoArea} from 'd3-geo';
const read=async file=>JSON.parse(await fs.readFile('.writer/map-source/'+file,'utf8'));
const world=await read('world-small.geojson'),regions=await read('adm1-small.geojson');
const collection=features=>({type:'FeatureCollection',features});
function geometry(g){
 // D3 spherical polygons use clockwise exteriors, unlike RFC 7946.
 const polygons=g.type==='Polygon'?[g.coordinates]:g.coordinates;
 for(const rings of polygons)if(geoArea({type:'Polygon',coordinates:rings})>2*Math.PI)for(const ring of rings)ring.reverse();
 return g;
}
const countries=world.features.filter(f=>f.properties.ADM0_A3!=='ATA').map(f=>({type:'Feature',properties:{id:f.properties.ADM0_A3,name:f.properties.NAME||f.properties.NAME_EN,nameZh:f.properties.NAME_ZH},geometry:geometry(f.geometry)})).sort((a,b)=>a.properties.name.localeCompare(b.properties.name,'en'));
await fs.mkdir('dist/assets/map/adm1',{recursive:true});
await fs.writeFile('dist/assets/map/world.geojson',JSON.stringify(collection(countries))+'\n');
for(const country of countries){
 const features=regions.features.filter(f=>f.properties.adm0_a3===country.properties.id).map(f=>({type:'Feature',properties:{id:'ne-'+f.properties.ne_id,name:f.properties.name_en||f.properties.name,nameZh:f.properties.name_zh||'',country:country.properties.id},geometry:geometry(f.geometry)})).sort((a,b)=>a.properties.name.localeCompare(b.properties.name,'en'));
 await fs.writeFile('dist/assets/map/adm1/'+country.properties.id+'.geojson',JSON.stringify(collection(features))+'\n');
}
console.log(`${countries.length} country files, loaded individually when selected.`);
