// Damped spring response to an impulse: x'' + 2*d*x' + w*w*x = 0.
// Model initial velocity, not a hand-authored sequence of alternating bounces.
// References: https://motion.dev/docs/spring and
// https://www.joshwcomeau.com/animation/a-friendly-introduction-to-spring-physics/
export function springDisplacement(seconds,{position=0,velocity=0,frequency=20,damping=9}={}){
 const t=Math.max(0,seconds),wd=Math.sqrt(frequency*frequency-damping*damping);
 return Math.exp(-damping*t)*(position*Math.cos(wd*t)+(velocity+damping*position)/wd*Math.sin(wd*t));
}
export function animatePapers(elements,{reduced=false,delay=0,inspection=false}={}){
 const animations=[];
 if(reduced)return ()=>{};
 elements.forEach((el,i)=>{
  if(!el.animate)return;
  const mass=[1.15,.85,1.3,.65,.8][i%5],direction=[-1,1,-.7,.8,-1][i%5];
  const turn=inspection?0:parseFloat(el.style.getPropertyValue('--turn'))||0;
  const frames=[];
  // Sample the analytic solution at 120 Hz, then let the compositor play it.
  // Heavy stock settles slower; thin sheets have a short angular follow-through.
  for(let n=0;n<=180;n++){
   const t=n/120,settled=n===180;
   const y=settled?0:springDisplacement(t,{velocity:inspection?-95:-180,frequency:22/Math.sqrt(mass),damping:10/mass});
   const rz=settled?0:springDisplacement(t,{velocity:direction*(inspection?16:32),frequency:25/Math.sqrt(mass),damping:9/mass});
   const rx=settled?0:springDisplacement(t,{velocity:inspection?30:65,frequency:29/Math.sqrt(mass),damping:10/mass});
   frames.push({offset:n/180,transform:`translate3d(0,${y}px,0) rotateZ(${turn+rz}deg) rotateX(${rx}deg)`});
  }
  animations.push(el.animate(frames,{duration:1500,delay:delay+i*13,easing:'linear',fill:'none'}));
 });
 return ()=>animations.forEach(animation=>animation.cancel());
}
