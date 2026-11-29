import * as THREE from './vendor/three.module.js';
import {AbyssSchedule,smooth} from './abyss-events.js';
import {FishSchool} from './fish-school.js';
export function createUnderwater(renderer,camera){
 const scene=new THREE.Scene(),schedule=new AbyssSchedule(),target=new THREE.WebGLRenderTarget(768,512,{type:THREE.HalfFloatType,depthBuffer:true});
 const uniform={texture:{value:target.texture},active:{value:0},texel:{value:new THREE.Vector2(1/768,1/512)}};
 // A spindle body, paired fins and a broad tail; all fish share one instanced draw call.
 const pts=[[.65,0,0],[-.48,0,0],[0,.11,0],[0,-.10,0],[0,0,.15],[0,0,-.15],[-.86,0,.23],[-.86,0,-.23],[-.42,0,0],[.05,.015,.13],[-.18,.005,.30],[-.2,.005,.08],[.05,.015,-.13],[-.18,.005,-.30],[-.2,.005,-.08]];
 const tri=[0,2,4,0,4,3,0,3,5,0,5,2,1,4,2,1,3,4,1,5,3,1,2,5,6,7,8,9,10,11,12,14,13];
 const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(pts.flat(),3));geometry.setIndex(tri);geometry.computeVertexNormals();
 const fishUniforms={uFade:{value:0}};
 const swim=new THREE.InstancedBufferAttribute(new Float32Array(280*2),2);swim.setUsage(THREE.DynamicDrawUsage);geometry.setAttribute('aSwim',swim);
 const fishMaterial=new THREE.ShaderMaterial({transparent:true,depthWrite:false,side:THREE.DoubleSide,uniforms:fishUniforms,vertexShader:`attribute vec2 aSwim;varying float vDepth;varying float vShade;void main(){vec3 p=position;float tail=1.-smoothstep(-.86,.48,p.x);p.z+=sin(aSwim.x-p.x*3.5)*(.035+aSwim.y*.012)*tail*tail;p.x-=tail*.02*(1.-cos(aSwim.x));vec4 w=modelMatrix*instanceMatrix*vec4(p,1.);vDepth=-w.y;vShade=normal.y;gl_Position=projectionMatrix*viewMatrix*w;}`,fragmentShader:`uniform float uFade;varying float vDepth,vShade;void main(){float alpha=.75*exp(-vDepth*.18)*uFade;float silver=.013+max(vShade,0.)*.02;gl_FragColor=vec4(vec3(silver),alpha);}`});
 const fish=new THREE.InstancedMesh(geometry,fishMaterial,280);fish.instanceMatrix.setUsage(THREE.DynamicDrawUsage);fish.frustumCulled=false;fish.visible=false;scene.add(fish);
 let school=null,lastEvent=null,visible=false;
 const transform=new THREE.Object3D(),savedClear=new THREE.Color(),direction=new THREE.Vector3(),forward=new THREE.Vector3(1,0,0);
 const local=['127.0.0.1','localhost'].includes(location.hostname),query=new URLSearchParams(location.search);
 const preview=local?query.get('sea-preview'):null,previewAge=Number(query.get('sea-age')||0);
 if(preview==='fish'){schedule.active=schedule.create(-Math.max(0,Math.min(previewAge,28)));schedule.active.x=0;schedule.active.z=0;schedule.active.duration=28;}
 function resize(){const w=Math.min(innerWidth,900),h=Math.round(w*innerHeight/innerWidth);target.setSize(w,h);uniform.texel.value.set(1/w,1/h)}resize();
 function update(time){
  const result=schedule.update(time),e=result.event;visible=Boolean(e);uniform.active.value=visible?1:0;fish.visible=visible;
  if(!e){lastEvent=null;return;}
  const age=time-e.start;
   if(lastEvent!==e){school=new FishSchool(e);fish.count=school.members.length;}
   school.update(age);
   const heading=e.angle+(e.direction<0?Math.PI:0),dx=Math.cos(heading),dz=Math.sin(heading);
   fishUniforms.uFade.value=smooth(age/3.5)*smooth((e.duration-age)/4);
   school.members.forEach((f,i)=>{
    transform.position.set(e.x+dx*f.x-dz*f.z,f.y,e.z+dz*f.x+dx*f.z);
    direction.set(dx*f.vx-dz*f.vz,f.vy,dz*f.vx+dx*f.vz).normalize();
    transform.quaternion.setFromUnitVectors(forward,direction);transform.rotateX(f.bank);
    transform.scale.setScalar(f.scale);transform.updateMatrix();fish.setMatrixAt(i,transform.matrix);
    swim.setXY(i,f.tail,Math.hypot(f.vx,f.vy,f.vz));
   });fish.instanceMatrix.needsUpdate=true;swim.needsUpdate=true;
  lastEvent=e;
  // A local QA readout; absent from published pages and never alters encounter timing.
  if(local){document.querySelector('#sea').dataset.encounter=e.kind;document.querySelector('#sea').dataset.encounterAge=age.toFixed(2);}
 }
 function render(){if(!visible)return;renderer.getClearColor(savedClear);const alpha=renderer.getClearAlpha();renderer.setClearColor(0x000000,0);renderer.setRenderTarget(target);renderer.clear();renderer.render(scene,camera);renderer.setRenderTarget(null);renderer.setClearColor(savedClear,alpha);}
 return {uniform,update,render,resize};
}
