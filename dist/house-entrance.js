import * as THREE from './vendor/three.module.js';

// Blog and Travelog deliberately share this exact interaction and label placement.
export function createHouseEntrance({canvas,camera,house,opener,isOpen,onOpen,labelGap=6}) {
  house.updateWorldMatrix(true,true);
  const ray = new THREE.Raycaster(), pointer = new THREE.Vector2();
  const materials = [], meshes = [];
  house.traverse(object => {
    if (!object.isMesh) return;
    meshes.push(object);
    const clone = original => {
      const material=original.clone(); material.onBeforeCompile=original.onBeforeCompile; material.customProgramCacheKey=original.customProgramCacheKey;
      if(material.emissive) materials.push({material,base:material.emissive.clone(),intensity:material.emissiveIntensity});
      return material;
    };
    object.material=Array.isArray(object.material)?object.material.map(clone):clone(object.material);
  });
  // Bound physical meshes only; lamp sprites would push the name too far out.
  const box = new THREE.Box3(), corners=[];
  for(const mesh of meshes){mesh.geometry.computeBoundingBox();box.union(mesh.geometry.boundingBox.clone().applyMatrix4(mesh.matrixWorld));}
  for(const x of [box.min.x,box.max.x])for(const y of [box.min.y,box.max.y])for(const z of [box.min.z,box.max.z])corners.push(new THREE.Vector3(x,y,z));
  let hovered=false, focused=false, amount=0, down=null, hideTimer=null;
  const syncSelection=()=>opener.classList.toggle('is-selected',hovered||focused);
  // Keep the short gap from the house to its label traversable by the pointer.
  function setHover(value){
    if(value){clearTimeout(hideTimer);hideTimer=null;hovered=true;syncSelection();}
    else if(!hideTimer){hideTimer=setTimeout(()=>{hideTimer=null;hovered=false;syncSelection();},180);}
  }
  function reset(){
    clearTimeout(hideTimer);hideTimer=null;
    hovered=focused=false;down=null;amount=0;
    canvas.dataset[opener.id==='blog-door'?'blogHit':'travelHit']='false';
    canvas.style.cursor=canvas.dataset.blogHit==='true'||canvas.dataset.travelHit==='true'?'pointer':'default';
    for(const {material,base,intensity} of materials){material.emissive.copy(base);material.emissiveIntensity=intensity;}
    syncSelection();
  }
  function hit(event) {
    const r=canvas.getBoundingClientRect(); pointer.set((event.clientX-r.left)/r.width*2-1,-(event.clientY-r.top)/r.height*2+1);
    ray.setFromCamera(pointer,camera);return ray.intersectObjects(meshes,false).length>0;
  }
  const blocked=()=>document.body.classList.contains('blog-open')||document.querySelector('#travel-journal').open;
  canvas.addEventListener('pointermove', event => {
    const over=!blocked()&&hit(event);setHover(over);
    canvas.dataset[opener.id==='blog-door'?'blogHit':'travelHit']=String(over);
    canvas.style.cursor=canvas.dataset.blogHit==='true'||canvas.dataset.travelHit==='true'?'pointer':'default';
  });
  canvas.addEventListener('pointerleave', () => {
    setHover(false);canvas.dataset[opener.id==='blog-door'?'blogHit':'travelHit']='false';
    canvas.style.cursor=canvas.dataset.blogHit==='true'||canvas.dataset.travelHit==='true'?'pointer':'default';
  });
  canvas.addEventListener('pointerdown', event => {
    down=!blocked()&&event.button===0&&hit(event)?{x:event.clientX,y:event.clientY}:null;
  });
  canvas.addEventListener('pointercancel', reset);
  // Open on the completed click, not pointerup: replacing the view during
  // pointerup can redirect the following native click into the new page.
  canvas.addEventListener('click', event => {
    const activate=down&&!blocked()&&Math.hypot(event.clientX-down.x,event.clientY-down.y)<10&&hit(event);
    down=null;
    if(activate){reset();onOpen();}
    else if(!hit(event))reset();
  });
  opener.addEventListener('pointerenter',()=>setHover(true));opener.addEventListener('pointerleave',()=>setHover(false));
  opener.addEventListener('focus',()=>{focused=opener.matches(':focus-visible');syncSelection();});opener.addEventListener('blur',()=>{focused=false;syncSelection();});
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!isOpen()){reset();opener.blur();}});
  document.addEventListener('pointerdown',e=>{if(!isOpen()&&e.target!==opener&&e.target!==canvas)reset();});
  document.addEventListener('house-entrances-reset',reset);
  document.addEventListener('blogvisibilitychange',reset);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)reset();});
  window.addEventListener('blur',reset);
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  return {update(dt) {
    const active=hovered||focused;
    syncSelection();
    amount=reduced.matches?Number(active):THREE.MathUtils.damp(amount,Number(active),12,dt);
    for(const {material,base,intensity} of materials) {material.emissive.copy(base).addScalar(amount*.035);material.emissiveIntensity=intensity||1;}
    const r=canvas.getBoundingClientRect();
    const projected=corners.map(p=>p.clone().project(camera));
    const right=(Math.max(...projected.map(p=>p.x))+1)*r.width/2;
    const top=(1-Math.max(...projected.map(p=>p.y)))*r.height/2;
    const bottom=(1-Math.min(...projected.map(p=>p.y)))*r.height/2;
    const width=opener.offsetWidth,height=opener.offsetHeight;
    opener.style.left=`${Math.max(8,Math.min(r.width-width-10,right+labelGap))}px`;
    opener.style.top=`${Math.max(8,Math.min(r.height-height-10,(top+bottom)/2-height/2))}px`;
  }};
}
