import * as THREE from './vendor/three.module.js';

// Corrugation, mismatched patches and joinery are actual geometry, in metre units.
export function createKeeperShack(){
 const group=new THREE.Group();let seed=47;const random=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296};
 const material=(c)=>new THREE.MeshStandardMaterial({color:c,roughness:.96,side:THREE.DoubleSide});
 const wood=material('#4a4a48'),endgrain=material('#696966'),dark=material('#242426');
 const metals=['#737370','#535352','#93938b','#424244','#666661'].map(material);
 const add=(geo,mat,pos)=>{const o=new THREE.Mesh(geo,mat);o.position.set(...pos);group.add(o);return o};
 const box=(w,h,d,mat,p)=>add(new THREE.BoxGeometry(w,h,d),mat,p);
 const strut=(a,b,r=.045,mat=wood)=>{let p=new THREE.Vector3(...a),q=new THREE.Vector3(...b);let o=add(new THREE.CylinderGeometry(r,r,p.distanceTo(q),6),mat,p.clone().add(q).multiplyScalar(.5).toArray());o.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),q.sub(p).normalize());return o};
 function sheet(w,h,pos,rotation,index){
  const g=new THREE.PlaneGeometry(w,h,Math.ceil(w/.035),5),p=g.attributes.position;
  for(let i=0;i<p.count;i++){const x=p.getX(i),y=p.getY(i);p.setZ(i,Math.sin(x*56)*.023+Math.sin(y*2.5+x*3)*.014);}
  g.computeVertexNormals();const o=add(g,metals[index%metals.length],pos);o.rotation.set(...rotation);return o;
 }
 // A single storey: 3.8 m wide, 3.2 m deep, 3.1 m wall height. Tower is 22 m.
 box(3.7,2.95,3.1,dark,[0,1.56,0]);
 for(const x of [-1.87,1.87])for(const z of [-1.57,1.57])box(.13,3.25,.13,wood,[x,1.65,z]);
 // Each side is assembled from differently sized salvaged sheets and timber.
 for(let side=0;side<4;side++){
  const front=side<2,length=front?3.7:3.1,angle=front?(side?Math.PI:0):(side===2?Math.PI/2:-Math.PI/2);
  const wall=new THREE.Group();wall.rotation.y=angle;group.add(wall);
  for(let col=0;col<5;col++)for(let row=0;row<2;row++){
   if(side===0&&col>=2&&col<=3&&row===0)continue;
   const w=length/5+.04,h=row?1.3+random()*.3:1.7;
   const o=sheet(w,h,[(col-2)*length/5,row?2.47:.92,front?1.58:1.88],[0,0,(random()-.5)*.025],col+row*3+side);
   group.remove(o);wall.add(o);
   for(let k=0;k<3;k++){const batten=new THREE.Mesh(new THREE.BoxGeometry(w*.7,.025,.025),endgrain);batten.position.set((col-2)*length/5,.5+row*1.5+k*.4,front?1.61:1.91);wall.add(batten);}
  }
 }
 // Recessed crooked door, shuttered opening and visible patch seams.
 box(1.12,2.15,.09,dark,[.68,1.2,1.64]);
 for(let i=0;i<5;i++){let p=box(.19,2.06,.055,i%2?wood:endgrain,[.26+i*.22,1.2,1.7]);p.rotation.z=(i-2)*.009;}
 box(1.2,.08,.12,wood,[.7,2.31,1.73]);box(.06,.12,.06,dark,[1.08,1.16,1.76]);
 box(.95,.76,.08,dark,[-1.05,2.15,1.66]);
 for(let i=0;i<4;i++)box(.98,.105,.11,endgrain,[-1.05,1.88+i*.19,1.73]);
 box(3.9,.12,.14,wood,[0,.32,1.7]);box(3.9,.11,.14,wood,[0,2.94,1.69]);
 strut([-1.7,.44,1.73],[-.35,1.2,1.73],.055,endgrain);
 // Shallow asymmetric shed roof; irregular eaves and overlapping corrugated panels.
 for(let i=0;i<6;i++){
  const x=-2.1+i*.82,overhang=i%2?.22:0;
  sheet(.91,4.1+overhang,[x,3.29, .12+overhang/2],[-Math.PI/2+.085,0,(i%3-1)*.018],i+1);
 }
 for(let i=0;i<3;i++)box(.12,.13,4.15,wood,[-1.6+i*1.6,3.13,.2]);
 // Small lean-to canopy and braced poles. No second-storey mass.
 for(let i=0;i<4;i++)sheet(.85,1.28,[-1.4+i*.82,2.77,2.22],[-Math.PI/2+.18,0,.015*(i-1)],i+2);
 for(const x of [-1.89,1.7]){strut([x,.05,2.91],[x+.06,2.68,2.91],.055);strut([x,1.9,2.91],[x*.65,2.7,2.84],.033);}
 strut([-1.95,2.69,2.91],[1.85,2.69,2.91],.065);
 strut([1.14,3.4,-.9],[1.3,4.24,-.9],.085,dark);strut([1.3,4.24,-.9],[1.53,4.3,-.9],.10,dark);
 box(.5,.14,.48,metals[1],[1.14,3.37,-.9]);
 // A leaning tyre, supply crate, a few offcuts and a sagging service wire.
 const tyre=add(new THREE.TorusGeometry(.37,.10,8,20),dark,[-1.1,.5,1.96]);tyre.rotation.set(.19,-.16,0);
 box(.75,.72,.65,wood,[1.33,.44,2.05]);box(.8,.07,.7,endgrain,[1.33,.84,2.05]);
 for(let i=0;i<4;i++){let plank=box(.13,1.5+i*.12,.07,i%2?wood:endgrain,[1.98+i*.13,.80+i*.06,1.2]);plank.rotation.z=-.13-i*.025;}
 strut([-2.75,0,-.3],[-2.75,3.7,-.3],.045);strut([-3.08,3.42,-.3],[-2.42,3.42,-.3],.035);
 const points=[];for(let i=0;i<=20;i++){let u=i/20;points.push(new THREE.Vector3(-2.75+u*2.3,3.45-Math.sin(u*Math.PI)*.33,-.3-u*.8));}
 group.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(points),new THREE.LineBasicMaterial({color:'#393939'})));
 return group;
}

export function createSoftBeacon(timeUniform){
 const geometry=new THREE.ConeGeometry(11,65,48,1,false);geometry.translate(0,-32.5,0);geometry.rotateX(Math.PI/2);
 const uniforms={uTime:timeUniform,uCamera:{value:new THREE.Vector3()}};
 // Integrate fog through the cone volume. Radial density reaches zero BEFORE its
 // bounding surface, so neither the silhouette nor the far end has a hard edge.
 const material=new THREE.ShaderMaterial({transparent:true,depthWrite:false,side:THREE.BackSide,blending:THREE.AdditiveBlending,uniforms,
 vertexShader:`varying vec3 vLocal;void main(){vLocal=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
 fragmentShader:`uniform vec3 uCamera;uniform float uTime;varying vec3 vLocal;
 void main(){
  vec3 direction=normalize(vLocal-uCamera),inv=1./(direction+vec3(.000001));
  vec3 t0=(vec3(-11.,-11.,-65.)-uCamera)*inv,t1=(vec3(11.,11.,0.)-uCamera)*inv;
  vec3 lo=min(t0,t1),hi=max(t0,t1);float start=max(0.,max(lo.x,max(lo.y,lo.z))),end=min(hi.x,min(hi.y,hi.z));
  float stepSize=max(0.,end-start)/40.,density=0.;
  for(int i=0;i<40;i++){
   vec3 p=uCamera+direction*(start+(float(i)+.5)*stepSize);float distanceAlong=-p.z;
   float r=length(p.xy)/max(.1,distanceAlong*.15),edge=1.-smoothstep(.3,1.,r);
   float longitudinal=smoothstep(0.,2.,distanceAlong)*(1.-smoothstep(25.,65.,distanceAlong));
   float mist=.86+.14*sin(p.x*.38+p.z*.2+sin(p.y*.5-uTime*.09));
   density+=edge*edge*longitudinal*mist*stepSize;
  }
  gl_FragColor=vec4(vec3(.72),1.-exp(-density*.025));
 }`});
 const mesh=new THREE.Mesh(geometry,material);
 mesh.onBeforeRender=(_r,_s,camera)=>{uniforms.uCamera.value.copy(camera.position);mesh.worldToLocal(uniforms.uCamera.value)};
 return mesh;
}
