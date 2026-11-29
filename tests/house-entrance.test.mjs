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
function setup(options={}){
 const doc=new Element();doc.body=new Element();doc.querySelector=()=>({open:false});globalThis.document=doc;globalThis.window=new EventTarget();globalThis.matchMedia=()=>({matches:false});
 const canvas=new Element(),opener=new Element('blog-door');const camera=new THREE.PerspectiveCamera(45,4/3,.1,100);camera.position.set(0,0,10);camera.lookAt(0,0,0);camera.updateMatrixWorld();
 const house=new THREE.Group(),mesh=new THREE.Mesh(new THREE.BoxGeometry(2,2,2),new THREE.MeshStandardMaterial({emissive:0x050505,emissiveIntensity:.3}));house.add(mesh);let opened=0;
 const entrance=createHouseEntrance({canvas,camera,house,opener,isOpen:()=>false,onOpen:()=>opened++,...options});
 return {doc,canvas,opener,entrance,mesh,opened:()=>opened,selected:()=>opener.classes.has('is-selected')};
}
test('A selected house clears when the pointer leaves; the label gap remains traversable',t=>{
 t.mock.timers.enable({apis:['setTimeout']});const s=setup();fire(s.canvas,'pointermove');fire(s.canvas,'pointerdown');fire(s.canvas,'pointerup');assert(s.selected());
 fire(s.canvas,'pointermove',{clientX:0,clientY:0});t.mock.timers.tick(179);assert(s.selected());fire(s.opener,'pointerenter');t.mock.timers.tick(100);assert(s.selected());fire(s.opener,'pointerleave');t.mock.timers.tick(181);assert.equal(s.selected(),false);
 s.entrance.update(1);assert(s.mesh.material.emissive.r<.002);
});
test('Touch selection survives pointerleave, then expires without another tap',t=>{
 t.mock.timers.enable({apis:['setTimeout']});const s=setup();fire(s.canvas,'pointerdown',{pointerType:'touch'});fire(s.canvas,'pointerup',{pointerType:'touch'});fire(s.canvas,'pointerleave',{pointerType:'touch'});t.mock.timers.tick(250);assert(s.selected());t.mock.timers.tick(1550);assert.equal(s.selected(),false);assert.equal(s.opened(),0);
});
test('Returning from either page clears selection, focus state and material glow',()=>{
 for(const name of ['house-entrances-reset','blogvisibilitychange']){const s=setup();s.opener.keyboard=true;fire(s.opener,'focus');fire(s.canvas,'pointerdown');fire(s.canvas,'pointerup');s.entrance.update(.5);assert(s.selected());s.doc.dispatchEvent(new Event(name));assert.equal(s.selected(),false);assert.equal(s.mesh.material.emissiveIntensity,.3);assert.equal(s.canvas.style.cursor,'default');}
});
test('Two taps can still open a house, and pointer focus alone does not pin the label',()=>{
 const s=setup();fire(s.opener,'focus');assert.equal(s.selected(),false);for(let i=0;i<2;i++){fire(s.canvas,'pointerdown');fire(s.canvas,'pointerup');}assert.equal(s.opened(),1);s.doc.dispatchEvent(new Event('house-entrances-reset'));
});

test('Blog opens on the first mouse or touch click, with no sticky selected label',()=>{
 for(const pointerType of ['mouse','touch']){const s=setup({openOnFirstClick:true});fire(s.canvas,'pointermove',{pointerType});fire(s.canvas,'pointerdown',{pointerType});fire(s.canvas,'pointerup',{pointerType});assert.equal(s.opened(),1);assert.equal(s.selected(),false);}
});
test('Dragging, cancelled touches and clicks outside a house never open Blog',()=>{
 for(const action of ['drag','cancel','outside']){const s=setup({openOnFirstClick:true});fire(s.canvas,'pointerdown');if(action==='cancel')fire(s.canvas,'pointercancel');fire(s.canvas,'pointerup',{clientX:action==='drag'?415:action==='outside'?0:400});assert.equal(s.opened(),0);}
});
