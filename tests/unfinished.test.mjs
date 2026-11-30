import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import vm from 'node:vm';
import {JSDOM} from 'jsdom';
const html=await fs.readFile(new URL('../dist/index.html',import.meta.url),'utf8');
const script=(await fs.readFile(new URL('../dist/unfinished.js',import.meta.url),'utf8')).replace(/^import .*;$/gm,'').replace(/^export /gm,'');
const until=async predicate=>{for(let i=0;i<100;i++){if(predicate())return;await new Promise(r=>setTimeout(r,5));}throw Error('UI did not settle');};
function setup(t,{data=[],failFirst=false,reduced=false}={}){
 const dom=new JSDOM(html,{url:'http://localhost/',runScripts:'outside-only',pretendToBeVisual:true});t.after(()=>dom.window.close());const w=dom.window;let calls=0;
 w.fetch=async()=>{calls++;if(failFirst&&calls===1)throw Error('Network');return {ok:true,json:async()=>data};};
 w.matchMedia=()=>({matches:reduced,addEventListener(){}});
 w.HTMLDialogElement.prototype.showModal=function(){this.open=true;};w.HTMLDialogElement.prototype.close=function(){this.open=false;};
 vm.runInContext(script,dom.getInternalVMContext());
 return {w,d:w.document,calls:()=>calls,click:s=>w.document.querySelector(s).click()};
}
test('Unfinished opens once, lazy loads, inspects a paper and returns through Escape/back without losing the page',async t=>{
 const f=setup(t);assert.equal(f.calls(),0);f.click('#unfinished-door');await until(()=>f.d.querySelectorAll('.uf-object').length===6);
 assert.equal(f.calls(),1);assert.equal(f.d.getElementById('ocean-view').inert,true);assert.equal(f.d.getElementById('unfinished-panel').inert,false);
 f.click('.uf-object');await until(()=>f.d.getElementById('unfinished-inspector').open);
 assert.equal(f.d.querySelectorAll('.uf-paper-edge').length,3);
 const cancel=new f.w.Event('cancel',{cancelable:true});f.d.getElementById('unfinished-inspector').dispatchEvent(cancel);
 await until(()=>!f.d.getElementById('unfinished-inspector').open);assert.equal(f.w.location.hash,'#unfinished');assert.equal(f.d.body.classList.contains('unfinished-open'),true);
 f.click('[data-uf-close]');await until(()=>!f.d.body.classList.contains('unfinished-open'));
 assert.equal(f.d.getElementById('unfinished-panel').inert,true);assert.equal(f.d.getElementById('ocean-view').inert,false);
 f.click('#unfinished-door');await until(()=>f.d.body.classList.contains('unfinished-open'));assert.equal(f.calls(),1);
});
test('A failed load can retry; real fragments replace the visual samples and render their published writing',async t=>{
 const f=setup(t,{failFirst:true,data:[{slug:'one-fragment',title:'一个没答案的问题',date:'2026-12-01',html:'<p>仍在想。</p>'}]});
 f.click('#unfinished-door');await until(()=>f.d.querySelector('.uf-message button'));f.click('.uf-message button');await until(()=>f.d.querySelectorAll('.uf-object').length===1);
 f.click('.uf-object');await until(()=>f.d.getElementById('unfinished-inspector').open);
 assert.equal(f.d.querySelector('.uf-reading').hidden,false);assert.match(f.d.querySelector('.uf-reading').textContent,/仍在想/);assert.equal(f.calls(),2);
});
test('Reduced motion keeps inspected papers still when the pointer moves',async t=>{
 const f=setup(t,{reduced:true});f.click('#unfinished-door');await until(()=>f.d.querySelector('.uf-object'));f.click('.uf-object');await until(()=>f.d.getElementById('unfinished-inspector').open);
 const event=new f.w.MouseEvent('pointermove',{clientX:100,clientY:100});Object.defineProperty(event,'pointerType',{value:'mouse'});f.d.querySelector('.uf-inspect-visual').dispatchEvent(event);
 await new Promise(r=>setTimeout(r,30));assert.equal(f.d.querySelector('.uf-tilt').style.getPropertyValue('--ry'),'');
});
