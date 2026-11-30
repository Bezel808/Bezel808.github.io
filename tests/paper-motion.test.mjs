import {test} from 'node:test';
import assert from 'node:assert/strict';
import {springDisplacement,animatePapers} from '../dist/paper-motion.js';
test('Paper impulse starts continuously, overshoots once, loses energy and settles',()=>{
 const options={velocity:-180,frequency:22,damping:10};
 assert.equal(springDisplacement(0,options),0);
 assert.ok(springDisplacement(.06,options)<-3);
 assert.ok(springDisplacement(.22,options)>0);
 assert.ok(Math.abs(springDisplacement(1.5,options))<.001);
 for(let n=0;n<30;n++)assert.equal(springDisplacement(n/30,options),springDisplacement(n*4/120,options));
});
test('Reduced motion skips animation; closing cancels all active paper animations',()=>{
 let calls=0,cancels=0;const el={style:{getPropertyValue:()=>'-3deg'},animate:()=>{calls++;return {cancel:()=>cancels++};}};
 animatePapers([el,el],{reduced:true})();assert.equal(calls,0);
 const cancel=animatePapers([el,el]);assert.equal(calls,2);cancel();assert.equal(cancels,2);
});
