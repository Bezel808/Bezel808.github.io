// Shared by the public site and the offline editor (classic script, no server needed).
(() => {
  const NS='http://www.w3.org/2000/svg';
  const project=(lon,lat)=>[(lon+180)/360*1000,(90-lat)/180*500];
  const unproject=(x,y)=>({lon:Math.max(-180,Math.min(180,x/1000*360-180)),lat:Math.max(-90,Math.min(90,90-y/500*180))});
  function routePath(points){
    if(points.length<2)return '';
    let d=`M${points[0].join(',')}`;
    for(let i=1;i<points.length;i++){
      const [x1,y1]=points[i-1],[x2,y2]=points[i],dx=x2-x1;
      if(Math.abs(dx)>500){
        const shifted=x2+(dx>0?-1000:1000),edge=dx>0?0:1000,y=y1+(y2-y1)*(edge-x1)/(shifted-x1);
        d+=`L${edge},${y}M${edge===0?1000:0},${y}L${x2},${y2}`;
      }else d+=`L${x2},${y2}`;
    }return d;
  }
  function create(container,{pins=[],routes=[],image='assets/map/world-land.svg',onAdd,onSelect}={}){
    const make=(name,attrs={})=>{const e=document.createElementNS(NS,name);for(const [k,v]of Object.entries(attrs))e.setAttribute(k,v);return e};
    const wrapper=document.createElement('div');wrapper.className='world-map';
    const controls=document.createElement('div');controls.className='map-controls';
    const svg=make('svg',{viewBox:'0 0 1000 500',role:'group','aria-label':'World travel map',tabindex:'0'});
    svg.append(make('rect',{x:0,y:0,width:1000,height:500,fill:'#242424'}));
    const grid=make('g',{stroke:'#e4e4e4',opacity:'.08','stroke-width':'.7'});
    for(let x=0;x<=1000;x+=1000/12)grid.append(make('path',{d:`M${x},0V500`}));
    for(let y=0;y<=500;y+=500/6)grid.append(make('path',{d:`M0,${y}H1000`}));svg.append(grid,make('image',{href:image,x:0,y:0,width:1000,height:500}));
    const routeLayer=make('g',{'fill':'none','stroke':'#d7d7d7','stroke-width':'1.3','stroke-dasharray':'4 4'}),pinLayer=make('g');svg.append(routeLayer,pinLayer);
    const caption=document.createElement('p');caption.className='map-caption';caption.setAttribute('aria-live','polite');
    wrapper.append(svg,controls);container.append(wrapper,caption);
    let view=[0,0,1000,500],down=null,dragged=false;
    function apply(){view[0]=Math.max(0,Math.min(1000-view[2],view[0]));view[1]=Math.max(0,Math.min(500-view[3],view[1]));svg.setAttribute('viewBox',view.join(' '));}
    function zoom(factor){const w=Math.max(125,Math.min(1000,view[2]*factor)),h=w/2;view=[view[0]+(view[2]-w)/2,view[1]+(view[3]-h)/2,w,h];apply();}
    for(const [label,text,fn]of [['Zoom in','+',()=>zoom(.5)],['Zoom out','−',()=>zoom(2)],['Reset map','Reset',()=>{view=[0,0,1000,500];apply()}]]){
      const b=document.createElement('button');b.type='button';b.textContent=text;b.setAttribute('aria-label',label);b.addEventListener('click',fn);controls.append(b);
    }
    function local(e){const p=svg.createSVGPoint();p.x=e.clientX;p.y=e.clientY;return p.matrixTransform(svg.getScreenCTM().inverse());}
    svg.addEventListener('pointerdown',e=>{if(e.button!==0||e.target.closest('[data-pin]'))return;down={x:e.clientX,y:e.clientY,view:[...view]};dragged=false;svg.setPointerCapture(e.pointerId)});
    svg.addEventListener('pointermove',e=>{if(!down)return;const dx=e.clientX-down.x,dy=e.clientY-down.y;if(Math.hypot(dx,dy)>6)dragged=true;if(dragged){const scale=svg.getScreenCTM().a;view=[down.view[0]-dx/scale,down.view[1]-dy/scale,view[2],view[3]];apply()}});
    svg.addEventListener('pointerup',e=>{if(!down)return;if(!dragged&&onAdd){const p=local(e);if(p.x>=0&&p.x<=1000&&p.y>=0&&p.y<=500)onAdd(unproject(p.x,p.y))}down=null});
    svg.addEventListener('pointercancel',()=>{down=null});
    svg.addEventListener('keydown',e=>{if(e.target!==svg)return;const step=view[2]/12;if(e.key==='+'||e.key==='=')zoom(.5);else if(e.key==='-')zoom(2);else if(e.key==='ArrowLeft')view[0]-=step;else if(e.key==='ArrowRight')view[0]+=step;else if(e.key==='ArrowUp')view[1]-=step;else if(e.key==='ArrowDown')view[1]+=step;else return;e.preventDefault();apply()});
    const api={setData(nextPins,nextRoutes){
      pins=nextPins;routes=nextRoutes;routeLayer.replaceChildren();pinLayer.replaceChildren();caption.textContent='';
      for(const route of routes){const points=route.pins.map(id=>pins.find(p=>p.id===id)).filter(Boolean).map(p=>project(p.lon,p.lat));const path=make('path',{d:routePath(points)});const title=make('title');title.textContent=route.title||'Journey';path.append(title);routeLayer.append(path)}
      pins.forEach(pin=>{
        const [x,y]=project(pin.lon,pin.lat),g=make('g',{transform:`translate(${x} ${y})`,tabindex:'0',role:'button','aria-label':pin.label||'Place','data-pin':pin.id});
        g.append(make('circle',{r:12,fill:'transparent'}),make('path',{d:'M0 2V-8',stroke:'#f0f0f0','stroke-width':1.2}),make('circle',{cy:-10,r:3.3,fill:'#e9e9e9',stroke:'#222222','stroke-width':1}));
        const title=make('title');title.textContent=pin.label||'Place';g.append(title);
        const choose=()=>{caption.textContent=pin.label||'Place';for(const p of pinLayer.children)p.classList.toggle('selected',p===g);onSelect?.(pin)};
        g.addEventListener('click',choose);g.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();choose()}});pinLayer.append(g);
      });
    },focusPin(id){const pin=pins.find(p=>p.id===id);if(!pin)return;const [x,y]=project(pin.lon,pin.lat);view=[x-125,y-62.5,250,125];apply();caption.textContent=pin.label||'Place';for(const g of pinLayer.children)g.classList.toggle('selected',g.dataset.pin===id)},reset(){view=[0,0,1000,500];apply()}};
    api.setData(pins,routes);return api;
  }
  globalThis.LinusTravelMap={project,unproject,routePath,create};
})();
