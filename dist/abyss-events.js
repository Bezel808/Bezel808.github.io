// Simulation time only: hidden tabs and pause never advance encounter scheduling.
export const EVENT_TIMING=Object.freeze({fishFirst:[20,34],fishRest:[58,105],fishDuration:[23,32]});
const clamp=x=>Math.max(0,Math.min(1,x));
export const smooth=x=>{x=clamp(x);return x*x*(3-2*x)};
export class AbyssSchedule {
 constructor(random=Math.random){this.random=random;this.active=null;this.nextFish=this.range(EVENT_TIMING.fishFirst);}
 range([a,b]){return a+(b-a)*this.random()}
 create(start){const r=this.random;return {kind:'fish',start,duration:this.range(EVENT_TIMING.fishDuration),x:-5+r()*10,z:-16+r()*24,direction:r()>.5?1:-1,angle:(r()-.5)*.7,count:170+Math.floor(r()*100),seed:Math.floor(r()*1000000)};}
 update(time){
  let started=false,ended=null;
  if(this.active&&time>=this.active.start+this.active.duration){ended='fish';this.nextFish=time+this.range(EVENT_TIMING.fishRest);this.active=null;}
  if(!this.active&&time>=this.nextFish){this.active=this.create(time);started=true;}
  return {event:this.active,started,ended};
 }
}
