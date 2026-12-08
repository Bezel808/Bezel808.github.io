// All public pages share one path: browsing the rooms is not another visitor.
export async function startTracking({location=globalThis.location,navigator=globalThis.navigator,document=globalThis.document,fetch=globalThis.fetch}={}){
 if(location.hostname!=='bezel808.github.io'||navigator.webdriver||navigator.doNotTrack==='1')return;
 try{
  const response=await fetch('/content/analytics.json',{cache:'no-cache'});if(!response.ok)return;
  const {code}=await response.json();if(!/^[a-z0-9][a-z0-9-]{0,60}$/.test(code||''))return;
  if(document.querySelector('[data-linus-visitors]'))return;
  const script=document.createElement('script');script.async=true;script.src='https://gc.zgo.at/count.js';
  script.dataset.linusVisitors='';script.dataset.goatcounter=`https://${code}.goatcounter.com/count`;
  script.dataset.goatcounterSettings=JSON.stringify({path:'/',title:'LinusLab',referrer:'',no_events:true});
  document.head.append(script);
 }catch{/* Statistics must never interrupt the harbour or an article. */}
}
if(typeof document!=='undefined')void startTracking();
