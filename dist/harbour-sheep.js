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
// Broad, continuous facets carry the fleece silhouette: no stacked wool balls.
const wool=new THREE.MeshStandardMaterial({color:'#cecec8',roughness:1,flatShading:true});
const dark=new THREE.MeshStandardMaterial({color:'#292a28',roughness:1,flatShading:true});
const earMaterial=new THREE.MeshStandardMaterial({color:'#363733',roughness:1,flatShading:true});
const fleeceGeometry=new THREE.IcosahedronGeometry(1,1);
fleeceGeometry.scale(.81,.45,.43);fleeceGeometry.translate(-.03,.73,0);
// One solid, four-sided pyramid per leg, with its broad end buried in the fleece.
// There is no separate shin, knee or hoof; the entire silhouette swings as a unit.
const legGeometry=new THREE.BufferGeometry();
legGeometry.setAttribute('position',new THREE.Float32BufferAttribute([
 -.105,.13,-.095, .105,.13,-.095, .105,.13,.095, -.105,.13,.095, 0,-.40,0
],3));
legGeometry.setIndex([0,2,1,0,3,2,0,1,4,1,2,4,2,3,4,3,0,4]);legGeometry.computeVertexNormals();
function facetedMesh(parent,geometry,material,position=[0,0,0],scale=[1,1,1]){
 const mesh=new THREE.Mesh(geometry,material);mesh.position.set(...position);mesh.scale.set(...scale);parent.add(mesh);return mesh;
}
// Three angular cross-sections make a long, downturned face with a blunt muzzle.
function faceGeometry(){
 const vertices=[],indices=[];
 for(const [x,cy,h,w] of [[0,-.035,.15,.15],[.23,-.14,.18,.135],[.37,-.235,.095,.095]])
  vertices.push(x,cy+h,-w,x,cy+h,w,x,cy-h,w,x,cy-h,-w);
 indices.push(0,2,1,0,3,2,8,9,10,8,10,11);
 for(let r=0;r<2;r++)for(let j=0;j<4;j++){const a=r*4+j,b=r*4+(j+1)%4;indices.push(a,b,a+4,b,b+4,a+4);}
 const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));geometry.setIndex(indices);geometry.computeVertexNormals();return geometry;
}
const headGeometry=faceGeometry();
function earGeometry(side){
 const vertices=[0,0,0,.08,-.01,side*.08,-.08,-.05,side*.21,-.12,.035,side*.09,-.02,-.045,side*.10];
 const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
 geometry.setIndex(side<0?[0,1,2,0,2,3,0,4,1,1,4,2,2,4,3,3,4,0]:[0,2,1,0,3,2,0,1,4,1,2,4,2,3,4,3,0,4]);geometry.computeVertexNormals();return geometry;
}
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
 const neck=new THREE.Group();neck.position.set(.59,.88,0);body.add(neck);
 const jaw=facetedMesh(neck,headGeometry,dark);
 const ears=[];for(const side of [-1,1]){
  const ear=new THREE.Group();ear.position.set(.035,.035,side*.13);neck.add(ear);
  facetedMesh(ear,earGeometry(side),earMaterial);ears.push(ear);
 }
 const tail=new THREE.Group();tail.position.set(-.76,.70,0);body.add(tail);
 const tailMesh=facetedMesh(tail,new THREE.ConeGeometry(.09,.21,4),wool,[-.025,-.06,0]);tailMesh.rotation.z=-.6;
 const legs=[];
 for(const x of [-.43,.43])for(const z of [-.21,.21]){
  const hip=new THREE.Group();hip.position.set(x,.40,z);root.add(hip);hip.add(new THREE.Mesh(legGeometry,dark));
  legs.push({hip,x,z,phase:Math.PI*2*(x>0?(z>0?.5:0):(z>0?.25:.75))});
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
export const sheepHomes=[{x:5.6,z:-29.2},{x:8.2,z:-31.5},{x:3.3,z:-28}];
// A small, lazy navigation graph is only used when a lamb must get around a
// building or fence. Everyday grazing uses short, validated local paths.
let navigation;
function findRoute(start,goal){
 if(clearSegment(start,goal))return [goal];
 if(!navigation){
  navigation=[];const cells=new Map();
  for(let x=-15;x<=29;x++)for(let z=-51;z<=-10;z++)if(isSheepGround(x,z)){
   const point={x,z,links:[]};cells.set(x+','+z,point);navigation.push(point);
  }
  for(const point of navigation)for(const [dx,dz] of [[-1,0],[1,0],[0,-1],[0,1],[-1,-1],[-1,1],[1,-1],[1,1]]){
   const other=cells.get((point.x+dx)+','+(point.z+dz));if(other&&clearSegment(point,other))point.links.push(other);
  }
 }
 const nearest=p=>navigation.filter(n=>Math.hypot(n.x-p.x,n.z-p.z)<2&&clearSegment(p,n)).sort((a,b)=>Math.hypot(a.x-p.x,a.z-p.z)-Math.hypot(b.x-p.x,b.z-p.z))[0];
 const first=nearest(start),last=nearest(goal);if(!first||!last)return null;
 const open=new Set([first]),cost=new Map([[first,0]]),parent=new Map();
 while(open.size){
  let node,best=Infinity;for(const n of open){const value=cost.get(n)+Math.hypot(n.x-last.x,n.z-last.z);if(value<best){node=n;best=value;}}
  if(node===last){
   const route=[goal];for(let n=last;n;n=parent.get(n))route.unshift({x:n.x,z:n.z});
   // Remove grid corners when there is a safe direct segment across them.
   const simplified=[];let from=start;for(let i=0;i<route.length;){let j=route.length-1;while(j>i&&!clearSegment(from,route[j]))j--;simplified.push(route[j]);from=route[j];i=j+1;}return simplified;
  }
  open.delete(node);for(const next of node.links){const candidate=cost.get(node)+Math.hypot(node.x-next.x,node.z-next.z);if(candidate<(cost.get(next)??Infinity)){cost.set(next,candidate);parent.set(next,node);open.add(next);}}
 }
 return null;
}
const smooth=u=>{u=THREE.MathUtils.clamp(u,0,1);return u*u*(3-2*u);};
const angleDifference=(to,from)=>Math.atan2(Math.sin(to-from),Math.cos(to-from));
export function createHarbourSheep({seed=8083}={}){
 const group=new THREE.Group();group.name='island-sheep';group.add(grassTufts());const random=randomGenerator(seed),between=(a,b)=>a+random()*(b-a);let elapsed=0;
 const animals=sheepHomes.map((home,i)=>({...model(i),home:{...home},x:home.x,z:home.z,yaw:[.4,2.3,-.8][i],scale:[.8,.53,.49][i],lamb:i>0,
  state:'graze',remaining:8+i*4.3,route:[],speed:0,step:0,bend:1,phase:random()*6.28,headYaw:0,lookYaw:0,lookPurpose:null,
  nextEar:between(2,7),earEvents:[-100,-100],nextTail:between(6,17),tailStart:-100,
  nextChew:0,chewUntil:0,nextNibble:between(3,6),followAfter:0,repathAt:0,nextHop:between(55,95),hopAge:0,hopHeight:0,hopCount:0}));
 const adult=animals[0];
 for(const sheep of animals){group.add(sheep.root);sheep.root.scale.setScalar(sheep.scale);if(sheep.lamb){sheep.neck.scale.setScalar(1.1);sheep.tail.scale.setScalar(.9);}}
 const gap=(a,b)=>.75*(a.scale+b.scale)+.15;
 function spaced(x,z,self){return animals.every(other=>other===self||Math.hypot(other.x-x,other.z-z)>gap(self,other));}
 function enterGraze(sheep){sheep.state='graze';sheep.route=[];sheep.lookPurpose=null;sheep.remaining=sheep.lamb?between(11,22):between(18,32);sheep.nextNibble=elapsed+between(4,9);}
 function look(sheep,purpose=null){sheep.state='look';sheep.route=[];sheep.remaining=purpose==='follow'?between(.7,1.3):between(2,4.5);sheep.lookPurpose=purpose;sheep.lookYaw=purpose==='follow'?THREE.MathUtils.clamp(angleDifference(Math.atan2(-(adult.z-sheep.z),adult.x-sheep.x),sheep.yaw),-.65,.65):between(-.5,.5);}
 function moveTo(sheep,goal,state){
  if(!isSheepGround(goal.x,goal.z)||!spaced(goal.x,goal.z,sheep))return false;
  const route=state==='follow'?findRoute(sheep,goal):clearSegment(sheep,goal)?[goal]:null;
  if(!route)return false;sheep.route=route;sheep.state=state;sheep.remaining=state==='nibble-step'?7:40;return true;
 }
 function wander(sheep,nibble=false){
  for(let i=0;i<24;i++){
   const angle=nibble?sheep.yaw+between(-.35,.35):between(-Math.PI,Math.PI),distance=nibble?between(.25,.48):between(1.3,sheep.lamb?2.7:3.5);
   const goal={x:sheep.x+Math.cos(angle)*distance,z:sheep.z-Math.sin(angle)*distance},centre=sheep.lamb?adult:sheep.home;
   if(Math.hypot(goal.x-centre.x,goal.z-centre.z)>(sheep.lamb?5.1:4.8))continue;
   if(moveTo(sheep,goal,nibble?'nibble-step':'walk'))return true;
  }
  return false;
 }
 function follow(sheep){
  const angle=Math.atan2(sheep.z-adult.z,sheep.x-adult.x);
  for(const offset of [0,.5,-.5,1,-1,1.7,-1.7,Math.PI]){
   const goal={x:adult.x+Math.cos(angle+offset)*1.8,z:adult.z+Math.sin(angle+offset)*1.8};
   if(moveTo(sheep,goal,'follow')){sheep.repathAt=elapsed+1.4;return true;}
  }
  sheep.followAfter=elapsed+2;look(sheep);return false;
 }
 function startHop(sheep){
  if(!sheep.lamb||elapsed<sheep.nextHop||Math.hypot(sheep.x-adult.x,sheep.z-adult.z)>3.8)return false;
  const length=between(.34,.48),goal={x:sheep.x+Math.cos(sheep.yaw)*length,z:sheep.z-Math.sin(sheep.yaw)*length};
  if(!isSheepGround(goal.x,goal.z)||!spaced(goal.x,goal.z,sheep)||!clearSegment(sheep,goal))return false;
  sheep.state='hop';sheep.speed=0;sheep.hopAge=0;sheep.hopFrom={x:sheep.x,z:sheep.z};sheep.hopTo=goal;sheep.hopCount++;sheep.nextHop=elapsed+between(80,150);return true;
 }
 function details(sheep){
  if(elapsed>=sheep.nextEar){const side=random()<.5?0:1;sheep.earEvents[side]=elapsed;if(random()<.2)sheep.earEvents[1-side]=elapsed+.23;sheep.nextEar=elapsed+between(sheep.lamb?4:6,14);}
  if(elapsed>=sheep.nextTail){sheep.tailStart=elapsed;sheep.nextTail=elapsed+between(9,23);}
  if(elapsed>=sheep.nextChew){sheep.chewUntil=elapsed+between(1.4,2.8);sheep.nextChew=sheep.chewUntil+between(.7,1.8);}
 }
 function pose(sheep,dt){
  const {root,body,neck,jaw,ears,tail,legs}=sheep;
  const grazing=['graze','nibble-step'].includes(sheep.state)?1:0;sheep.bend+=(grazing-sheep.bend)*(1-Math.exp(-dt*2.8));
  const bend=sheep.bend,moving=Math.min(1,sheep.speed/.22),t=elapsed+sheep.phase,groundY=terrainHeight(sheep.x,sheep.z);
  const hopU=THREE.MathUtils.clamp((sheep.hopAge-.22)/.62,0,1),air=sheep.state==='hop'?Math.sin(hopU*Math.PI):0;
  sheep.hopHeight=.12*air;
  root.position.set(sheep.x,groundY+sheep.hopHeight,sheep.z);root.rotation.y=sheep.yaw;
  body.position.y=Math.sin(sheep.step*2)*.009*moving+Math.sin(t*1.8)*.004;
  if(sheep.state==='hop'){body.position.y-=.035*Math.sin(Math.min(1,sheep.hopAge/.22)*Math.PI);if(sheep.hopAge>.84)body.position.y-=.025*Math.sin(Math.min(1,(sheep.hopAge-.84)/.21)*Math.PI);}
  body.rotation.z=-.025*bend+(sheep.state==='hop'?.055*Math.sin(hopU*Math.PI*2):0);
  const chewing=elapsed<sheep.chewUntil?1:0;
  const muzzleReach=(.77+(sheep.lamb?1.1:1)*.16)*sheep.scale;
  const grazingSlope=(terrainHeight(sheep.x+Math.cos(sheep.yaw)*muzzleReach,sheep.z-Math.sin(sheep.yaw)*muzzleReach)-groundY)/sheep.scale;
  neck.position.y=.88-(sheep.lamb?.295:.345)*bend+grazingSlope*bend;neck.position.x=.59+.18*bend;
  neck.rotation.z=-.52*bend+Math.sin(t*3.6)*.02*bend*chewing;
  const desiredYaw=sheep.state==='look'?sheep.lookYaw:0;sheep.headYaw+=(desiredYaw-sheep.headYaw)*(1-Math.exp(-dt*2));neck.rotation.y=sheep.headYaw*(1-bend);
  jaw.position.y=Math.sin(t*7.2)*.005*bend*chewing;
  ears.forEach((ear,i)=>{const age=elapsed-sheep.earEvents[i],u=age/.48;const flick=u>=0&&u<1?Math.sin(u*Math.PI)**2*Math.sin(u*Math.PI*3)*.45:0;ear.rotation.x=(i?1:-1)*(.12+flick);ear.rotation.y+=(desiredYaw*.45-ear.rotation.y)*(1-Math.exp(-dt*7));});
  const tailU=(elapsed-sheep.tailStart)/.85;tail.rotation.x=tailU>=0&&tailU<1?Math.sin(tailU*Math.PI)**2*Math.sin(tailU*Math.PI*4)*.28:0;
  for(const leg of legs){
   // Planted feet move backwards at body speed; four distinct footfalls.
   const cycle=((sheep.step+leg.phase)%(Math.PI*2))/(Math.PI*2),swing=Math.max(0,(cycle-.6)/.4);
   const dx=(cycle<.6?.144-.288*cycle/.6:-.144+.288*swing*swing*(3-2*swing))*moving;
   const lift=Math.sin(swing*Math.PI)*.07*moving+air*.055;
   const c=Math.cos(sheep.yaw),s=Math.sin(sheep.yaw),lx=(leg.x+dx)*sheep.scale,lz=leg.z*sheep.scale;
   const ground=(terrainHeight(sheep.x+c*lx+s*lz,sheep.z-s*lx+c*lz)-groundY)/sheep.scale;
   // The rigid pyramid pivots in one piece. Its hidden upper end moves inside
   // the fleece so the tip can stay planted without bending or telescoping.
   leg.hip.rotation.z=Math.asin(dx/.40);
   leg.hip.position.y=ground+.008+lift+Math.sqrt(.40**2-dx**2);
  }
  const c=Math.cos(sheep.yaw),s=Math.sin(sheep.yaw),forward=(terrainHeight(sheep.x+c*.3,sheep.z-s*.3)-groundY)/.3,side=(terrainHeight(sheep.x+s*.3,sheep.z+c*.3)-groundY)/.3;
  sheep.shadow.rotation.set(-Math.PI/2+Math.atan(side),-Math.atan(forward),0);
  sheep.shadow.position.y=(.018-sheep.hopHeight)/sheep.scale;sheep.shadow.scale.setScalar(1+air*.12);
 }
 function update(delta){
  const dt=Math.max(0,Math.min(delta,.05));elapsed+=dt;
  for(const sheep of animals){
   if(dt>0){
    details(sheep);sheep.remaining-=dt;
    const distanceToAdult=Math.hypot(sheep.x-adult.x,sheep.z-adult.z);
    if(sheep.lamb&&distanceToAdult>4.1&&elapsed>sheep.followAfter&&!['follow','hop'].includes(sheep.state)&&sheep.lookPurpose!=='follow')look(sheep,'follow');
    if(sheep.state==='hop'){
     sheep.hopAge+=dt;const u=smooth((sheep.hopAge-.22)/.62),x=THREE.MathUtils.lerp(sheep.hopFrom.x,sheep.hopTo.x,u),z=THREE.MathUtils.lerp(sheep.hopFrom.z,sheep.hopTo.z,u);
     if(isSheepGround(x,z)&&spaced(x,z,sheep)){sheep.x=x;sheep.z=z;}
     if(sheep.hopAge>=1.05){sheep.followAfter=elapsed+3;enterGraze(sheep);}
    }else{
     if(sheep.remaining<=0){
      if(sheep.state==='graze')look(sheep);
      else if(sheep.state==='look'){
       if(sheep.lookPurpose==='follow')follow(sheep);
       else if(!startHop(sheep)&&!(random()<.8&&wander(sheep)))enterGraze(sheep);
      }else enterGraze(sheep);
     }
     if(sheep.state==='graze'&&elapsed>=sheep.nextNibble){sheep.nextNibble=elapsed+between(6,11);if(random()<.55)wander(sheep,true);}
     if(sheep.state==='follow'){
      if(distanceToAdult<2.35){sheep.followAfter=elapsed+8;enterGraze(sheep);}
      else if(elapsed>=sheep.repathAt)follow(sheep);
     }
     let desiredSpeed=0;
     if(['walk','follow','nibble-step'].includes(sheep.state)&&sheep.route.length){
      const goal=sheep.route[0],dx=goal.x-sheep.x,dz=goal.z-sheep.z,distance=Math.hypot(dx,dz),angle=Math.atan2(-dz,dx),turn=angleDifference(angle,sheep.yaw);
      sheep.yaw+=THREE.MathUtils.clamp(turn,-dt*(sheep.lamb?1.25:.8),dt*(sheep.lamb?1.25:.8));
      const pace=sheep.state==='follow'?.60:sheep.state==='nibble-step'?.10:sheep.lamb?.34:.25;
      desiredSpeed=pace*Math.max(0,Math.cos(turn))*Math.min(1,distance/.4);
      if(distance<.13){sheep.route.shift();if(!sheep.route.length)enterGraze(sheep);}
     }
     sheep.speed+=(desiredSpeed-sheep.speed)*(1-Math.exp(-dt*4));
     if(sheep.speed>.001){
      const distance=sheep.speed*dt,x=sheep.x+Math.cos(sheep.yaw)*distance,z=sheep.z-Math.sin(sheep.yaw)*distance;
      if(isSheepGround(x,z)&&spaced(x,z,sheep)){sheep.x=x;sheep.z=z;sheep.step+=distance/(.48*sheep.scale)*Math.PI*2;}
      else{sheep.speed=0;sheep.followAfter=elapsed+1.5;look(sheep);sheep.remaining=1.5;}
     }
    }
   }
   pose(sheep,dt);
  }
 }
 update(0);return {group,update,animals};
}
