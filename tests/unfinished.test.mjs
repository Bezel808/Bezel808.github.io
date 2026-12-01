import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import vm from 'node:vm';
import {JSDOM} from 'jsdom';
const html=await fs.readFile(new URL('../dist/index.html',import.meta.url),'utf8');
const motion=(await fs.readFile(new URL('../dist/paper-motion.js',import.meta.url),'utf8')).replace(/^export /gm,'');
const script=(await fs.readFile(new URL('../dist/unfinished.js',import.meta.url),'utf8')).replace(/^import .*;$/gm,'').replace(/^export /gm,'');
const until=async predicate=>{for(let i=0;i<100;i++){if(predicate())return;await new Promise(r=>setTimeout(r,5));}throw Error('UI did not settle');};
function setup(t,{data=[],failFirst=false,reduced=false}={}){
 const dom=new JSDOM(html,{url:'http://localhost/',runScripts:'outside-only',pretendToBeVisual:true});t.after(()=>dom.window.close());const w=dom.window;let calls=0;
 w.fetch=async()=>{calls++;if(failFirst&&calls===1)throw Error('Network');return {ok:true,json:async()=>data};};
 w.matchMedia=()=>({matches:reduced,addEventListener(){}});
 w.HTMLDialogElement.prototype.showModal=function(){this.open=true;};w.HTMLDialogElement.prototype.close=function(){this.open=false;};
 vm.runInContext(motion+script,dom.getInternalVMContext());
 return {w,d:w.document,calls:()=>calls,click:s=>w.document.querySelector(s).click()};
}
test('Unfinished opens once, lazy loads, inspects a paper and returns through Escape/back without losing the page',async t=>{
 const f=setup(t);assert.equal(f.calls(),0);f.click('#unfinished-door');await until(()=>f.d.querySelectorAll('.uf-object').length===5);
 assert.equal(f.calls(),1);assert.equal(f.d.getElementById('ocean-view').inert,true);assert.equal(f.d.getElementById('unfinished-panel').inert,false);
 f.click('.uf-object');await until(()=>f.d.getElementById('unfinished-inspector').open);
 assert.equal(f.d.querySelectorAll('.uf-paper-edge').length,3);assert.equal(f.d.querySelector('.uf-reading h2').textContent,'About Me');assert.match(f.d.querySelector('.uf-inspect-visual img').src,/envelope.webp\?v=20261201-blank/);
 const cancel=new f.w.Event('cancel',{cancelable:true});f.d.getElementById('unfinished-inspector').dispatchEvent(cancel);
 await until(()=>!f.d.getElementById('unfinished-inspector').open);assert.equal(f.w.location.hash,'#storeroom');assert.equal(f.d.body.classList.contains('unfinished-open'),true);
 f.click('[data-uf-close]');await until(()=>!f.d.body.classList.contains('unfinished-open'));
 assert.equal(f.d.getElementById('unfinished-panel').inert,true);assert.equal(f.d.getElementById('ocean-view').inert,false);
 f.click('#unfinished-door');await until(()=>f.d.body.classList.contains('unfinished-open'));assert.equal(f.calls(),1);
});
test('A failed load can retry; real writing stays inside its assigned paper and render their published writing',async t=>{
 const f=setup(t,{failFirst:true,data:[{slug:'one-fragment',fragment:'question',title:'一个没答案的问题',date:'2026-12-01',html:'<p>仍在想。</p>'}]});
 f.click('#unfinished-door');await until(()=>f.d.querySelector('.uf-message button'));f.click('.uf-message button');await until(()=>f.d.querySelectorAll('.uf-object').length===5);
 f.click('[data-fragment=object-question]');await until(()=>f.d.getElementById('unfinished-inspector').open);
 assert.equal(f.d.querySelector('.uf-reading').hidden,false);assert.match(f.d.querySelector('.uf-reading').textContent,/仍在想/);assert.equal(f.calls(),2);
});
test('Reduced motion keeps inspected papers still when the pointer moves',async t=>{
 const f=setup(t,{reduced:true});f.click('#unfinished-door');await until(()=>f.d.querySelector('.uf-object'));f.click('.uf-object');await until(()=>f.d.getElementById('unfinished-inspector').open);
 const event=new f.w.MouseEvent('pointermove',{clientX:100,clientY:100});Object.defineProperty(event,'pointerType',{value:'mouse'});f.d.querySelector('.uf-inspect-visual').dispatchEvent(event);
 await new Promise(r=>setTimeout(r,30));assert.equal(f.d.querySelector('.uf-tilt').style.getPropertyValue('--ry'),'');
});

test('All five objects have distinct content pages; empty papers do not borrow another letter’s writing',async t=>{
 const data=['envelope','sketch','photograph','question','letter'].map((fragment,i)=>({slug:'entry-'+i,fragment,title:'Writing '+i,date:'2026-12-01',html:'<p>Body '+i+'</p>'}));
 const f=setup(t,{data});f.click('#unfinished-door');await until(()=>f.d.querySelectorAll('.uf-object').length===5);
 assert.equal(f.d.querySelector('[data-fragment=object-fragment]'),null);
 f.click('.uf-object');await until(()=>f.d.getElementById('unfinished-inspector').open);
 for(let i=0;i<5;i++){
  await until(()=>f.d.querySelector('.uf-reading').textContent.includes('Body '+i));
  assert.equal(f.w.location.hash,'#storeroom/object-'+data[i].fragment);
  assert.equal(f.d.querySelectorAll('.uf-entry').length,1);
  f.click('[data-step="1"]');
 }
 await until(()=>f.w.location.hash==='#storeroom/object-envelope');
});
test('A paper without published writing still opens its own readable subpage',async t=>{
 const f=setup(t);f.click('#unfinished-door');await until(()=>f.d.querySelector('.uf-object'));f.click('.uf-object');await until(()=>f.d.querySelector('.uf-empty'));
 assert.equal(f.d.querySelector('.uf-reading').hidden,false);assert.equal(f.d.querySelector('.uf-empty').textContent,'No milestones yet.');
});

test('Old room and paper URLs continue to open after the Storeroom rename',async t=>{
 const f=setup(t);f.w.history.replaceState(null,'','#unfinished/object-question');f.w.dispatchEvent(new f.w.PopStateEvent('popstate'));
 await until(()=>f.d.getElementById('unfinished-inspector').open);
 assert.equal(f.w.location.hash,'#storeroom/object-question');assert.equal(f.d.title,'Storeroom · LinusLab');
});

test('Milestone stationery uses event dates, groups monthly notes, and supports title-only entries',async t=>{
 const f=setup(t,{data:[
  {slug:'later',fragment:'sketch',title:'Later title',date:'2026-10',html:'<p>Later note</p>'},
  {slug:'earlier',fragment:'sketch',title:'Hidden article title',date:'2026-09-10',updated:'2026-12-01',html:'<p>Earlier note</p>'},
  {slug:'same-day',fragment:'sketch',title:'Title-only milestone',date:'2026-09-28',html:''}
 ]});
 f.click('#unfinished-door');await until(()=>f.d.querySelectorAll('.uf-object').length===5);f.click('[data-fragment=object-sketch]');await until(()=>f.d.getElementById('unfinished-inspector').open);
 assert.deepEqual([...f.d.querySelectorAll('.uf-milestone-date time')].map(e=>[e.textContent,e.dateTime]),[['2026.09','2026-09'],['2026.10','2026-10']]);
 assert.equal(f.d.querySelector('.uf-reading-kicker').textContent,'STOREROOM / 02');assert.equal(f.d.querySelector('.uf-reading-header h2').textContent,'Abandoned');assert.equal(f.d.querySelector('.uf-milestones').tabIndex,0);
 const sections=f.d.querySelectorAll('.uf-entry');assert.equal(sections.length,2);assert.match(sections[0].textContent,/Earlier note/);assert.match(sections[0].textContent,/Title-only milestone/);assert.match(sections[1].textContent,/Later note/);
 assert.doesNotMatch(f.d.querySelector('.uf-reading').textContent,/Hidden article title|2026.12.01/);
});
