// Independent CPU implementation of Reynolds' local steering model:
// https://www.red3d.com/cwr/boids/ — separation, alignment, cohesion.
// Fixed time steps and spatial neighbours, with acceleration-limited swimming.
const STEP=1/30,CELL=4,clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
export class FishSchool {
 constructor(event){
  this.event=event;this.time=0;this.accumulator=0;this.lastAge=0;
  let seed=event.seed;const r=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296};
  this.members=Array.from({length:event.count},(_,i)=>{
   const pod=i%3,angle=r()*Math.PI*2,rad=Math.sqrt(r()),phase=r()*Math.PI*2;
   return {x:-30+Math.cos(angle)*rad*9+(pod-1)*2,z:Math.sin(angle)*rad*3.4+(pod-1)*3,y:-[2.7,4.8,7.5][pod]-r(),
    vx:2.1+r()*.65,vy:0,vz:(r()-.5)*.5,pod,phase,scale:.48+r()*.46,speed:2.1+r()*.65,tail:phase,bank:0};
  });
 }
 update(age){
  if(age<this.lastAge)return; // No rewind in normal play; a QA encounter creates a new school.
  this.accumulator+=age-this.lastAge;this.lastAge=age;
  while(this.accumulator>=STEP-1e-8){this.step(STEP);this.accumulator-=STEP;}
 }
 step(dt){
  const fish=this.members,grid=new Map();this.time+=dt;
  const key=(x,y,z)=>`${x},${y},${z}`;
  for(let i=0;i<fish.length;i++){const f=fish[i],k=key(Math.floor(f.x/CELL),Math.floor(f.y/CELL),Math.floor(f.z/CELL));if(!grid.has(k))grid.set(k,[]);grid.get(k).push(i);}
  const next=[];
  for(const f of fish){
   let sx=0,sy=0,sz=0,ax=0,ay=0,az=0,cx=0,cy=0,cz=0,n=0;
   const gx=Math.floor(f.x/CELL),gy=Math.floor(f.y/CELL),gz=Math.floor(f.z/CELL);
   for(let x=-1;x<=1;x++)for(let y=-1;y<=1;y++)for(let z=-1;z<=1;z++){
    const bucket=grid.get(key(gx+x,gy+y,gz+z));if(!bucket)continue;
    for(const i of bucket){const q=fish[i];if(q===f)continue;
     const dx=q.x-f.x,dy=q.y-f.y,dz=q.z-f.z,d2=dx*dx+dy*dy+dz*dz;
     if(d2>15.2||d2<.00001)continue;
     const distance=Math.sqrt(d2),forward=(dx*f.vx+dy*f.vy+dz*f.vz)/(distance*Math.hypot(f.vx,f.vy,f.vz));
     // Nearby collision avoidance remains active even in the rear blind zone.
     if(d2<1.7){let weight=(1.31-distance)/Math.max(d2,.08);sx-=dx*weight;sy-=dy*weight;sz-=dz*weight;}
     if(forward<-.45)continue;
     ax+=q.vx;ay+=q.vy;az+=q.vz;cx+=q.x;cy+=q.y;cz+=q.z;n++;
    }
   }
   // Stream bends are a weak preferred direction, not a shared transform.
   // Each pod parts around an invisible current front then rejoins downstream.
   const t=this.time,look=f.x+4.5,split=Math.exp(-(((look-1)/8)**2))*3.2*(f.pod-1);
   const lane=(f.pod-1)*2.4+Math.sin(look*.115+t*.075)*3.2+Math.sin(look*.24+f.pod)*1.1+split;
   const depth=-[2.9,4.9,7.5][f.pod]+Math.sin(look*.13+f.pod)*.55;
   const burst=.88+.25*Math.max(0,Math.sin(t*1.65+f.phase));
   let fx=(f.speed*burst-f.vx)*.72+sx*1.7;
   let fy=(depth-f.y)*.30-f.vy*.50+sy*1.7;
   let fz=(lane-f.z)*.26-f.vz*.35+sz*1.7;
   if(n){fx+=(ax/n-f.vx)*.65+(cx/n-f.x)*.075;fy+=(ay/n-f.vy)*.65+(cy/n-f.y)*.075;fz+=(az/n-f.vz)*.65+(cz/n-f.z)*.075;}
   fz+=Math.sin(t*.8+f.phase+f.x*.21)*.26;fy+=Math.sin(t*.65+f.phase)*.07;
   if(f.y>-2.2)fy-=(f.y+2.2)*2; // Anticipatory surface avoidance.
   let acceleration=Math.hypot(fx,fy,fz),limit=1.65;
   if(acceleration>limit){fx*=limit/acceleration;fy*=limit/acceleration;fz*=limit/acceleration;}
   let vx=f.vx+fx*dt,vy=f.vy+fy*dt,vz=f.vz+fz*dt,speed=Math.hypot(vx,vy,vz);
   if(speed>3.75){vx*=3.75/speed;vy*=3.75/speed;vz*=3.75/speed;}
   const turn=(f.vx*vz-f.vz*vx)/Math.max(.1,f.vx*f.vx+f.vz*f.vz)/dt;
   next.push({vx,vy,vz,x:f.x+vx*dt,y:clamp(f.y+vy*dt,-10.5,-1.7),z:f.z+vz*dt,bank:f.bank+(clamp(-turn*.8,-.4,.4)-f.bank)*.12,tail:f.tail+dt*(4.8+speed*1.5)*burst});
  }
  next.forEach((state,i)=>Object.assign(fish[i],state));
 }
}
