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
// A clipped, continuous wool volume: broad planes, a quiet back line and a
// flattened belly, instead of an ellipsoid or separate wool particles.
const wool=new THREE.MeshStandardMaterial({color:'#efefec',roughness:1,flatShading:true});
const dark=new THREE.MeshStandardMaterial({color:'#1c1d1b',roughness:1,flatShading:true});
function geometryFromFaces(vertices,faces){
 const centre=new THREE.Vector3();for(let i=0;i<vertices.length;i+=3)centre.add(new THREE.Vector3(...vertices.slice(i,i+3)));centre.multiplyScalar(3/vertices.length);
 const a=new THREE.Vector3(),b=new THREE.Vector3(),c=new THREE.Vector3(),normal=new THREE.Vector3(),outward=new THREE.Vector3();
 const indices=[];
 for(const face of faces){
  a.fromArray(vertices,face[0]*3);b.fromArray(vertices,face[1]*3);c.fromArray(vertices,face[2]*3);
  normal.crossVectors(b.clone().sub(a),c.clone().sub(a));outward.copy(a).add(b).add(c).multiplyScalar(1/3).sub(centre);
  indices.push(...(normal.dot(outward)<0?[face[0],face[2],face[1]]:face));
 }
 const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));geometry.setIndex(indices);geometry.computeVertexNormals();return geometry;
}
function fleeceGeometry(young){
 const rings=young?[
  [-.76,.38,.82,.17],[-.60,.23,.94,.30],[-.23,.20,.97,.38],
  [.25,.20,.95,.37],[.57,.27,.87,.29],[.70,.40,.72,.16]
 ]:[
  [-.78,.49,.99,.20],[-.64,.34,1.12,.34],[-.25,.31,1.17,.44],
  [.25,.31,1.16,.43],[.57,.39,1.08,.35],[.71,.54,.94,.21]
 ];
 const vertices=[],faces=[];
 rings.forEach(([x,lo,hi,w],i)=>{
  const h=hi-lo,mid=(hi+lo)/2,tilt=[0,.055,-.09,.08,-.055,0][i];
  const section=[[hi,-.43*w],[hi,.43*w],[hi-h*.23,w],[lo+h*.25,w*.94],
   [lo,w*.40],[lo,-w*.40],[lo+h*.25,-w*.94],[hi-h*.23,-w]];
  section.forEach(([y,z],j)=>{
   const dy=y-mid;
   vertices.push(x+(i>0&&i<5?Math.sin(i*2.1+j*1.7)*.10:0),
    mid+dy*Math.cos(tilt)-z*Math.sin(tilt)+(i>0&&i<5?Math.sin(i*2.4+j*2.1)*.018:0),
    dy*Math.sin(tilt)+z*Math.cos(tilt));
  });
 });
 for(let i=0;i<rings.length-1;i++)for(let j=0;j<8;j++){
  const a=i*8+j,b=i*8+(j+1)%8,c=a+8,d=b+8;
  faces.push(...((i+j)%2?[[a,b,d],[a,d,c]]:[[a,b,c],[b,d,c]]));
 }
 // Small off-centre cap tips soften the clipped ends without concentric rings.
 for(const [ring,start] of [[rings[0],0],[rings[5],40]]){
  const centre=vertices.length/3;vertices.push(ring[0]+(start? .025:-.035),(ring[1]+ring[2])/2+.02,.025);
  for(let j=0;j<8;j++)faces.push([start+j,start+(j+1)%8,centre]);
 }
 return geometryFromFaces(vertices,faces);
}
// Wide brow, thin folded side planes and a tapering nose. The forehead sits
// close to the adult's back line; the young animal has its own lower head pose.
function faceGeometry(young){
 const vertices=[],outline=[[0,.08,.17],[.17,.12,.14],[.44,-.16,.065],[.32,-.28,.022],[.03,-.15,.135],[.17,-.03,.17]];
 for(const side of [-1,1])for(const [x,y,w] of outline)vertices.push(x*(young?.94:1),y*(young?.95:1),side*w*(young?.95:1));
 const faces=[];
 for(const base of [0,6])for(let j=0;j<5;j++)faces.push([base+j,base+(j+1)%5,base+5]);
 for(let j=0;j<5;j++){const k=(j+1)%5;faces.push([j,k,j+6],[k,k+6,j+6]);}
 return geometryFromFaces(vertices,faces);
}
function legGeometry(length,back){
 // A single solid pyramid, including its hidden broad top. No joints or hooves.
 const toe=back?-.025:.025;
 return geometryFromFaces([-.13,.20,-.085,.13,.20,-.085,.13,.20,.085,-.13,.20,.085,toe,-length,0],
  [[0,2,1],[0,3,2],[0,1,4],[1,2,4],[2,3,4],[3,0,4]]);
}
function earGeometry(side){
 return geometryFromFaces([0,0,0,.055,-.012,side*.055,-.10,-.035,side*.125,-.13,.01,side*.045,-.025,-.035,side*.045],
  [[0,1,2],[0,2,3],[0,4,1],[1,4,2],[2,4,3],[3,4,0]]);
}
function facetedMesh(parent,geometry,material,position=[0,0,0],scale=[1,1,1]){
 const mesh=new THREE.Mesh(geometry,material);mesh.position.set(...position);mesh.scale.set(...scale);parent.add(mesh);return mesh;
}
const shapes=[false,true].map(young=>({
 fleece:fleeceGeometry(young),head:faceGeometry(young),legLength:young?.24:.30,bodyDrop:young?0:.04,
 headHeight:young?.62:1.04,headAngle:young?-.22:0,
 legs:[legGeometry(young?.24:.30,true),legGeometry(young?.24:.30,false)]
}));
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
 const young=index>0,shape=shapes[young?1:0];
 const root=new THREE.Group();root.name='grazing-sheep-'+(index+1);
 const body=new THREE.Group();root.add(body);body.add(new THREE.Mesh(shape.fleece,wool));
 const neck=new THREE.Group();neck.position.set(.57,shape.headHeight,0);body.add(neck);
 const jaw=facetedMesh(neck,shape.head,dark);
 const ears=[];for(const side of [-1,1]){
  const ear=new THREE.Group();ear.position.set(.015,.075,side*(young?.125:.145));neck.add(ear);
  facetedMesh(ear,earGeometry(side),dark);if(young)ear.scale.setScalar(.85);ears.push(ear);
 }
 const tail=new THREE.Group();tail.position.set(-.75,young?.58:.73,0);body.add(tail);
 const tailMesh=facetedMesh(tail,new THREE.ConeGeometry(.07,.15,4),wool,[-.025,-.045,0]);tailMesh.rotation.z=-.6;
 const legs=[];
 for(const x of [-.48,.47])for(const z of [-.23,.23]){
  const hip=new THREE.Group();hip.position.set(x,shape.legLength,z);root.add(hip);hip.add(new THREE.Mesh(shape.legs[x<0?0:1],dark));
  legs.push({hip,x,z,toe:x<0?-.025:.025,phase:Math.PI*2*(x>0?(z>0?.5:0):(z>0?.25:.75))});
 }
 const shadow=new THREE.Mesh(new THREE.PlaneGeometry(2.1,1.25),shadowMat);shadow.rotation.x=-Math.PI/2;shadow.position.y=.018;root.add(shadow);
 return {root,body,neck,jaw,ears,tail,legs,shadow,shape};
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
 for(const sheep of animals){group.add(sheep.root);sheep.root.scale.setScalar(sheep.scale);if(sheep.lamb)sheep.tail.scale.setScalar(.9);}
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
  body.position.y=Math.sin(sheep.step*2)*.009*moving+Math.sin(t*1.8)*.004-sheep.shape.bodyDrop;
  if(sheep.state==='hop'){body.position.y-=.035*Math.sin(Math.min(1,sheep.hopAge/.22)*Math.PI);if(sheep.hopAge>.84)body.position.y-=.025*Math.sin(Math.min(1,(sheep.hopAge-.84)/.21)*Math.PI);}
  body.rotation.z=-.025*bend+(sheep.state==='hop'?.055*Math.sin(hopU*Math.PI*2):0);
  const chewing=elapsed<sheep.chewUntil?1:0;
  neck.position.x=.57+.20*bend;
  neck.rotation.z=THREE.MathUtils.lerp(sheep.shape.headAngle,-.68,bend)+Math.sin(t*3.6)*.015*bend*chewing;
  // Find the lowest part of the actual wedge in grazing pose. This keeps the
  // nose just above uneven grass even though adult and lamb shapes differ.
  const headPositions=sheep.shape.head.attributes.position,angle=neck.rotation.z+body.rotation.z;
  let lowest=Infinity,reach=0;
  for(let i=0;i<headPositions.count;i++){
   const x=headPositions.getX(i),y=headPositions.getY(i),height=Math.sin(angle)*x+Math.cos(angle)*y;
   if(height<lowest){lowest=height;reach=Math.cos(angle)*x-Math.sin(angle)*y;}
  }
  const muzzleReach=(neck.position.x+reach)*sheep.scale;
  const grazingSlope=(terrainHeight(sheep.x+Math.cos(sheep.yaw)*muzzleReach,sheep.z-Math.sin(sheep.yaw)*muzzleReach)-groundY)/sheep.scale;
  const grazeHeight=(.05+grazingSlope-body.position.y-Math.sin(body.rotation.z)*neck.position.x-lowest)/Math.cos(body.rotation.z);
  neck.position.y=THREE.MathUtils.lerp(sheep.shape.headHeight,grazeHeight,bend);
  const desiredYaw=sheep.state==='look'?sheep.lookYaw:0;sheep.headYaw+=(desiredYaw-sheep.headYaw)*(1-Math.exp(-dt*2));neck.rotation.y=sheep.headYaw*(1-bend);
  jaw.position.y=Math.sin(t*7.2)*.005*bend*chewing;
  ears.forEach((ear,i)=>{const age=elapsed-sheep.earEvents[i],u=age/.48;const flick=u>=0&&u<1?Math.sin(u*Math.PI)**2*Math.sin(u*Math.PI*3)*.45:0;ear.rotation.x=(i?1:-1)*(.12+flick);ear.rotation.y+=(desiredYaw*.45-ear.rotation.y)*(1-Math.exp(-dt*7));});
  const tailU=(elapsed-sheep.tailStart)/.85;tail.rotation.x=tailU>=0&&tailU<1?Math.sin(tailU*Math.PI)**2*Math.sin(tailU*Math.PI*4)*.28:0;
  for(const leg of legs){
   // Planted feet move backwards at body speed; four distinct footfalls.
   const cycle=((sheep.step+leg.phase)%(Math.PI*2))/(Math.PI*2),swing=Math.max(0,(cycle-.6)/.4);
   const length=sheep.shape.legLength,stride=.36*length;
   const dx=(cycle<.6?stride-2*stride*cycle/.6:-stride+2*stride*swing*swing*(3-2*swing))*moving;
   const angle=Math.asin(dx/length);
   const lift=Math.sin(swing*Math.PI)*(sheep.lamb?.045:.06)*moving+air*.045;
   const c=Math.cos(sheep.yaw),s=Math.sin(sheep.yaw),lx=(leg.x+dx+leg.toe*Math.cos(angle))*sheep.scale,lz=leg.z*sheep.scale;
   const ground=(terrainHeight(sheep.x+c*lx+s*lz,sheep.z-s*lx+c*lz)-groundY)/sheep.scale;
   // The rigid pyramid pivots in one piece. Its hidden upper end moves inside
   // the fleece so the tip can stay planted without bending or telescoping.
   leg.hip.rotation.z=angle;
   leg.hip.position.y=ground+.008+lift+Math.sqrt(length**2-dx**2)-leg.toe*Math.sin(angle);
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
      if(isSheepGround(x,z)&&spaced(x,z,sheep)){sheep.x=x;sheep.z=z;sheep.step+=distance/(1.2*sheep.shape.legLength*sheep.scale)*Math.PI*2;}
      else{sheep.speed=0;sheep.followAfter=elapsed+1.5;look(sheep);sheep.remaining=1.5;}
     }
    }
   }
   pose(sheep,dt);
  }
 }
 update(0);return {group,update,animals};
}
