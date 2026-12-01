let pending;
export function loadAtlas(){
 if(globalThis.LinusTravelAtlas)return Promise.resolve(globalThis.LinusTravelAtlas);
 if(!pending)pending=import('./travel-atlas.js?v=20261130-atlas').then(()=>{
  if(!globalThis.LinusTravelAtlas)throw Error('Atlas unavailable');
  return globalThis.LinusTravelAtlas;
 }).catch(error=>{pending=null;throw error;});
 return pending;
}
