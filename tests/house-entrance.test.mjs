import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../dist/vendor/three.module.js';
import {createHouseEntrance} from '../dist/house-entrance.js';
class Element extends EventTarget {
 constructor(id=''){super();this.id=id;this.style={};this.dataset={};this.classes=new Set();this.classList={toggle:(name,on)=>on?this.classes.add(name):this.classes.delete(name),contains:name=>this.classes.has(name)};this.offsetWidth=60;this.offsetHeight=44;this.keyboard=false;}
 getBoundingClientRect(){return {left:0,top:0,width:800,height:600};}
 matches(){return this.keyboard;}
 blur(){this.dispatchEvent(new Event('blur'));}
}
const fire=(target,type,extra={})=>{const e=new Event(type);Object.assign(e,{clientX:400,clientY:300,button:0,pointerType:'mouse',...extra});target.dispatchEvent(e);};
function setup(id='blog-door',preview=false){
 const doc=new Element();doc.body=new Element();doc.querySelector=()=>({open:false});globalThis.document=doc;globalThis.window=new EventTarget();globalThis.matchMedia=()=>({matches:false});
 const canvas=new Element(),opener=new Element(id);const camera=new THREE.PerspectiveCamera(45,4/3,.1,100);camera.position.set(0,0,10);camera.lookAt(0,0,0);camera.updateMatrixWorld();
 const house=new THREE.Group(),mesh=new THREE.Mesh(new THREE.BoxGeometry(2,2,2),new THREE.MeshStandardMaterial({emissive:0x050505,emissiveIntensity:.3}));house.add(mesh);let opened=0;
 const entrance=createHouseEntrance({canvas,camera,house,opener,isOpen:()=>false,onOpen:preview?undefined:()=>opened++});
 return {doc,canvas,opener,entrance,mesh,opened:()=>opened,selected:()=>opener.classes.has('is-selected')};
}

const click=(canvas,pointerType='mouse')=>{fire(canvas,'pointerdown',{pointerType});fire(canvas,'pointerup',{pointerType});fire(canvas,'click',{pointerType});};
test('Blog, Travelog and Unfinished open on their first complete mouse or touch click',()=>{
 for(const id of ['blog-door','travel-door','unfinished-door'])for(const pointerType of ['mouse','touch']){
  const s=setup(id);fire(s.canvas,'pointermove',{pointerType});
  fire(s.canvas,'pointerdown',{pointerType});fire(s.canvas,'pointerup',{pointerType});
  assert.equal(s.opened(),0,'Do not change the page before the native click');
  fire(s.canvas,'click',{pointerType});assert.equal(s.opened(),1);assert.equal(s.selected(),false);
 }
});
test('A reopened house still takes one click, without a hidden selection stage',()=>{
 for(const id of ['blog-door','travel-door','unfinished-door']){const s=setup(id);click(s.canvas);assert.equal(s.opened(),1);s.doc.dispatchEvent(new Event('house-entrances-reset'));click(s.canvas);assert.equal(s.opened(),2);assert.equal(s.selected(),false);}
});
test('Pointer highlight fades after leaving, but permits crossing the gap to the label',t=>{
 t.mock.timers.enable({apis:['setTimeout']});const s=setup();fire(s.canvas,'pointermove');assert(s.selected());fire(s.canvas,'pointerleave');t.mock.timers.tick(179);assert(s.selected());fire(s.opener,'pointerenter');t.mock.timers.tick(100);assert(s.selected());fire(s.opener,'pointerleave');t.mock.timers.tick(181);assert.equal(s.selected(),false);s.entrance.update(1);assert(s.mesh.material.emissive.r<.002);
});
test('Returning from either page clears focus state and material glow',()=>{
 for(const name of ['house-entrances-reset','blogvisibilitychange']){const s=setup();s.opener.keyboard=true;fire(s.opener,'focus');s.entrance.update(.5);assert(s.selected());s.doc.dispatchEvent(new Event(name));assert.equal(s.selected(),false);assert.equal(s.mesh.material.emissiveIntensity,.3);assert.equal(s.canvas.style.cursor,'default');}
});
test('Dragging, cancelled touches, right clicks and clicks outside do not open a house',()=>{
 for(const action of ['drag','cancel','outside','right']){const s=setup();fire(s.canvas,'pointerdown',{button:action==='right'?2:0});if(action==='cancel')fire(s.canvas,'pointercancel');const clientX=action==='drag'?415:action==='outside'?0:400;fire(s.canvas,'pointerup',{clientX});fire(s.canvas,'click',{clientX});assert.equal(s.opened(),0);}
});
test('A page already open blocks a click, and pointer focus alone never pins the label',()=>{
 for(const state of ['blog-open','unfinished-open']){const s=setup();fire(s.opener,'focus');assert.equal(s.selected(),false);s.doc.body.classes.add(state);click(s.canvas);assert.equal(s.opened(),0);}
});

test('Unfinished previews the same house highlight without opening an unapproved room or changing other entrances',()=>{
 const s=setup('unfinished-door',true);fire(s.canvas,'pointermove');assert.equal(s.selected(),true);
 assert.equal(s.canvas.dataset.unfinishedHit,'false');assert.equal(s.canvas.style.cursor,'default');
 click(s.canvas);assert.equal(s.opened(),0);
 s.canvas.dataset.travelHit='true';s.doc.dispatchEvent(new Event('house-entrances-reset'));
 assert.equal(s.selected(),false);assert.equal(s.canvas.dataset.travelHit,'true');assert.equal(s.canvas.style.cursor,'pointer');
});
