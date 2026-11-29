import * as THREE from './vendor/three.module.js';

// Keep a trace of aerial perspective on buildings without washing out their joinery.
export function reduceHarbourFog(root,strength=.20){const seen=new Set();root.traverse(o=>{for(const mat of (o.material?(Array.isArray(o.material)?o.material:[o.material]):[])){if(seen.has(mat)||mat.isShaderMaterial)continue;seen.add(mat);const previousCompile=mat.onBeforeCompile.bind(mat),previousKey=mat.customProgramCacheKey();mat.onBeforeCompile=(shader,renderer)=>{previousCompile(shader,renderer);shader.fragmentShader=shader.fragmentShader.replace('#include <fog_fragment>',THREE.ShaderChunk.fog_fragment.replace('fogFactor );',`fogFactor * ${strength.toFixed(3)} );`));};mat.customProgramCacheKey=()=>`${previousKey}|harbour-fog-${strength}`;mat.needsUpdate=true;}});}

export function barnSmokePose(time,index,origin){
 const age=(time/8.5+index/20)%1;
 const drift=age*age;
 return {age,x:origin.x+drift*3.8+Math.sin(time*.52+index*.8)*age*.27,y:origin.y+age*4.4,z:origin.z+drift*.55+Math.sin(time*.34+index)*age*.19,size:.22+age*2.0,opacity:Math.min(1,age/.12)*Math.pow(1-age,1.6)*.22};
}

export function createHarbourAtmosphere(scene,village,keeperShack,glowMap){
 scene.updateMatrixWorld(true);
 const lamps=[];
 for(const house of [...village.children.filter(o=>o.userData.buildingId),keeperShack]){
  const windows=house.userData.windowLights??[];
  for(const window of windows){
   const material=new THREE.SpriteMaterial({map:glowMap,color:'#ededdf',transparent:true,opacity:.22,depthWrite:false,depthTest:true,blending:THREE.AdditiveBlending,fog:false});
   const halo=new THREE.Sprite(material);halo.name='soft-window-halo';halo.position.fromArray(window.position);halo.scale.setScalar(window.width*2.8);house.add(halo);
   const normal=new THREE.Vector3(...window.normal),p=new THREE.Vector3(),n=new THREE.Vector3(),view=new THREE.Vector3();
   halo.onBeforeRender=(_renderer,_scene,camera)=>{halo.getWorldPosition(p);n.copy(normal).transformDirection(house.matrixWorld);view.copy(camera.position).sub(p).normalize();material.opacity=.27*THREE.MathUtils.smoothstep(view.dot(n),.02,.48);};
   lamps.push(halo);
  }
  if(windows.length){const first=windows[0],normal=new THREE.Vector3(...first.normal);const light=new THREE.PointLight('#eeeeea',1.25,3.8,2);light.position.fromArray(first.position).addScaledVector(normal,.22);house.add(light);}
 }
 // Soft overlapping puffs follow the same paused simulation clock as the sea.
 const barn=village.getObjectByName('storehouse');
 const origin=barn.localToWorld(new THREE.Vector3(...barn.userData.chimney));
 const smokeCanvas=document.createElement('canvas');smokeCanvas.width=smokeCanvas.height=128;const ctx=smokeCanvas.getContext('2d');const cloud=ctx.createRadialGradient(64,64,0,64,64,64);cloud.addColorStop(0,'rgba(255,255,255,.85)');cloud.addColorStop(.28,'rgba(255,255,255,.65)');cloud.addColorStop(.62,'rgba(255,255,255,.22)');cloud.addColorStop(1,'rgba(255,255,255,0)');ctx.fillStyle=cloud;ctx.fillRect(0,0,128,128);const smokeMap=new THREE.CanvasTexture(smokeCanvas);
 const smoke=[];for(let i=0;i<20;i++){const sprite=new THREE.Sprite(new THREE.SpriteMaterial({map:smokeMap,color:'#d5d5d0',transparent:true,depthWrite:false,depthTest:true,opacity:0,fog:true}));sprite.name='barn-chimney-smoke';scene.add(sprite);smoke.push(sprite);}
 function update(time){for(let i=0;i<smoke.length;i++){const pose=barnSmokePose(time,i,origin),sprite=smoke[i];sprite.position.set(pose.x,pose.y,pose.z);sprite.scale.set(pose.size*1.18,pose.size,1);sprite.material.opacity=pose.opacity;sprite.material.rotation=.12*Math.sin(time*.2+i);}}
 update(0);return {update,lamps,smoke};
}
