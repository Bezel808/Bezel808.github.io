import * as THREE from './vendor/three.module.js';
import {createUnderwater} from './underwater.js';
import {createRoughGlass} from './rough-glass.js';
import {createKeeperShack,createSoftBeacon} from './harbour-details.js';
import {createVillageGround,createVillage,shorePoint,shoreSampleCount,terrainHeight} from './harbour-village.js';
import {createHarbourSheep} from './harbour-sheep.js?v=20261201-sheep-turnaround';
import {createHarbourAtmosphere,reduceHarbourFog} from './harbour-atmosphere.js';
import {createTravelEntrance} from './travel-journal.js?v=20261201-loading';
import {createUnfinishedEntrance} from './unfinished.js?v=20261201-separated';
import {createBlogEntrance} from './blog-entrance.js?v=20261201-label-gap';

// A procedural diorama: no video, keyframe clips, external models or textures.
// Sea displacement and the boat's buoyancy share the same four wave functions.
const canvas=document.querySelector('#sea');
const status=document.querySelector('#scene-status');
const motionButton=document.querySelector('#motion-toggle');
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
let renderer;
try {renderer=new THREE.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'high-performance'});} catch(error){document.body.classList.add('fallback');status.textContent='The sea needs WebGL. You can still find me on GitHub.';document.querySelector('.scene-controls').hidden=true;throw error;}
renderer.setPixelRatio(Math.min(devicePixelRatio,1.65));
renderer.setSize(innerWidth,innerHeight);
renderer.outputColorSpace=THREE.SRGBColorSpace;
renderer.toneMapping=THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure=.95;
const scene=new THREE.Scene();
const fogColor=new THREE.Color('#758485');
scene.fog=new THREE.FogExp2(fogColor,.007);
const camera=new THREE.PerspectiveCamera(43,innerWidth/innerHeight,.2,700);
let small=innerWidth<650;
// Locked composition matched to the supplied 2846 × 1668 reference.
const cameraBase=new THREE.Vector3(Math.sin(.2)*43-.45,17.0,Math.cos(.2)*43-2.6);
const lookBase=new THREE.Vector3(-1,5.9,-12);
camera.position.copy(cameraBase);camera.lookAt(lookBase);
const hemisphere=new THREE.HemisphereLight('#e3c4a6','#29464d',2.2);scene.add(hemisphere);
const sun=new THREE.DirectionalLight('#ffc49b',2.25);sun.position.set(-45,30,-65);scene.add(sun);
const coolFill=new THREE.DirectionalLight('#6d9ca3',.65);coolFill.position.set(25,12,25);scene.add(coolFill);
const rng=(seed)=>()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296};
const random=rng(808);
const mat=(color,other={})=>new THREE.MeshStandardMaterial({color,roughness:1,flatShading:true,...other});
const M={cream:mat('#cec5a6'),red:mat('#743c3d'),redLight:mat('#a35f51'),roof:mat('#3b4549'),steel:mat('#39494b'),rust:mat('#715348'),wood:mat('#665744'),dark:mat('#202e35'),glass:mat('#223f46',{roughness:.3,metalness:.1}),gold:mat('#dcaa60'),lamp:new THREE.MeshBasicMaterial({color:'#ffe3a1'}),rock:mat('#4c5557'),pine:mat('#293e40'),rope:mat('#5d645c')};
function mesh(geo,material,parent=scene,pos=[0,0,0]){let m=new THREE.Mesh(geo,material);m.position.set(...pos);parent.add(m);return m}
function box(w,h,d,material,parent,pos){return mesh(new THREE.BoxGeometry(w,h,d),material,parent,pos)}
function cylinder(rt,rb,h,material,parent,pos,n=8){return mesh(new THREE.CylinderGeometry(rt,rb,h,n),material,parent,pos)}
function beam(a,b,r,material,parent){const v1=new THREE.Vector3(...a),v2=new THREE.Vector3(...b);let m=cylinder(r,r,v1.distanceTo(v2),material,parent,v1.clone().add(v2).multiplyScalar(.5).toArray(),5);m.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),v2.sub(v1).normalize());return m}
function line(points,color,parent){const g=new THREE.BufferGeometry().setFromPoints(points.map(p=>new THREE.Vector3(...p)));let l=new THREE.Line(g,new THREE.LineBasicMaterial({color,transparent:true,opacity:.75}));parent.add(l);return l}
const noiseGLSL=`
float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453123);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
float fbm(vec2 p){float v=0.,a=.5;for(int i=0;i<4;i++){v+=a*noise(p);p=p*2.03+11.7;a*=.5;}return v;}
`;
const waveGLSL=`
float wave(vec2 p,float t){return .34*sin(dot(p,vec2(.27,.11))+t*.82)+.19*sin(dot(p,vec2(-.19,.38))-t*1.13)+.09*sin(dot(p,vec2(.71,.43))+t*1.72)+.045*sin(dot(p,vec2(-1.15,.64))-t*2.06);}
`;
function seaHeight(x,z,t){return .34*Math.sin(x*.27+z*.11+t*.82)+.19*Math.sin(x*-.19+z*.38-t*1.13)+.09*Math.sin(x*.71+z*.43+t*1.72)+.045*Math.sin(x*-1.15+z*.64-t*2.06)}
const reflectionTarget=new THREE.WebGLRenderTarget(640,480,{type:THREE.HalfFloatType,depthBuffer:true});
const reflectionCamera=new THREE.PerspectiveCamera();
const reflectionMatrix=new THREE.Matrix4();
const biasMatrix=new THREE.Matrix4().set(.5,0,0,.5,0,.5,0,.5,0,0,.5,.5,0,0,0,1);
const reflectionLook=new THREE.Vector3();
const waterClip=new THREE.Plane(new THREE.Vector3(0,1,0),.2);
const underwater=createUnderwater(renderer,camera);
const roughGlass=createRoughGlass(renderer,camera);
const uniforms={uUnderwater:underwater.uniform.texture,uUnderwaterActive:underwater.uniform.active,uUnderwaterTexel:underwater.uniform.texel,uReflection:{value:reflectionTarget.texture},uReflectionMatrix:{value:reflectionMatrix},uTime:{value:0},uFog:{value:fogColor},uSun:{value:new THREE.Vector3(-.5,.3,-.8).normalize()}};
const waterMaterial=new THREE.ShaderMaterial({uniforms,vertexShader:`
uniform float uTime;uniform mat4 uReflectionMatrix;varying vec4 vReflect;varying vec4 vScreen;varying vec3 vWorld;varying float vHeight;${waveGLSL}
void main(){vec3 p=position;p.y=wave(p.xz,uTime);vHeight=p.y;vWorld=(modelMatrix*vec4(p,1.)).xyz;vReflect=uReflectionMatrix*vec4(vWorld,1.);gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);vScreen=gl_Position;}
`,fragmentShader:`
uniform float uTime;uniform vec3 uFog;uniform vec3 uSun;uniform sampler2D uReflection;uniform sampler2D uUnderwater;uniform float uUnderwaterActive;uniform vec2 uUnderwaterTexel;varying vec4 vReflect;varying vec4 vScreen;varying vec3 vWorld;varying float vHeight;${noiseGLSL}
void main(){
 vec2 p=vWorld.xz;
 float c1=cos(dot(p,vec2(.27,.11))+uTime*.82),c2=cos(dot(p,vec2(-.19,.38))-uTime*1.13),c3=cos(dot(p,vec2(.71,.43))+uTime*1.72),c4=cos(dot(p,vec2(-1.15,.64))-uTime*2.06);
 vec2 slope=.34*vec2(.27,.11)*c1+.19*vec2(-.19,.38)*c2+.09*vec2(.71,.43)*c3+.045*vec2(-1.15,.64)*c4;
 vec3 N=normalize(vec3(-slope.x,1.,-slope.y));
 vec3 flatN=normalize(cross(dFdx(vWorld),dFdy(vWorld)));if(flatN.y<0.)flatN=-flatN;N=normalize(mix(N,flatN,.12));
 vec3 V=normalize(cameraPosition-vWorld);float fres=pow(1.-max(dot(N,V),0.),3.);
 float shade=dot(N,uSun)*.5+.5;
 vec3 dark=vec3(.014,.047,.058),light=vec3(.055,.12,.13);
 vec3 col=mix(dark,light,shade*.68+fres*.28);
 float facets=floor(noise(vWorld.xz*.17)*4.)/4.;col+=vec3(.012,.022,.019)*facets;
 float streak=pow(max(dot(reflect(-uSun,N),V),0.),32.);
 float horizonGlint=exp(-pow((vWorld.x+vWorld.z*.21+20.)/24.,2.));
 col+=vec3(.51,.32,.17)*streak*.7*horizonGlint;
 vec2 reflectUV=vReflect.xy/vReflect.w;reflectUV+=N.xz*.016+vec2(sin(vWorld.z*1.5+uTime),cos(vWorld.x*1.3-uTime))*.0018;
 vec3 reflected=texture2D(uReflection,clamp(reflectUV,vec2(.003),vec2(.997))).rgb;
 col=mix(col,reflected*vec3(.54,.64,.66),.23+fres*.37);
 float ripple=noise(vWorld.xz*vec2(1.7,3.8)+vec2(uTime*.12,-uTime*.32));
 float crest=smoothstep(.32,.58,vHeight)*smoothstep(.65,.8,ripple);
 float dash=smoothstep(.77,.9,noise(vWorld.xz*vec2(.5,7.)+uTime*.09));
 col=mix(col,vec3(.57,.65,.59),crest*.5+dash*.09);
 float dist=distance(cameraPosition,vWorld);float fog=1.-exp(-.00005*dist*dist);col=mix(col,uFog,fog);
 col=vec3(dot(col,vec3(.2126,.7152,.0722)));
 if(uUnderwaterActive>.5){
  vec2 uv=vScreen.xy/vScreen.w*.5+.5;
  uv+=N.xz*.008+vec2(sin(vWorld.z*1.1+uTime*.6),cos(vWorld.x*.8-uTime*.5))*.0013;
  vec2 blur=uUnderwaterTexel*2.3;
  vec4 sub=texture2D(uUnderwater,uv)*.4;
  sub+=(texture2D(uUnderwater,uv+vec2(blur.x,0))+texture2D(uUnderwater,uv-vec2(blur.x,0))+texture2D(uUnderwater,uv+vec2(0,blur.y))+texture2D(uUnderwater,uv-vec2(0,blur.y)))*.15;
  float transmission=(1.-fres*.7)*(1.-fog)*(1.-min(.75,crest*.6+dash*.15))*.86;
  col=col*(1.-sub.a*transmission)+sub.rgb*transmission;
 }
 gl_FragColor=vec4(col,1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
}
`});
const waterGeometry=new THREE.PlaneGeometry(500,500,260,260);waterGeometry.rotateX(-Math.PI/2);const water=mesh(waterGeometry,waterMaterial);
// Sky and moving cloud masses are a procedural shader, anchored in world space.
const skyMaterial=new THREE.ShaderMaterial({side:THREE.BackSide,depthWrite:false,uniforms:{uTime:uniforms.uTime},vertexShader:`varying vec3 vP;void main(){vP=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,fragmentShader:`
uniform float uTime;varying vec3 vP;${noiseGLSL}
void main(){vec3 d=normalize(vP);float h=max(d.y,0.);vec3 horizon=vec3(.32,.22,.17);vec3 zenith=vec3(.026,.065,.095);vec3 col=mix(horizon,zenith,smoothstep(0.,.65,h));float glow=pow(max(dot(d,normalize(vec3(-.55,.09,-1.))),0.),12.);col+=vec3(.18,.08,.018)*glow;
 vec2 p=d.xz/max(.15,d.y+.2)*1.4+vec2(uTime*.005,0.);float n=fbm(p);float cloud=smoothstep(.42,.64,n)*smoothstep(0.,.12,h);cloud=mix(cloud,floor(cloud*4.)/4.,.25);col=mix(col,vec3(.07,.105,.13),cloud*.5);col=vec3(dot(col,vec3(.2126,.7152,.0722)));gl_FragColor=vec4(col,1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
}`});mesh(new THREE.SphereGeometry(450,32,20),skyMaterial);
function distantCoast(x,z,width,height,seed){
 const n=100,verts=[],idx=[];
 for(let j=0;j<=n;j++){let u=j/n,envelope=Math.pow(Math.sin(u*Math.PI),.7);let y=height*envelope*(.63+.2*Math.sin(u*7+seed)+.11*Math.sin(u*16-seed));verts.push(x+(u-.5)*width,-2,z,x+(u-.5)*width,y,z-5-Math.sin(u*8)*3);}
 for(let j=0;j<n;j++){let k=j*2;idx.push(k,k+1,k+2,k+1,k+3,k+2);}
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(verts,3));g.setIndex(idx);g.computeVertexNormals();
 return mesh(g,new THREE.MeshBasicMaterial({color:'#5e686b',side:THREE.DoubleSide}));
}
function pine(parent,x,y,z,h){const tree=new THREE.Group();tree.position.set(x,y,z);parent.add(tree);cylinder(.12,.22,h*.62,M.wood,tree,[0,h*.3,0],5);for(let i=0;i<3;i++){let cone=mesh(new THREE.ConeGeometry(h*(.22-i*.045),h*.6,5),M.pine,tree,[0,h*(.45+i*.22),0]);cone.rotation.y=i*.7}return tree}
const island=new THREE.Group();island.position.set(20,0,-17);scene.add(island);
// Retain the lighthouse terrace and grow a continuous sheltered harbour to its west.
const villageGround=createVillageGround();island.add(villageGround);
const village=createVillage();scene.add(village);
const sheep=createHarbourSheep();scene.add(sheep.group);reduceHarbourFog(sheep.group,.46);
reduceHarbourFog(village,.46);reduceHarbourFog(villageGround,.56);
for(let i=0;i<5;i++)pine(island,2+random()*4.5,3,-1-random()*3,2.5+random()*2.5);
for(const [x,z,h] of [[-28,-10,3.2],[-12,-22,3.8],[0,-25,3.3]])pine(island,x,terrainHeight(x+20,z-17),z,h);
// Pale salt-worn tower with an eight-sided lantern room.
const tower=new THREE.Group();tower.position.set(-1,3,0);island.add(tower);
const towerH=18,bandH=3;
for(let i=0;i<6;i++)cylinder(1.15+(5-i)*.08,1.15+(6-i)*.08,bandH,i%2===0?M.cream:M.red,tower,[0,i*bandH+1.5,0],10);
cylinder(1.92,1.8,.35,M.cream,tower,[0,18.05,0],10);cylinder(1.85,1.85,.13,M.dark,tower,[0,18.27,0],10);
const lantern=cylinder(1.13,1.13,1.8,new THREE.MeshStandardMaterial({color:'#d5ba78',emissive:'#d68e35',emissiveIntensity:1.5,transparent:true,opacity:.4,roughness:.3,depthWrite:false}),tower,[0,19.2,0],8);
cylinder(.5,.5,1.25,M.lamp,tower,[0,19.22,0],8);
for(let j=0;j<8;j++){let a=j*Math.PI/4;beam([Math.cos(a)*1.15,18.3,Math.sin(a)*1.15],[Math.cos(a)*1.15,20.2,Math.sin(a)*1.15],.055,M.dark,tower);beam([Math.cos(a)*1.76,18.25,Math.sin(a)*1.76],[Math.cos(a)*1.76,19,Math.sin(a)*1.76],.035,M.steel,tower)}
let rail=mesh(new THREE.TorusGeometry(1.77,.035,4,16),M.steel,tower,[0,18.95,0]);rail.rotation.x=Math.PI/2;
cylinder(0,1.65,1.25,M.red,tower,[0,20.75,0],8);beam([0,21.35,0],[0,22.1,0],.045,M.dark,tower);
for(let i=0;i<4;i++){let w=box(.3,.8,.04,M.dark,tower,[0,3+i*4,1.55-i*.08]);w.rotation.z=.02}
box(.8,1.6,.15,M.wood,tower,[0,.9,1.65]);
// Masonry, salt marks and narrow glazing break up the simple tower silhouette.
const saltMaterial=new THREE.MeshStandardMaterial({color:'#b8b8b0',transparent:true,opacity:.16,roughness:1,depthWrite:false});
const sootMaterial=new THREE.MeshStandardMaterial({color:'#242d30',transparent:true,opacity:.12,roughness:1,depthWrite:false});
for(let i=0;i<145;i++){let y=.8+random()*16.8,a=random()*Math.PI*2,r=1.63-y*.026;let patch=mesh(new THREE.PlaneGeometry(.05+random()*.24,.1+random()*.65),i%3?saltMaterial:sootMaterial,tower,[Math.sin(a)*r,y,Math.cos(a)*r]);patch.rotation.y=a;}
for(let i=0;i<6;i++){let ring=mesh(new THREE.TorusGeometry(1.65-i*.08,.026,4,20),M.cream,tower,[0,i*3+.06,0]);ring.rotation.x=Math.PI/2;}
for(let j=0;j<8;j++){let a=j*Math.PI/4,roofTip=[Math.cos(a)*1.62,20.15,Math.sin(a)*1.62];beam(roofTip,[0,21.38,0],.027,M.dark,tower);}
// Salvaged timber and corrugated sheets, kept to a single-storey human scale.
const keeperShack=createKeeperShack();keeperShack.position.set(3.9,3,2);keeperShack.rotation.y=.16;island.add(keeperShack);
reduceHarbourFog(keeperShack,.46);
const keeperWindow=box(.82,.66,.025,new THREE.MeshStandardMaterial({color:'#bdbdb0',emissive:'#deded2',emissiveIntensity:.8}),keeperShack,[-1.05,2.15,1.685]);
keeperShack.userData.windowLights=[{position:[-1.05,2.15,1.89],normal:[0,0,1],width:.82}];
// A procedural warm glow, shared by navigation lamps and the lighthouse.
function glowTexture(){let c=document.createElement('canvas');c.width=c.height=128;let g=c.getContext('2d');let gradient=g.createRadialGradient(64,64,0,64,64,64);gradient.addColorStop(0,'rgba(255,255,255,1)');gradient.addColorStop(.12,'rgba(255,255,255,.8)');gradient.addColorStop(.35,'rgba(255,255,255,.15)');gradient.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=gradient;g.fillRect(0,0,128,128);return new THREE.CanvasTexture(c)}
const glowMap=glowTexture();function glow(parent,pos,size,opacity=.7){let s=new THREE.Sprite(new THREE.SpriteMaterial({map:glowMap,color:'#ffe0a0',transparent:true,depthWrite:false,depthTest:false,blending:THREE.AdditiveBlending,opacity}));s.position.set(...pos);s.scale.set(size,size,1);parent.add(s);return s}
const harbourAtmosphere=createHarbourAtmosphere(scene,village,keeperShack,glowMap);
const towerGlow=glow(tower,[0,19.2,0],7,.8);
const beaconPivot=new THREE.Group();beaconPivot.position.set(0,19.2,0);tower.add(beaconPivot);
beaconPivot.add(createSoftBeacon(uniforms.uTime));
// The horizon remains open: three low shores, separated by stretches of mist.
distantCoast(-100,-180,150,6,2);distantCoast(60,-205,125,8,5);distantCoast(170,-165,100,5,8);
// An old timber landing gives the lighthouse a reason to sit at the water's edge.
const pier=new THREE.Group();pier.position.set(16,0,-13.5);pier.rotation.y=.12;scene.add(pier);
const timber=mat('#555650'),timberLight=mat('#74746b'),pileMat=mat('#363e3b');
beam([-1,1.33,6],[-1,1.33,18],.13,pileMat,pier);beam([1,1.33,6],[1,1.33,18],.13,pileMat,pier);
for(let j=0;j<35;j++){let z=6+j*.345;const plank=box(2.55,.15,.31,j%5===0?timberLight:timber,pier,[(j%3-1)*.025,1.55,z]);plank.rotation.z=Math.sin(j*7)*.009;plank.rotation.y=Math.sin(j*4.7)*.018;}
// The widened landing is small enough to keep the open-water composition.
const landing=new THREE.Group();landing.position.set(0,0,17);landing.rotation.y=-.14;pier.add(landing);
for(let j=0;j<9;j++){const plank=box(5.1+.06*Math.sin(j*3),.15,.32,j%4?timber:timberLight,landing,[0,1.55,j*.345]);plank.rotation.y=.018*Math.sin(j*5);}
for(let z of [6.5,10,13.5,17.1,19.7])for(let x of [-1.22,1.22]){
 let post=cylinder(.12,.17,4.2,pileMat,pier,[x,.15,z],7);post.rotation.z=Math.sin(z+x)*.025;
 cylinder(.17,.17,.1,timberLight,pier,[x,2.28,z],8);
}
for(let x of [-2.35,2.35])cylinder(.15,.19,4.1,pileMat,landing,[x,.1,2.3],7);
for(let j=0;j<8;j++)box(1.75,.17,.43,timberLight,pier,[0,2.95-j*.19,3+j*.44]);
for(let side of [-1,1])for(let z of [6.5,10,13.5]){let pts=[];for(let j=0;j<=12;j++){let u=j/12;pts.push([side*1.22,2.18-.35*Math.sin(Math.PI*u),z+u*3.5]);}line(pts,'#8c8b7c',pier);}
for(let side of [-1,1]){let fender=mesh(new THREE.TorusGeometry(.3,.075,5,12),M.dark,pier,[side*2.55,1.05,18.4]);fender.rotation.y=Math.PI/2;}
box(.7,.65,.7,M.wood,pier,[.65,1.95,15.8]);
beam([-1.22,2.3,10],[-1.22,3.05,10],.04,M.steel,pier);
cylinder(.1,.1,.25,M.lamp,pier,[-1.22,2.85,10],6);glow(pier,[-1.22,2.85,10],1.1,.32);
// Channel markers float in the same wave field as the fishing boat.
const buoys=[];
for(const [x,z,scale,seed] of [[-12,-31,.7,1],[4,-13,.8,2],[28,6,.65,3]]){
 const group=new THREE.Group();scene.add(group);group.scale.setScalar(scale);
 cylinder(.58,.38,.45,M.dark,group,[0,.05,0],12);cylinder(.37,.53,.6,M.cream,group,[0,.45,0],12);
 cylinder(.12,.25,.8,M.steel,group,[0,1.08,0],8);cylinder(.27,.27,.12,M.dark,group,[0,1.52,0],8);
 for(let j=0;j<4;j++){let a=j*Math.PI/2;beam([Math.cos(a)*.2,1.55,Math.sin(a)*.2],[Math.cos(a)*.13,2.13,Math.sin(a)*.13],.025,M.steel,group);}
 cylinder(.08,.08,.2,M.lamp,group,[0,1.98,0],6);cylinder(0,.23,.16,M.dark,group,[0,2.2,0],8);
 const light=glow(group,[0,2,0],1.1,.4);buoys.push({group,x,z,seed,light});
}
// Fishing boat. Indexed rings form the hull; all details are simple geometry.
// Boat centre projects into the user-marked blue region of the locked composition.
const boatAnchor=new THREE.Vector2(-.6,1.9);
const boat=new THREE.Group();boat.position.set(boatAnchor.x,0,boatAnchor.y);boat.rotation.y=-.62;scene.add(boat);
function hullGeometry(){let rings=[[-3.6,.12,.65],[-2.7,1.05,.88],[-.9,1.28,.92],[1.6,1.17,.92],[2.7,.9,.75]];let v=[],ix=[];for(let [z,w,y]of rings){v.push(-w,y,z,w,y,z,-w*.67,-.15,z,w*.67,-.15,z)}for(let i=0;i<rings.length-1;i++){let a=i*4,b=a+4;ix.push(a,b,a+2,a+2,b,b+2,a+1,a+3,b+1,a+3,b+3,b+1,a+2,b+2,a+3,a+3,b+2,b+3)}ix.push(0,2,1,1,2,3,16,17,18,17,19,18);let g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(v,3));g.setIndex(ix);g.computeVertexNormals();return g}
mesh(hullGeometry(),M.red,boat);box(2.1,.16,4.8,M.wood,boat,[0,.72,-.1]);
let outline=[[-.12,1,-3.6],[-1.05,1,-2.7],[-1.28,1,-.9],[-1.17,1,1.6],[-.9,1,2.7],[.9,1,2.7],[1.17,1,1.6],[1.28,1,-.9],[1.05,1,-2.7],[.12,1,-3.6],[-.12,1,-3.6]];for(let i=0;i<outline.length-1;i++)beam(outline[i],outline[i+1],.09,M.cream,boat);
box(1.65,1.5,1.8,M.cream,boat,[0,1.52,-1]);box(1.91,.18,2.05,M.redLight,boat,[0,2.34,-1.03]);box(1.34,.6,.035,M.glass,boat,[0,1.82,-1.92]);box(.035,.62,1.1,M.glass,boat,[-.84,1.84,-1.18]);box(.035,.62,1.1,M.glass,boat,[.84,1.84,-1.18]);box(.6,1.16,.05,M.wood,boat,[0,1.35,-.08]);beam([0,1.5,-1.95],[0,2.16,-1.95],.035,M.cream,boat);
box(.65,.75,.65,M.wood,boat,[-.48,1.2,1.6]);box(.65,.52,.65,M.wood,boat,[.45,1.1,1.9]);
cylinder(.14,.17,3.8,M.redLight,boat,[0,2.7,-.1],6);beam([-1.3,3.5,-.1],[1.3,3.5,-.1],.055,M.cream,boat);line([[-1.1,1.1,1.8],[0,4.5,-.1],[1.1,1.1,1.8]],'#636155',boat);line([[0,4.5,-.1],[0,1,-3.2]],'#636155',boat);
cylinder(.16,.16,.9,M.steel,boat,[.52,2.65,-.5],6);cylinder(.2,.2,.12,M.dark,boat,[.52,3.1,-.5],6);box(.6,.1,.8,M.cream,boat,[0,3.9,-.1]);glow(boat,[0,3.6,-.14],1.45,.9);mesh(new THREE.SphereGeometry(.13,8,6),M.lamp,boat,[0,3.6,-.14]);
for(let z of [-1,1])for(let x of [-1,1]){let tyre=mesh(new THREE.TorusGeometry(.25,.08,5,8),M.dark,boat,[x*1.23,.64,z]);tyre.rotation.y=Math.PI/2}
let ring=mesh(new THREE.TorusGeometry(.28,.09,5,10),M.redLight,boat,[.87,1.45,-.75]);ring.rotation.y=Math.PI/2;
for(let j=0;j<3;j++){let coil=mesh(new THREE.TorusGeometry(.25+j*.025,.025,4,12),M.cream,boat,[-.45,.92,.65]);coil.rotation.x=Math.PI/2}
const flagGeo=new THREE.PlaneGeometry(.65,.33,4,1);const flag=mesh(flagGeo,new THREE.MeshStandardMaterial({color:'#965247',side:THREE.DoubleSide,flatShading:true}),boat,[.32,4.3,-.1]);
// Hull strakes, deck planking, cabin frames and fishing equipment.
for(let y of [.35,.56])for(let side of [-1,1]){let pts=[[-3.3,.35],[-2.7,1.05],[-.9,1.28],[1.6,1.17],[2.65,.9]].map(([z,x])=>[side*x*.94,y,z]);line(pts,'#acaaa0',boat);}
for(let z=.2;z<2.5;z+=.23)beam([-.92,.815,z],[.92,.815,z],.012,M.dark,boat);
for(let x of [-.66,0,.66])box(.035,.64,.045,M.cream,boat,[x,1.82,-1.95]);
for(let side of [-1,1]){box(.045,.035,1.14,M.cream,boat,[side*.87,1.84,-1.18]);box(.045,.66,.035,M.cream,boat,[side*.87,1.84,-1.18]);}
for(let z of [.3,1.2,2.2])for(let side of [-1,1])beam([side*1.07,1,z],[side*1.07,1.35,z],.025,M.steel,boat);
beam([-1.07,1.35,.3],[-1.07,1.35,2.2],.025,M.cream,boat);beam([1.07,1.35,.3],[1.07,1.35,2.2],.025,M.cream,boat);
const winch=cylinder(.2,.2,.65,M.steel,boat,[.1,1.08,.8],12);winch.rotation.z=Math.PI/2;
beam([-.25,.8,.8],[-.25,1.12,.8],.04,M.steel,boat);beam([.45,.8,.8],[.45,1.12,.8],.04,M.steel,boat);
let hatch=box(.5,.06,.4,M.dark,boat,[-.45,2.46,-1.3]);
beam([.3,2.48,-1.6],[.35,3.45,-1.6],.018,M.steel,boat);
// Tidal foam stays along the headland; the drifting boat produces no travelling wake.
const foamMaterial=new THREE.LineBasicMaterial({color:'#a1b9ac',transparent:true,opacity:.3});const foamRings=[];
for(let k=0;k<3;k++){const pts=[];for(let i=0;i<=shoreSampleCount;i++){const p=shorePoint(i,3.65+k*.65);pts.push(new THREE.Vector3(20+p.x,0,-17+p.y));}const l=new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts),foamMaterial.clone());scene.add(l);foamRings.push(l);}
// Billowing haze: several drifting noise fields at different depths.
const fogSheets=[];for(let i=0;i<5;i++){let fm=new THREE.ShaderMaterial({transparent:true,depthWrite:false,side:THREE.DoubleSide,uniforms:{uTime:uniforms.uTime,uSeed:{value:i*17.3},uOpacity:{value:i<2?.14:.18}},vertexShader:`varying vec2 vUv;varying float vWorldHeight;void main(){vUv=uv;vWorldHeight=(modelMatrix*vec4(position,1.)).y;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,fragmentShader:`uniform float uTime,uSeed,uOpacity;varying vec2 vUv;varying float vWorldHeight;${noiseGLSL}void main(){float n=fbm(vec2(vUv.x*7.+uTime*.012+uSeed,vUv.y*4.-uTime*.006));float edge=smoothstep(0.,.18,vUv.y)*(1.-smoothstep(.42,1.,vUv.y))*sin(vUv.x*3.14159);float seaLayer=exp(-pow(max(0.,vWorldHeight-.65)/3.1,2.));float a=smoothstep(.25,.75,n)*edge*uOpacity*seaLayer;gl_FragColor=vec4(vec3(.69),a);}`});let m=mesh(new THREE.PlaneGeometry(200,21),fm,scene,[0,7,-18-i*26]);fogSheets.push(m)}
// Gulls and chimney smoke use continuous field-driven movement.
const birds=[];for(let i=0;i<9;i++){let geo=new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-.5,0,0),new THREE.Vector3(),new THREE.Vector3(.5,0,0)]);let b=new THREE.Line(geo,new THREE.LineBasicMaterial({color:'#324950',transparent:true,opacity:.65}));scene.add(b);birds.push({mesh:b,seed:random()*10,x:-18+random()*48,y:12+random()*10,z:-35-random()*35})}
const smoke=[];for(let i=0;i<12;i++){let s=new THREE.Sprite(new THREE.SpriteMaterial({map:glowMap,color:'#485153',transparent:true,depthWrite:false,opacity:.08}));scene.add(s);smoke.push(s)}
// Harbour and underwater wildlife are fully monochrome in the renderer.
const monochrome=c=>{if(c)c.setScalar(c.r*.2126+c.g*.7152+c.b*.0722);};
monochrome(fogColor);monochrome(scene.fog.color);
scene.traverse(o=>{
 if(o.isLight){monochrome(o.color);monochrome(o.groundColor);}
 for(const m of (o.material?(Array.isArray(o.material)?o.material:[o.material]):[])){monochrome(m.color);monochrome(m.emissive);}
 const a=o.geometry?.getAttribute('color');if(a){for(let i=0;i<a.count;i++){let y=a.getX(i)*.2126+a.getY(i)*.7152+a.getZ(i)*.0722;a.setXYZ(i,y,y,y);}a.needsUpdate=true;}
});
const localQA=['127.0.0.1','localhost'].includes(location.hostname),qaQuery=new URLSearchParams(location.search);
let frameCount=0;let time=localQA?Math.max(0,Math.min(40,Number(qaQuery.get('scene-time'))||0)):0,last=0,paused=reduced.matches||(['127.0.0.1','localhost'].includes(location.hostname)&&new URLSearchParams(location.search).has('sea-still')),visible=!document.hidden;
function syncMotion(){motionButton.setAttribute('aria-pressed',String(paused));motionButton.setAttribute('aria-label',paused?'Resume the sea':'Pause the sea');motionButton.title=paused?'Resume the sea':'Pause the sea';document.querySelector('#motion-icon').setAttribute('d',paused?'M8 5l10 7-10 7z':'M8 5v14M16 5v14')}
motionButton.addEventListener('click',()=>{paused=!paused;syncMotion()});syncMotion();reduced.addEventListener('change',()=>{paused=reduced.matches;syncMotion()});
addEventListener('visibilitychange',()=>{visible=!document.hidden;last=0});
function resize(){
 underwater.resize();small=innerWidth<650;camera.aspect=innerWidth/innerHeight;
 // Keep the viewing direction fixed. Narrow screens widen the lens / pull back
 // along the same axis so the island stays in frame without interaction.
 const baseTangent=Math.tan(THREE.MathUtils.degToRad(43/2));
 const referenceAspect=2846/1668;
 camera.fov=THREE.MathUtils.clamp(THREE.MathUtils.radToDeg(2*Math.atan(baseTangent*referenceAspect/camera.aspect)),43,60);
 const distanceScale=Math.max(1,baseTangent*referenceAspect/(camera.aspect*Math.tan(THREE.MathUtils.degToRad(camera.fov/2))));
 camera.position.copy(cameraBase).sub(lookBase).multiplyScalar(distanceScale).add(lookBase);
 camera.lookAt(lookBase);camera.updateProjectionMatrix();camera.updateMatrixWorld();
 renderer.setPixelRatio(Math.min(devicePixelRatio,small?1.5:1.65));renderer.setSize(innerWidth,innerHeight);
 reflectionTarget.setSize(Math.min(innerWidth,768),Math.round(Math.min(innerWidth,768)*innerHeight/innerWidth));roughGlass.resize();
}addEventListener('resize',resize);resize();
const travelEntrance=createTravelEntrance({canvas,camera,house:village.getObjectByName('east-water-house')});
const unfinishedEntrance=createUnfinishedEntrance({canvas,camera,house:keeperShack});
const blogEntrance=createBlogEntrance({canvas,camera,house:village.getObjectByName('attic-house')});
document.addEventListener('blogvisibilitychange',()=>{last=0});
document.addEventListener('unfinishedvisibilitychange',()=>{last=0});
function animate(now){requestAnimationFrame(animate);if(!visible||(document.body.classList.contains('visitors-open')||document.body.classList.contains('blog-open')||document.body.classList.contains('unfinished-open')))return;let dt=last?Math.min((now-last)/1000,.05):0;last=now;if(!paused)time+=dt;
 travelEntrance.update(dt);blogEntrance.update(dt);unfinishedEntrance.update(dt);
 sheep.update(paused?0:dt);
 uniforms.uTime.value=time;underwater.update(time);harbourAtmosphere.update(time);
 buoys.forEach(b=>{let x=b.x+Math.sin(time*.13+b.seed)*.12,z=b.z+Math.sin(time*.09+b.seed)*.12;b.group.position.set(x,seaHeight(x,z,time),z);b.group.rotation.x=(seaHeight(x,z+.5,time)-seaHeight(x,z-.5,time))*.55;b.group.rotation.z=(seaHeight(x-.5,z,time)-seaHeight(x+.5,z,time))*.55;b.light.material.opacity=.24+.12*Math.pow(Math.max(0,Math.sin(time*.7+b.seed)),4);});
 let bx=boatAnchor.x+Math.sin(time*.055)*1.1,bz=boatAnchor.y+Math.sin(time*.043)*.8;boat.position.set(bx,seaHeight(bx,bz,time)+.1,bz);let heading=-.62+Math.sin(time*.08)*.055;boat.rotation.y=heading;let fore=seaHeight(bx-Math.sin(heading)*2,bz-Math.cos(heading)*2,time),aft=seaHeight(bx+Math.sin(heading)*2,bz+Math.cos(heading)*2,time);boat.rotation.x=(aft-fore)/4;boat.rotation.z=(seaHeight(bx-1,bz,time)-seaHeight(bx+1,bz,time))/2*.65;
 let fp=flag.geometry.attributes.position;for(let i=0;i<fp.count;i++)fp.setZ(i,Math.sin(fp.getX(i)*9+time*3.1)*.07*(fp.getX(i)+.34));fp.needsUpdate=true;
 beaconPivot.rotation.y=time*.15+.8;towerGlow.material.opacity=.65+Math.pow(Math.max(0,Math.cos(beaconPivot.rotation.y-2.8)),10)*.35;
 foamRings.forEach((l,k)=>{const a=l.geometry.attributes.position;for(let i=0;i<a.count;i++){const p=shorePoint(i,3.65+k*.65+Math.sin(time*.5)*.18);a.setXYZ(i,20+p.x,seaHeight(20+p.x,-17+p.y,time)+.06,-17+p.y);}a.needsUpdate=true;l.material.opacity=.07+Math.sin(time*.6+k)*.025;});
 birds.forEach((b,i)=>{let t=time*.07+b.seed;b.mesh.position.set(b.x+Math.sin(t)*10,b.y+Math.sin(t*1.7)*1.6,b.z+Math.cos(t)*8);let p=b.mesh.geometry.attributes.position,h=Math.sin(time*(2.2+i*.11)+b.seed)*.22;p.setY(0,h);p.setY(2,h);p.needsUpdate=true;b.mesh.rotation.y=-t});
 smoke.forEach((s,i)=>{let age=(time*.19+i/12)%1;let local=new THREE.Vector3(.52,3.15,-.5);boat.localToWorld(local);s.position.set(local.x+age*2.6+Math.sin(time*.6+i)*age*.2,local.y+age*3,local.z+age*.5);s.scale.setScalar(.2+age*1.2);s.material.opacity=(1-age)*.075});
 if(frameCount++%2===0||paused){
   reflectionCamera.projectionMatrix.copy(camera.projectionMatrix);reflectionCamera.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
   reflectionCamera.position.copy(camera.position);reflectionCamera.position.y*=-1;reflectionCamera.up.set(0,-1,0);
   camera.getWorldDirection(reflectionLook);reflectionLook.add(camera.position);reflectionLook.y*=-1;reflectionCamera.lookAt(reflectionLook);reflectionCamera.updateMatrixWorld();
   reflectionMatrix.copy(biasMatrix).multiply(reflectionCamera.projectionMatrix).multiply(reflectionCamera.matrixWorldInverse);
   water.visible=false;renderer.clippingPlanes=[waterClip];renderer.setRenderTarget(reflectionTarget);renderer.clear();renderer.render(scene,reflectionCamera);renderer.setRenderTarget(null);renderer.clippingPlanes=[];water.visible=true;
 }
 underwater.render();roughGlass.render(scene);
 if(!document.body.classList.contains('ready')){document.body.classList.add('ready');status.textContent='Sea ready.';}
}
canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();document.body.classList.add('fallback');document.body.classList.remove('ready');status.textContent='The sea is resting. Reload to return to the harbour.'});
requestAnimationFrame(animate);
