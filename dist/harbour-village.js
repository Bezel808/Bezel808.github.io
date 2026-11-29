import * as THREE from './vendor/three.module.js';

// Expansion shares the original island's origin, sea level and human scale.
// Stable building IDs are reserved for future project links; no empty links/UI.
export const villageLots = [
 {id:'repair-shed',kind:'shed',x:-4.5,z:-24.9,y:3,w:5.8,d:4.2,h:2.45,yaw:.722,noChimney:true},
 {id:'storehouse',kind:'barn',x:2.65,z:-35.5,y:3,w:5.4,d:4.5,h:3.3,yaw:.70},
 {id:'attic-house',kind:'attic',x:12.8,z:-45.86,y:3,w:5.0,d:4.5,h:3.8,yaw:.55},
 {id:'west-water-house',kind:'gable',x:-8.6,z:-9.8,y:1.63,w:3.7,d:3.5,h:2.65,yaw:.78,stilt:true},
 {id:'east-water-house',kind:'shed',x:23.51,z:-3.83,y:1.63,w:3.8,d:3.5,h:2.75,yaw:-.92,stilt:true,scale:.8},
];
// Clockwise coastline in the original island's local XZ plane, with a concave bay.
const controlCoast=[[-36,-8],[-33,-15],[-23,-24],[-10,-35],[0,-34],[5,-20],[9,-6],[10,2],[9,7],[5,8],[-1,8],[-7,6],[-10,1],[-13,-4],[-19,-5],[-23,0],[-28,0],[-33,-2],[-35,-5]];
const shoreCurve=new THREE.CatmullRomCurve3(controlCoast.map(([x,z])=>new THREE.Vector3(x,0,z)),true,'catmullrom',.18);
const coast=Array.from({length:140},(_,i)=>{const p=shoreCurve.getPointAt(i/140);return [p.x,p.z];});
export const shoreSampleCount=coast.length;
const palette={wood:'#52524e',pale:'#74746d',dark:'#282a29',trim:'#65665f',metal:'#676863',lightMetal:'#85857c',oldMetal:'#494d4a',glass:'#9c9c90',ground:'#575c57',path:'#777a70'};
const materials=Object.fromEntries(Object.entries(palette).map(([k,color])=>[k,new THREE.MeshStandardMaterial({color,roughness:.96,side:THREE.DoubleSide,...(k==='glass'?{emissive:'#c3c3b5',emissiveIntensity:.85}: {})})]));
// Fine, directional grain is a subtle surface normal detail, with no RGB grain overlay.
if(typeof document!=='undefined'){
 const canvas=document.createElement('canvas');canvas.width=256;canvas.height=128;const ctx=canvas.getContext('2d');ctx.fillStyle='#808080';ctx.fillRect(0,0,256,128);
 let seed=912;const rand=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};
 for(let i=0;i<180;i++){let x=rand()*256,y=rand()*128;ctx.strokeStyle=`rgba(${i%2?'40,40,40':'210,210,210'},${.07+rand()*.13})`;ctx.lineWidth=.3+rand()*.5;ctx.beginPath();ctx.moveTo(x,y);ctx.bezierCurveTo(x+18,y-2,x+45,y+2,x+20+rand()*90,y);ctx.stroke();}
 const grain=new THREE.CanvasTexture(canvas);grain.wrapS=grain.wrapT=THREE.RepeatWrapping;grain.repeat.set(2,2);for(const name of ['wood','pale','trim']){materials[name].bumpMap=grain;materials[name].bumpScale=.018;}
}
function add(g,geometry,mat,pos=[0,0,0]){const m=new THREE.Mesh(geometry,typeof mat==='string'?materials[mat]:mat);m.position.set(...pos);g.add(m);return m;}
function box(g,w,h,d,mat,pos){return add(g,new THREE.BoxGeometry(w,h,d),mat,pos);}
function strut(g,a,b,r=.055,mat='wood'){const p=new THREE.Vector3(...a),q=new THREE.Vector3(...b);const m=add(g,new THREE.CylinderGeometry(r,r,p.distanceTo(q),6),mat,p.clone().add(q).multiplyScalar(.5).toArray());m.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),q.sub(p).normalize());return m;}
// Merge static geometry per material WITHIN each building, retaining pickable groups.
function batch(group){group.updateMatrixWorld(true);const buckets=new Map();for(const m of [...group.children]){if(!m.isMesh)continue;const g=m.geometry.index?m.geometry.toNonIndexed():m.geometry.clone();g.applyMatrix4(m.matrix);if(!buckets.has(m.material))buckets.set(m.material,[]);buckets.get(m.material).push(g);group.remove(m);m.geometry.dispose();}
 for(const [mat,gs]of buckets){const out=new THREE.BufferGeometry();for(const key of ['position','normal','uv']){if(!gs.every(g=>g.getAttribute(key)))continue;const size=gs[0].getAttribute(key).itemSize;const values=new Float32Array(gs.reduce((n,g)=>n+g.getAttribute(key).array.length,0));let offset=0;for(const g of gs){values.set(g.getAttribute(key).array,offset);offset+=g.getAttribute(key).array.length;}out.setAttribute(key,new THREE.BufferAttribute(values,size));}gs.forEach(g=>g.dispose());out.computeBoundingSphere();add(group,out,mat);}
 return group;
}
export function shorePoint(index,offset=0){const n=coast.length,i=(index%n+n)%n,p=new THREE.Vector2(...coast[i]),prev=new THREE.Vector2(...coast[(i+n-1)%n]),next=new THREE.Vector2(...coast[(i+1)%n]);const a=p.clone().sub(prev).normalize(),b=next.clone().sub(p).normalize();const normal=new THREE.Vector2(a.y+b.y,-a.x-b.x).normalize();const denom=Math.max(.45,normal.dot(new THREE.Vector2(a.y,-a.x)));return p.addScaledVector(normal,offset/denom);}
const terrainPads=[...villageLots.filter(l=>!l.stilt),{x:19,z:-17,w:4.5,d:4.5,yaw:0},{x:23.9,z:-15,w:5.4,d:5,yaw:.16}];
export function terrainHeight(x,z){
 const lx=x-20,lz=z+17;let edgeDistanceSquared=Infinity;
 for(let i=0;i<coast.length;i++){const a=coast[i],b=coast[(i+1)%coast.length],dx=b[0]-a[0],dz=b[1]-a[1],u=THREE.MathUtils.clamp(((lx-a[0])*dx+(lz-a[1])*dz)/(dx*dx+dz*dz),0,1);edgeDistanceSquared=Math.min(edgeDistanceSquared,(lx-a[0]-u*dx)**2+(lz-a[1]-u*dz)**2);}
 let relief=(.34*Math.sin(x*.23+z*.12)+.20*Math.cos(z*.31-x*.09)+.10*Math.sin(x*.47-z*.21))*THREE.MathUtils.smoothstep(Math.sqrt(edgeDistanceSquared),0,3.0);
 for(const p of terrainPads){const dx=x-p.x,dz=z-p.z,c=Math.cos(p.yaw),sn=Math.sin(p.yaw),px=c*dx-sn*dz,pz=sn*dx+c*dz;const distance=Math.hypot(Math.max(0,Math.abs(px)-(p.w/2+.8)),Math.max(0,Math.abs(pz-.4)-(p.d/2+1.1)));relief*=THREE.MathUtils.smoothstep(distance,0,2.8);}
 return 3+relief;
}
const footpaths=[
 {width:1.0,points:[[-1.7,-23.2],[.2,-25.7],[6,-26],[14,-21],[18,-15],[16,-10.5]]},
 {width:.85,points:[[4.1,-33.6],[5.1,-30],[6,-26]]},
 {width:.9,points:[[13.9,-43.6],[12,-36],[10,-30],[6,-26]]},
 {width:.8,points:[[-1.7,-19.2],[-1.7,-23.2]]},
 {width:.8,points:[[18,-15],[23,-12]]},
];
export function createFootpathMaterial(){
 const material=new THREE.MeshStandardMaterial({vertexColors:true,roughness:1,side:THREE.DoubleSide});
 const segments=[],widths=[];for(const trail of footpaths){const curve=new THREE.CatmullRomCurve3(trail.points.map(([x,z])=>new THREE.Vector3(x,0,z)),false,'catmullrom',.12);const samples=curve.getPoints(Math.max(3,trail.points.length*2));for(let i=0;i<samples.length-1;i++){const a=samples[i],b=samples[i+1];segments.push(new THREE.Vector4(a.x,a.z,b.x,b.z));widths.push(trail.width);}}
 material.onBeforeCompile=shader=>{
  shader.uniforms.uTrailSegments={value:segments};shader.uniforms.uTrailWidths={value:widths};
  shader.vertexShader='varying vec2 vTrailPosition;\n'+shader.vertexShader;
  shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvTrailPosition=(modelMatrix*vec4(position,1.)).xz;');
  shader.fragmentShader=`varying vec2 vTrailPosition;uniform vec4 uTrailSegments[${segments.length}];uniform float uTrailWidths[${segments.length}];\n`+shader.fragmentShader;
  shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
   float trailDistance=1000.;
   for(int i=0;i<${segments.length};i++){
    vec2 a=uTrailSegments[i].xy,b=uTrailSegments[i].zw,ab=b-a;
    float t=clamp(dot(vTrailPosition-a,ab)/max(.001,dot(ab,ab)),0.,1.);
    trailDistance=min(trailDistance,length(vTrailPosition-a-t*ab)/uTrailWidths[i]);
   }
   float drift=.08*sin(vTrailPosition.x*1.8+vTrailPosition.y*.7)+.045*sin(vTrailPosition.y*3.1-vTrailPosition.x*.5);
   float worn=1.-smoothstep(.08,1.05,trailDistance+drift);
   float pressure=.83+.10*sin(vTrailPosition.x*.82+vTrailPosition.y*.41)*sin(vTrailPosition.y*1.3);
   diffuseColor.rgb*=1.+.38*worn*pressure;
  `);
 };material.customProgramCacheKey=()=>`trodden-soil-${segments.length}`;return material;
}
// A rounded upper shoulder, varied bank and submerged apron replace the two large slope bands.
export const shoreProfile=[[-1.4,3],[-.8,2.98],[-.1,2.82],[.65,2.4],[1.45,1.8],[2.3,1.05],[3.15,.35],[3.9,-.35],[4.65,-1.0],[5.3,-1.8]];
export function createVillageGround(){const group=new THREE.Group();group.name='expanded-original-island';const contour=coast.map((_,i)=>shorePoint(i,shoreProfile[0][0]));const vertices=[],colors=[],indices=[];
 const heights=[];
 for(let r=0;r<shoreProfile.length;r++)for(let i=0;i<coast.length;i++){
  const phase=i*.83+r*1.37,envelope=Math.sin(Math.PI*r/(shoreProfile.length-1));
  const offset=shoreProfile[r][0]+(r===0?0:envelope*(.11*Math.sin(phase)+.055*Math.sin(i*2.1-r)));
  const shift=r===0?0:(r%2?.27:-.17)+.08*Math.sin(i*1.5+r);
  const j=i+shift,lo=Math.floor(j),blend=j-lo,p=shorePoint(lo,offset).lerp(shorePoint(lo+1,offset),blend);
  let y=r===0?terrainHeight(p.x+20,p.y-17):shoreProfile[r][1]+(r<2?.018:.095)*envelope*Math.sin(i*1.27+r*2.31);
  if(r)y=Math.min(y,heights[(r-1)*coast.length+i]-.025);
  if(r>0&&r<4){for(const [x,z]of [[16.36,-10.52],[-1.7,-19.02]]){const distance=Math.hypot(p.x+20-x,p.y-17-z),contact=1.-THREE.MathUtils.smoothstep(distance,.45,1.45);y=THREE.MathUtils.lerp(y,2.98,contact);}}
  if(r)y=Math.min(y,heights[(r-1)*coast.length+i]-.025);heights.push(y);
  vertices.push(p.x,y,p.y);
  const dry=new THREE.Color('#5a605c'),wet=new THREE.Color('#343e3f');
  const c=dry.lerp(wet,THREE.MathUtils.smoothstep(2.2-y,0,3.6)*.86);c.multiplyScalar(1+.022*Math.sin(i*2.3+r*.73));colors.push(c.r,c.g,c.b);
 }
 // Subdivide top triangles uniformly so neighbouring triangles share their edges.
 const topPositions=[],topNormals=[],topColors=[];
 const emit=(a,b,c,level)=>{if(level){const ab=a.clone().add(b).multiplyScalar(.5),bc=b.clone().add(c).multiplyScalar(.5),ca=c.clone().add(a).multiplyScalar(.5);emit(a,ab,ca,level-1);emit(ab,b,bc,level-1);emit(ca,bc,c,level-1);emit(ab,bc,ca,level-1);return;}
  for(const p of [c,b,a]){const x=p.x+20,z=p.y-17,y=terrainHeight(x,z);topPositions.push(p.x,y,p.y);const n=new THREE.Vector3(terrainHeight(x-.04,z)-terrainHeight(x+.04,z),.08,terrainHeight(x,z-.04)-terrainHeight(x,z+.04)).normalize();topNormals.push(n.x,n.y,n.z);const color=new THREE.Color('#5a605c').multiplyScalar(.98+.025*Math.sin(x*.19+z*.13));topColors.push(color.r,color.g,color.b);}};
 for(const t of THREE.ShapeUtils.triangulateShape(contour,[]))emit(contour[t[0]],contour[t[1]],contour[t[2]],4);
 const top=new THREE.BufferGeometry();top.setAttribute('position',new THREE.Float32BufferAttribute(topPositions,3));top.setAttribute('normal',new THREE.Float32BufferAttribute(topNormals,3));top.setAttribute('color',new THREE.Float32BufferAttribute(topColors,3));add(group,top,createFootpathMaterial());
 for(let r=0;r<shoreProfile.length-1;r++)for(let i=0;i<coast.length;i++){let a=r*coast.length+i,b=r*coast.length+(i+1)%coast.length,c=a+coast.length,d=b+coast.length;if((r+i)%2)indices.push(a,b,d,a,d,c);else indices.push(a,b,c,b,d,c);}
 const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));geo.setIndex(indices);geo.computeVertexNormals();const bank=add(group,geo,new THREE.MeshStandardMaterial({vertexColors:true,roughness:1,flatShading:true,side:THREE.DoubleSide}));bank.name='graded-shore-bank';return group;}
function roofSheet(g,w,d,pos,slope,material){const geo=new THREE.PlaneGeometry(w,d,2,Math.ceil(d/.075)),p=geo.attributes.position;for(let i=0;i<p.count;i++)p.setZ(i,Math.sin(p.getY(i)*65)*.016);geo.computeVertexNormals();const m=add(g,geo,material,pos);m.rotation.set(-Math.PI/2, slope,0);return m;}
function windowFrame(g,x,y,z,w=.66,h=.72){(g.userData.windowLights??=[]).push({position:[x,y,z+.18],normal:[0,0,1],width:w});box(g,w+.15,h+.15,.09,'dark',[x,y,z]);box(g,w,h,.035,'glass',[x,y,z+.055]);for(const dx of [-w/2,0,w/2])box(g,.045,h+.14,.08,'wood',[x+dx,y,z+.09]);for(const dy of [-h/2,0,h/2])box(g,w+.13,.045,.08,'trim',[x,y+dy,z+.09]);box(g,w+.25,.08,.19,'pale',[x,y-h/2-.06,z+.08]);}
function createRepairShed(lot){
 const g=new THREE.Group();g.name=lot.id;g.userData={buildingId:lot.id,projectId:null,windowLights:[]};const {w,d}=lot;
 const roofHeight=z=>2.79-z*.135;
 box(g,w,2.38,d,'dark',[0,1.24,0]);
 for(const side of [-1,1]){
  const z=side*d/2,height=roofHeight(z)-.10;
  for(let i=0;i<22;i++){const x=-w/2+(i+.5)*w/22;const plank=box(g,w/22-.025,height-.04,.085,['wood','trim','wood','oldMetal','pale','wood'][i%6],[x,height/2+.06,z]);plank.rotation.z=.003*Math.sin(i*13);}
  for(let i=0;i<17;i++){const z=-d/2+(i+.5)*d/17,height=roofHeight(z)-.11;box(g,.09,height-.04,d/17-.022,['wood','trim','wood','pale','oldMetal'][i%5],[side*w/2,height/2+.06,z]);}
  for(const y of [.24,1.95])box(g,w+.07,.075,.13,'wood',[0,y,side*(d/2+.035)]);
 }
 for(const x of [-w/2,w/2])for(const z of [-d/2,d/2])box(g,.13,roofHeight(z)-.05,.13,'trim',[x,(roofHeight(z)-.05)/2,z]);
 const front=d/2+.11;windowFrame(g,-.96,1.48,front,.61,.72);
 const doorX=1.25;box(g,1.02,1.98,.13,'dark',[doorX,1.06,front]);for(let i=0;i<6;i++)box(g,.14,1.87,.065,i%3?'wood':'trim',[doorX-.43+i*.17,1.06,front+.08]);
 for(const x of [doorX-.57,doorX+.57])box(g,.10,2.1,.16,'trim',[x,1.07,front+.13]);box(g,1.23,.11,.17,'pale',[doorX,2.10,front+.14]);box(g,.06,.13,.08,'dark',[doorX+.31,1.03,front+.17]);
 // One long roof plane falls gently from back to front and covers the right porch.
 const roofDepth=d+1.58,roofZ=.43,pitch=.135;
 for(let i=0;i<9;i++){const x=-w/2-.37+(i+.5)*(w+.74)/9;const geo=new THREE.PlaneGeometry((w+.74)/9+.045,roofDepth,18,2),p=geo.attributes.position;for(let j=0;j<p.count;j++)p.setZ(j,Math.sin(p.getX(j)*65)*.014);geo.computeVertexNormals();const panel=add(g,geo,['metal','oldMetal','metal','lightMetal','metal'][i%5],[x,roofHeight(roofZ)+(i%3)*.007,roofZ]);panel.rotation.x=-Math.PI/2+Math.atan(pitch);}
 for(const z of [-d/2-.35,d/2+1.18])box(g,w+.8,.12,.14,'trim',[0,roofHeight(z)-.03,z]);
 for(const x of [-w/2-.32,w/2+.32])strut(g,[x,roofHeight(-d/2-.35)-.04,-d/2-.35],[x,roofHeight(d/2+1.18)-.04,d/2+1.18],.06,'wood');
 // Narrow open porch with slim posts and two uneven doorstep boards.
 box(g,2.8,.12,1.03,'wood',[1.55,.12,d/2+.5]);
 for(const x of [.18,w/2+.16]){const z=d/2+1.02,y=roofHeight(z)-.06;strut(g,[x,.04,z],[x,y,z],.048,'trim');strut(g,[x,y-.42,z],[x-.27,y,z],.033,'wood');}
 for(let j=0;j<2;j++)box(g,1.18,.10,.28,'trim',[doorX,.09-j*.05,d/2+1.12+j*.25]);
 for(const x of [-w/2+.2,w/2-.2])box(g,.32,.18,.34,'oldMetal',[x,.02,-d/2+.2]);
 batch(g);g.position.set(lot.x,lot.y,lot.z);g.rotation.y=lot.yaw;g.scale.setScalar(lot.scale??1);return g;
}
export function createVillageHouse(lot){if(lot.id==='repair-shed')return createRepairShed(lot);const g=new THREE.Group();g.name=lot.id;g.userData={buildingId:lot.id,projectId:null,windowLights:[]};const {w,d,h,kind}=lot;
 box(g,w,h,d,'dark',[0,h/2,0]);box(g,w+.18,.18,d+.15,'wood',[0,.09,0]);
 // Varied individual planks, corner joinery, occasional metal repairs.
 for(const side of [-1,1])for(let j=0;j<Math.ceil(h/.22);j++){
  const y=.2+j*.22;box(g,w,.195,.07,j%6===0?'pale':j%3?'wood':'trim',[0,y,side*(d/2+.025)]);
  box(g,.07,.195,d,j%5===0?'trim':'wood',[side*(w/2+.025),y,0]);
 }
 for(const x of [-w/2,w/2])for(const z of [-d/2,d/2])box(g,.13,h+.1,.13,'pale',[x,h/2,z]);
 const z=d/2+.08;const doorX=kind==='shed'?w*.22:0;
 if(kind==='barn'){
  // A framed sliding double door with visible joinery, track, rollers and latch.
  const doorWidth=3.25,doorHeight=2.78;
  box(g,doorWidth+.24,doorHeight+.2,.15,'dark',[0,doorHeight/2+.06,z+.04]);
  for(const side of [-1,1]){
   const cx=side*.82;
   for(let j=0;j<7;j++)box(g,.22,doorHeight-.10,.11,j%3?'wood':'trim',[cx-.7+j*.233,doorHeight/2+.06,z+.15]);
   for(const yy of [.22,1.46,doorHeight-.05])box(g,1.58,.11,.15,'pale',[cx,yy,z+.23]);
   for(const xx of [cx-.74,cx+.74])box(g,.12,doorHeight,.15,'trim',[xx,doorHeight/2+.06,z+.23]);
   strut(g,[cx-.65,.3,z+.29],[cx+.65,doorHeight-.13,z+.29],.065,'pale');
   strut(g,[cx+.65,.3,z+.29],[cx-.65,doorHeight-.13,z+.29],.05,'trim');
   for(const xx of [cx-.5,cx+.5]){box(g,.065,.40,.07,'dark',[xx,doorHeight+.10,z+.27]);const wheel=add(g,new THREE.TorusGeometry(.085,.025,5,12),'dark',[xx,doorHeight+.31,z+.27]);}
   box(g,.05,.28,.10,'dark',[side*.13,1.18,z+.34]);
  }
  box(g,4.55,.10,.12,'dark',[0,doorHeight+.32,z+.21]);
  for(const xx of [-1.82,1.82])box(g,.17,doorHeight+.4,.21,'pale',[xx,doorHeight/2+.15,z+.06]);
  box(g,3.85,.17,.25,'pale',[0,doorHeight+.13,z+.04]);
  box(g,.48,.075,.08,'dark',[0,1.43,z+.36]);
 }else{
  box(g,.95,1.95,.12,'dark',[doorX,1.02,z+.02]);for(let i=0;i<5;i++)box(g,.165,1.84,.07,i%2?'trim':'wood',[doorX-.36+i*.18,1.01,z+.10]);box(g,1.08,.11,.18,'pale',[doorX,2.02,z+.12]);strut(g,[doorX-.39,.2,z+.16],[doorX+.39,1.85,z+.16],.032,'pale');box(g,.055,.1,.08,'dark',[doorX+.3,1.05,z+.17]);
  windowFrame(g,-w*.30,1.8,z+.05,.68,.78);if(kind!=='shed')windowFrame(g,w*.30,1.8,z+.05,.6,.78);
 }
 // Side windows have their own outward normals for correctly occluded light halos.
 for(const side of (kind==='barn'?[-1,1]:[-1]))for(const zz of (kind==='barn'?[-.95,.95]:[-.35])){
  const sideWindow=new THREE.Group();windowFrame(sideWindow,0,kind==='barn'?2.05:1.7,0,kind==='barn'?.78:.68,.7);sideWindow.rotation.y=side*Math.PI/2;sideWindow.position.set(side*(w/2+.07),0,zz);sideWindow.updateMatrix();
  for(const light of sideWindow.userData.windowLights){const p=new THREE.Vector3(...light.position).applyMatrix4(sideWindow.matrix),n=new THREE.Vector3(...light.normal).transformDirection(sideWindow.matrix);g.userData.windowLights.push({...light,position:p.toArray(),normal:n.toArray()});}
  for(const m of [...sideWindow.children]){m.updateMatrix();m.applyMatrix4(sideWindow.matrix);g.add(m);}
 }
 const peak=kind==='attic'?1.8:1.25;
 if(kind==='shed'){
  for(let i=0;i<7;i++){const z=-d/2-.38+(i+.5)*(d+.76)/7;roofSheet(g,w+.95,(d+.76)/7+.045,[0,h+.35+(i%3)*.008,z],.075,['metal','oldMetal','metal','lightMetal','metal','oldMetal','metal'][i]);}
  for(const zz of [-d/2-.3,d/2+.3])strut(g,[-w/2-.3,h+.35+w*.0375,zz],[w/2+.3,h+.35-w*.0375,zz],.065,'dark');
 }else{
  for(const side of [-1,1]){const shape=new THREE.Shape();shape.moveTo(-w/2,0);shape.lineTo(w/2,0);shape.lineTo(0,peak);shape.closePath();add(g,new THREE.ShapeGeometry(shape),'wood',[0,h,side*d/2]);for(let i=0;i<6;i++){const x=-w/2+(i+.5)*w/6,ph=peak*(1-Math.abs(x)/(w/2));box(g,.06,ph,.08,'trim',[x,h+ph/2,side*(d/2+.04)]);}}
  const half=w/2+.32,rise=peak+.12,slope=Math.atan2(rise,half),run=Math.hypot(half,rise);
  for(const side of [-1,1])for(let i=0;i<7;i++){const x=side*half/2,z=-d/2-.35+(i+.5)*(d+.7)/7;roofSheet(g,run+.055,(d+.7)/7+.045,[x,h+peak-rise/2+(i%3)*.008,z],side*slope,['metal','oldMetal','metal','lightMetal','metal','oldMetal','metal'][i]);}
  strut(g,[0,h+peak+.03,-d/2-.4],[0,h+peak+.03,d/2+.4],.075,'pale');
  if(kind==='attic')windowFrame(g,0,h+.53,d/2+.075,.48,.55);
 }
 if(kind!=='shed'){const half=w/2+.32,rise=peak+.12,slope=Math.atan2(rise,half);roofSheet(g,.75,.65,[-half*.65,h+peak-rise*.65+.035,-d*.2],-slope,'oldMetal');}
 // Porch canopy and visible supports; door opens onto a usable deck.
 const porchDepth=lot.stilt?1.05:.72;box(g,w+.3,.13,porchDepth,'wood',[0,.11,d/2+porchDepth/2]);
 if(kind!=='barn'){for(const x of [-w/2+.1,w/2-.1]){strut(g,[x,.05,d/2+porchDepth],[x,2.3,d/2+porchDepth],.055);strut(g,[x,1.8,d/2+porchDepth],[x*.72,2.3,d/2+porchDepth],.035,'trim');}
 for(let i=0;i<5;i++)roofSheet(g,(w+.5)/5+.04,porchDepth+.35,[-w/2-.25+(i+.5)*(w+.5)/5,2.35,d/2+porchDepth/2],.01,['oldMetal','metal'][i%2]);
 strut(g,[-w/2,2.28,d/2+porchDepth],[w/2,2.28,d/2+porchDepth],.06,'dark');}
 // Chimneys, repair patches and a small supply crate vary per house.
 if(!lot.stilt&&!lot.noChimney){const cy=h+(kind==='shed'?.4:peak*.7);box(g,.30,.9,.32,'oldMetal',[w*.27,cy+.3,-d*.25]);box(g,.42,.11,.43,'dark',[w*.27,cy+.78,-d*.25]);g.userData.chimney=[w*.27,cy+.86,-d*.25];}
 box(g,.64,.58,.55,'wood',[w*.5+.43,.30,d*.1]);for(const y of [.1,.48])box(g,.67,.065,.58,'pale',[w*.5+.43,y,d*.1]);
 if(lot.stilt){const tyre=add(g,new THREE.TorusGeometry(.26,.075,6,12),'dark',[-w*.36,-.18,d/2+porchDepth+.10]);tyre.rotation.z=.15;}
 // Roof thickness, fascia and exposed rafter ends articulate the silhouette.
 if(kind==='shed'){
  for(const zz of [-d/2-.30,d/2+.30]){const fascia=box(g,w+.66,.14,.13,'trim',[0,h+.28,zz]);fascia.rotation.z=-.075;}
  for(const xx of [-w/2-.24,w/2+.24])box(g,.12,.14,d+.67,'dark',[xx,h+.28-xx*.075,0]);
  for(let i=0;i<5;i++){const x=-w/2+.3+i*(w-.6)/4;box(g,.09,.15,d+.6,'wood',[x,h+.21-x*.075,0]);}
 }else{
  for(const zz of [-d/2-.34,d/2+.34])for(const side of [-1,1])strut(g,[0,h+peak-.035,zz],[side*(w/2+.28),h-.14,zz],.075,'pale');
  for(const side of [-1,1]){box(g,.13,.17,d+.72,'dark',[side*(w/2+.27),h-.12,0]);for(let j=0;j<6;j++)strut(g,[side*(w/2-.10),h-.25,-d/2+j*d/5],[side*(w/2+.32),h-.10,-d/2+j*d/5],.05,'trim');}
 }
 // Structural frame and irregular siding repairs on the now-visible side walls.
 for(const side of [-1,1]){
  for(const y of [.3,h-.25])box(g,.115,.10,d+.1,'trim',[side*(w/2+.07),y,0]);
  strut(g,[side*(w/2+.09),.36,-d*.35],[side*(w/2+.09),h-.3,d*.32],.055,'pale');
  for(let j=0;j<8;j++){const zz=-d/2+.23+j*(d-.46)/7;box(g,.09,.65+.12*(j%3),.15,'oldMetal',[side*(w/2+.08),.56,zz]);}
  for(let j=0;j<6;j++){const yy=.5+j*.36;box(g,.095,.018,.5,'dark',[side*(w/2+.065),yy,-.6+(j%3)*.6]);}
 }
 for(let j=0;j<5;j++){const xx=-w/2+.25+j*(w-.5)/4;for(const yy of [.42,h-.4]){const nail=add(g,new THREE.CylinderGeometry(.024,.024,.02,5),'dark',[xx,yy,d/2+.07]);nail.rotation.x=Math.PI/2;}}
 // Raised footings, door steps and rain sill. Secondary windows on the attic level.
 if(!lot.stilt){for(const x of [-w*.37,w*.37])for(const z of [-d*.35,d*.35])box(g,.38,.22,.38,'oldMetal',[x,.03,z]);for(let j=0;j<2;j++)box(g,1.24,.12,.28,'pale',[doorX,.12-j*.06,d/2+porchDepth+.1+j*.26]);}
 if(kind==='attic'){windowFrame(g,-w*.27,3.05,d/2+.12,.65,.65);windowFrame(g,w*.27,3.05,d/2+.12,.65,.65);box(g,w+.08,.12,.16,'pale',[0,2.6,d/2+.08]);}
 // Narrow shutters beside the main windows, with uneven slats rather than flat decals.
 if(kind!=='barn')for(const x of [-w*.30-.53,-w*.30+.53]){box(g,.25,.91,.08,'wood',[x,1.8,d/2+.19]);for(let j=0;j<5;j++)box(g,.27,.032,.06,'trim',[x,1.47+j*.16,d/2+.24]);}
 // One barrel and a hanging coil give the working dock a useful sense of scale.
 const barrelX=w*.5+.35,barrelZ=-d*.28;
 add(g,new THREE.CylinderGeometry(.24,.23,.66,12),'wood',[barrelX,.34,barrelZ]);for(const y of [.09,.52])add(g,new THREE.CylinderGeometry(.252,.252,.05,12),'dark',[barrelX,y,barrelZ]);
 const coil=add(g,new THREE.TorusGeometry(.17,.025,5,16),'pale',[-w*.43,1.0,d/2+.24]);for(let i=1;i<3;i++)add(g,new THREE.TorusGeometry(.17+i*.025,.018,4,16),'trim',[-w*.43,1.0,d/2+.24]);
 batch(g);g.position.set(lot.x,lot.y,lot.z);g.rotation.y=lot.yaw;g.scale.setScalar(lot.scale??1);return g;
}
function walkway(g,a,b,width=1.6,y=1.55,rails=true){const dx=b[0]-a[0],dz=b[1]-a[1],length=Math.hypot(dx,dz),ux=dx/length,uz=dz/length,nx=uz,nz=-ux;const at=(t,s,h)=>[a[0]+ux*t+nx*s,h,a[1]+uz*t+nz*s];
 for(let t=.12;t<length;t+=.29){const phase=t*19.7+a[0]*3;const m=box(g,width+.07*Math.sin(phase),.13,.275,Math.round(t*10)%5?'wood':'trim',at(t,.025*Math.sin(phase),y+.008*Math.cos(phase)));m.rotation.y=Math.atan2(ux,uz)+.022*Math.sin(phase);m.rotation.z=.008*Math.cos(phase);}
 for(const s of [-width*.37,width*.37])strut(g,at(0,s,y-.2),at(length,s,y-.2),.10,'dark');
 const count=Math.max(1,Math.ceil(length/2.5));for(let j=0;j<=count;j++)for(const s of [-width*.47,width*.47]){const t=length*j/count;strut(g,at(t,s,-1.6),at(t,s,y+.65),.095,'dark');if(rails&&j<count)strut(g,at(t,s,y+.55),at(length*(j+1)/count,s,y+.55),.042,'trim');}
}
function platform(parent,lot){const g=new THREE.Group(),w=lot.w+1.5,d=lot.d+2.0,cx=0,cz=.35,y=1.55;
 for(let j=0;j<Math.ceil(d/.27);j++){const plank=box(g,w+.08*Math.sin(j*5),.13,.258,j%5?'wood':'trim',[.025*Math.sin(j*7),y+.006*Math.sin(j*9),cz-d/2+j*.27]);plank.rotation.y=.018*Math.sin(j*7);}
 for(const x of [-w/2+.15,w/2-.15]){strut(g,[x,1.30,cz-d/2],[x,1.30,cz+d/2],.13,'dark');for(const z of [-d/2+.15,0,d/2-.15])strut(g,[x,-2,cz+z],[x,1.72,cz+z],.14,'dark');}
 for(const side of [-1,1]){const x=side*(w/2-.15);strut(g,[x,-.5,cz-d/2+.15],[x,1.25,cz+.2],.065,'trim');}
 g.rotation.y=lot.yaw;g.position.set(lot.x,0,lot.z);g.updateMatrix();for(const m of [...g.children]){m.updateMatrix();m.applyMatrix4(g.matrix);parent.add(m);}
}
export const dockRoutes=[
 [[-6.75,-7.97],[-3.6,-12.6],[-1.7,-17.1]],
 [[17.74,.90],[20.0,.05],[21.25,-1.7]],
];
export function createVillage(){const group=new THREE.Group();group.name='harbour-village';for(const lot of villageLots)group.add(createVillageHouse(lot));
 const docks=new THREE.Group();docks.name='village-walkways';for(const lot of villageLots.filter(l=>l.stilt))platform(docks,lot);
 for(const route of dockRoutes)for(let i=0;i<route.length-1;i++)walkway(docks,route[i],route[i+1],1.4); // West house to shore, outside the boat channel.
 for(let j=0;j<7;j++)box(docks,1.3,.16,.36,'trim',[-1.7,1.55+j*.22,-17.1-j*.32]);

 group.add(batch(docks));
 const details=new THREE.Group();
 for(const [a,b] of [[[11,-29],[15,-27]],[[-14,-26],[-12.5,-29]],[[19,-11],[22,-10]]]){for(const p of [a,b])strut(details,[p[0],terrainHeight(...p),p[1]],[p[0],terrainHeight(...p)+.65,p[1]],.055);for(const y of [3.25,3.55])strut(details,[a[0],terrainHeight(...a)+y-3,a[1]],[b[0],terrainHeight(...b)+y-3,b[1]],.028,'trim');}
 for(const [x,z,size] of [[14,-19,.65],[15,-19,.48],[21,-12,.55]]){box(details,size,size,size,'wood',[x,terrainHeight(x,z)+size/2,z]);box(details,size+.04,.065,size+.04,'trim',[x,terrainHeight(x,z)+size,z]);}
 group.add(batch(details));return group;
}
