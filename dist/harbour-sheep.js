import * as THREE from './vendor/three.module.js';
import {shorePoint,shoreSampleCount,terrainHeight,villageLots} from './harbour-village.js';

// All positions are world coordinates. The inset shoreline leaves room for the
// animal's entire body, not just its centre, before the bank starts to slope.
const pasture=Array.from({length:shoreSampleCount},(_,i)=>{const p=shorePoint(i,-3.0);return [p.x+20,p.y-17];});
const obstacles=[...villageLots.filter(l=>!l.stilt),
 {x:19,z:-17,w:4.3,d:4.3,yaw:0}, {x:23.9,z:-15,w:6,d:6,yaw:.16},
 {x:24.2,z:-19.5,w:7,d:5,yaw:0}, // Existing pine grove.
 ...[[-8,-27],[8,-39],[20,-42]].map(([x,z])=>({x,z,w:2.1,d:2.1,yaw:0})),
 {x:13,z:-28,w:5.8,d:.3,yaw:-Math.atan2(2,4)},
 {x:-13.25,z:-27.5,w:4.8,d:.3,yaw:Math.atan2(3,1.5)},
 {x:20.5,z:-10.5,w:4,d:.3,yaw:-.32},
 {x:14.5,z:-19,w:2.5,d:1.5,yaw:0}, {x:21,z:-12,w:1.5,d:1.5,yaw:0}];
export function isSheepGround(x,z){
 let inside=false;
 for(let i=0,j=pasture.length-1;i<pasture.length;j=i++){
  const a=pasture[i],b=pasture[j];
  if((a[1]>z)!==(b[1]>z)&&x<(b[0]-a[0])*(z-a[1])/(b[1]-a[1])+a[0])inside=!inside;
 }
 if(!inside)return false;
 return !obstacles.some(p=>{const dx=x-p.x,dz=z-p.z,c=Math.cos(p.yaw),s=Math.sin(p.yaw);
  return Math.abs(c*dx-s*dz)<p.w/2+1.0&&Math.abs(s*dx+c*dz-.4)<p.d/2+1.35;});
}
function clearSegment(a,b){const n=Math.ceil(Math.hypot(b.x-a.x,b.z-a.z)/.18);for(let i=1;i<=n;i++)if(!isSheepGround(THREE.MathUtils.lerp(a.x,b.x,i/n),THREE.MathUtils.lerp(a.z,b.z,i/n)))return false;return true;}
const randomGenerator=seed=>()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
const wool=new THREE.MeshStandardMaterial({color:'#bfbfb8',roughness:1});
const dark=new THREE.MeshStandardMaterial({color:'#292a28',roughness:.94});
const earMaterial=new THREE.MeshStandardMaterial({color:'#777970',roughness:1});
const eyeMaterial=new THREE.MeshStandardMaterial({color:'#111210',roughness:.35});
const sphere=new THREE.SphereGeometry(1,10,7);
function ellipsoid(parent,material,position,scale){const mesh=new THREE.Mesh(sphere,material);mesh.position.set(...position);mesh.scale.set(...scale);parent.add(mesh);return mesh;}
function mergedEllipsoids(parts){
 const positions=[],normals=[];
 for(const [position,scale] of parts){const geo=sphere.toNonIndexed();geo.scale(...scale);geo.translate(...position);positions.push(...geo.attributes.position.array);normals.push(...geo.attributes.normal.array);geo.dispose();}
 const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));geo.setAttribute('normal',new THREE.Float32BufferAttribute(normals,3));geo.computeBoundingSphere();return geo;
}
const fleeceParts=[[[0,.93,0],[.80,.45,.39]]];
const woolRandom=randomGenerator(423);
// Shallow overlapping locks break the silhouette without becoming a pile of balls.
for(let i=0;i<32;i++){
 const x=(woolRandom()-.5)*1.35,angle=woolRandom()*Math.PI*2,ring=Math.sqrt(Math.max(.12,1-(x/.85)**2));
 fleeceParts.push([[x,.93+Math.cos(angle)*.34*ring,Math.sin(angle)*.28*ring],[.21+woolRandom()*.05,.13+woolRandom()*.025,.14+woolRandom()*.02]]);
}
const fleeceGeometry=mergedEllipsoids(fleeceParts);
const shinGeometry=mergedEllipsoids([[[0,-.135,0],[.046,.15,.047]],[[.025,-.275,0],[.075,.045,.057]]]);
const upperGeometry=new THREE.CylinderGeometry(.06,.044,.30,7);upperGeometry.translate(0,-.15,0);
function shadowMaterial(){
 const size=32,data=new Uint8Array(size*size*4);
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  const r=Math.hypot((x+.5)/size*2-1,(y+.5)/size*2-1),i=(y*size+x)*4;
  data[i]=data[i+1]=data[i+2]=0;data[i+3]=Math.round(48*Math.max(0,1-r)**2);
 }
 const map=new THREE.DataTexture(data,size,size);map.needsUpdate=true;map.magFilter=THREE.LinearFilter;map.minFilter=THREE.LinearFilter;
 return new THREE.MeshBasicMaterial({map,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1});
}
const shadowMat=shadowMaterial();
function model(index){
 const root=new THREE.Group();root.name='grazing-sheep-'+(index+1);
 const body=new THREE.Group();root.add(body);body.add(new THREE.Mesh(fleeceGeometry,wool));
 const neck=new THREE.Group();neck.position.set(.63,1.03,0);body.add(neck);
 ellipsoid(neck,dark,[.24,-.09,0],[.29,.19,.145]);
 const jaw=ellipsoid(neck,dark,[.40,-.19,0],[.16,.09,.12]);
 ellipsoid(neck,wool,[.05,.045,0],[.25,.17,.22]);
 const ears=[];for(const side of [-1,1]){
  const ear=new THREE.Group();ear.position.set(.10,.035,side*.14);ear.rotation.x=side*.18;neck.add(ear);
  ellipsoid(ear,earMaterial,[-.035,-.04,side*.13],[.16,.045,.16]);ears.push(ear);
  ellipsoid(neck,eyeMaterial,[.31,-.025,side*.137],[.024,.024,.011]);
 }
 const tail=new THREE.Group();tail.position.set(-.69,.91,0);body.add(tail);ellipsoid(tail,wool,[-.09,-.08,0],[.16,.20,.12]);
 const legs=[];
 for(const x of [-.46,.46])for(const z of [-.24,.24]){
  const hip=new THREE.Group();hip.position.set(x,.58,z);root.add(hip);hip.add(new THREE.Mesh(upperGeometry,dark));
  const knee=new THREE.Group();knee.position.y=-.30;hip.add(knee);knee.add(new THREE.Mesh(shinGeometry,dark));
  legs.push({hip,knee,x,z,phase:Math.PI*2*(x>0?(z>0?.5:0):(z>0?.25:.75))});
 }
 const shadow=new THREE.Mesh(new THREE.PlaneGeometry(2.1,1.25),shadowMat);shadow.rotation.x=-Math.PI/2;shadow.position.y=.018;root.add(shadow);
 return {root,body,neck,jaw,ears,tail,legs,shadow};
}
function grassTufts(){
 const vertices=[],random=randomGenerator(801);const material=new THREE.MeshStandardMaterial({color:'#55594f',roughness:1,side:THREE.DoubleSide});
 for(const home of sheepHomes)for(let i=0;i<24;i++){
  const angle=random()*Math.PI*2,radius=.7+random()*2.5,x=home.x+Math.cos(angle)*radius,z=home.z+Math.sin(angle)*radius;
  if(!isSheepGround(x,z))continue;
  const y=terrainHeight(x,z)+.005;
  for(let blade=0;blade<3;blade++){
   const a=random()*Math.PI*2,w=.025,h=.10+random()*.15,dx=Math.cos(a)*w,dz=Math.sin(a)*w;
   vertices.push(x-dx,y,z-dz,x+dx,y,z+dz,x+dx*2.8,y+h,z+dz*2.8);
  }
 }
 const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));geometry.computeVertexNormals();
 const mesh=new THREE.Mesh(geometry,material);mesh.name='sparse-pasture-grass';return mesh;
}
export const sheepHomes=[{x:5.6,z:-29.2},{x:10.5,z:-23.1},{x:16.7,z:-32.6}];
export function createHarbourSheep({seed=8083}={}){
 const group=new THREE.Group();group.name='island-sheep';group.add(grassTufts());const random=randomGenerator(seed);let elapsed=0;
 const animals=sheepHomes.map((home,i)=>({...model(i),home:{...home},x:home.x,z:home.z,yaw:[.4,2.3,-.8][i],scale:[1,.9,.96][i],state:i===1?'look':'graze',remaining:3+i*2.7,target:null,speed:0,step:0,bend:i===1?0:1,phase:random()*6.28}));
 for(const sheep of animals){group.add(sheep.root);sheep.root.scale.setScalar(sheep.scale);}
 function spaced(x,z,self){return animals.every(other=>other===self||Math.hypot(other.x-x,other.z-z)>1.85);}
 function chooseTarget(sheep){
  for(let i=0;i<36;i++){
   const angle=random()*Math.PI*2,d=1.3+random()*2.4,target={x:sheep.x+Math.cos(angle)*d,z:sheep.z+Math.sin(angle)*d};
   if(Math.hypot(target.x-sheep.home.x,target.z-sheep.home.z)>4.8||!spaced(target.x,target.z,sheep)||!clearSegment(sheep,target))continue;
   sheep.target=target;sheep.state='walk';sheep.remaining=20;return;
  }
  sheep.state='graze';sheep.remaining=4+random()*5;
 }
 function pose(sheep,dt){
  const {root,body,neck,jaw,ears,tail,legs}=sheep;
  const grazing=sheep.state==='graze'?1:0;sheep.bend+= (grazing-sheep.bend)*(1-Math.exp(-dt*2.8));
  const bend=sheep.bend,moving=Math.min(1,sheep.speed/.26),t=elapsed+sheep.phase;
  root.position.set(sheep.x,terrainHeight(sheep.x,sheep.z),sheep.z);root.rotation.y=sheep.yaw;
  body.position.y=Math.sin(sheep.step*2)*.012*moving+Math.sin(t*1.8)*.007;
  body.rotation.z=-.025*bend;
  neck.position.y=1.03-.27*bend;
  neck.rotation.z=-1.13*bend+Math.sin(t*3.6)*.035*bend;
  neck.rotation.y=Math.sin(t*.45)*.10*(1-bend);
  jaw.position.y=-.19+Math.sin(t*7.2)*.013*bend;
  ears.forEach((ear,i)=>{const flick=Math.max(0,Math.sin(t*.71+i*2.1))**22;ear.rotation.x=(i?1:-1)*(.18+flick*.3);});
  tail.rotation.x=Math.sin(t*1.9)*.1+Math.max(0,Math.sin(t*.5))**18*.35;
  for(const leg of legs){
   // Four-beat walk: the planted foot travels backward at body speed.
   // Only the returning foot lifts, so the sheep doesn't skate across the soil.
   const cycle=((sheep.step+leg.phase)%(Math.PI*2))/(Math.PI*2),swing=Math.max(0,(cycle-.6)/.4);
   const dx=(cycle<.6?.216-.432*cycle/.6:-.216+.432*swing*swing*(3-2*swing))*moving;
   const lift=Math.sin(swing*Math.PI)*.12*moving;
   const c=Math.cos(sheep.yaw),s=Math.sin(sheep.yaw),lx=(leg.x+dx)*sheep.scale,lz=leg.z*sheep.scale;
   const ground=(terrainHeight(sheep.x+c*lx+s*lz,sheep.z-s*lx+c*lz)-root.position.y)/sheep.scale;
   const dy=THREE.MathUtils.clamp(ground+.035+lift-.58,-.585,-.39),d=Math.min(.589,Math.hypot(dx,dy));
   leg.hip.rotation.z=Math.atan2(dx,-dy)+Math.acos(THREE.MathUtils.clamp((.30**2+d*d-.29**2)/(.6*d),-1,1));
   leg.knee.rotation.z=-(Math.PI-Math.acos(THREE.MathUtils.clamp((.30**2+.29**2-d*d)/(.174),-1,1)));
  }
  // Lay the soft contact patch on the local slope instead of floating above it.
  const c=Math.cos(sheep.yaw),s=Math.sin(sheep.yaw),h=root.position.y;
  const forward=(terrainHeight(sheep.x+c*.3,sheep.z-s*.3)-h)/.3;
  const side=(terrainHeight(sheep.x+s*.3,sheep.z+c*.3)-h)/.3;
  sheep.shadow.rotation.set(-Math.PI/2+Math.atan(side),-Math.atan(forward),0);
 }
 function update(delta){
  const dt=Math.max(0,Math.min(delta,.05));elapsed+=dt;
  for(const sheep of animals){
   if(dt>0){
    sheep.remaining-=dt;
    if(sheep.remaining<=0){
     if(sheep.state==='graze'){sheep.state='look';sheep.remaining=1.8+random()*2.2;}
     else if(sheep.state==='look')chooseTarget(sheep);
     else{sheep.state='graze';sheep.remaining=7+random()*11;}
    }
    let desiredSpeed=0;
    if(sheep.state==='walk'){
     const dx=sheep.target.x-sheep.x,dz=sheep.target.z-sheep.z,distance=Math.hypot(dx,dz);
     const angle=Math.atan2(-dz,dx),turn=Math.atan2(Math.sin(angle-sheep.yaw),Math.cos(angle-sheep.yaw));
     sheep.yaw+=THREE.MathUtils.clamp(turn,-dt*.72,dt*.72);
     desiredSpeed=(.27+sheep.scale*.06)*Math.max(0,Math.cos(turn))*Math.min(1,distance/.65);
     if(distance<.18){sheep.state='graze';sheep.remaining=7+random()*11;}
    }
    sheep.speed+=(desiredSpeed-sheep.speed)*(1-Math.exp(-dt*3));
    if(sheep.speed>.001){
     const distance=sheep.speed*dt,x=sheep.x+Math.cos(sheep.yaw)*distance,z=sheep.z-Math.sin(sheep.yaw)*distance;
     if(isSheepGround(x,z)&&spaced(x,z,sheep)){sheep.x=x;sheep.z=z;sheep.step+=distance/.72*Math.PI*2;}
     else {sheep.speed=0;sheep.state='look';sheep.remaining=1.4+random()*2;}
    }
   }
   pose(sheep,dt);
  }
 }
 update(0);
 return {group,update,animals};
}
