import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const project=path.resolve(import.meta.dirname,'..');
const datePattern=/^\d{4}-\d{2}-\d{2}$/;
const integer=n=>Number.isSafeInteger(n)&&n>=0;
export function visitorSnapshot(data,config,now=new Date()){
 const timeZone=config.timeZone||'UTC';
 const today=new Intl.DateTimeFormat('en-CA',{timeZone,year:'numeric',month:'2-digit',day:'2-digit',calendar:'iso8601',numberingSystem:'latn'}).format(now);
 if(data.stats===null&&data.total===0)data={...data,stats:[]};
 if(!integer(data.total)||!integer(data.total_events??0)||(data.total_events??0)>data.total||!Array.isArray(data.stats))throw Error('Invalid statistics response');
 const days=data.stats.map(s=>{if(!datePattern.test(s.day)||Number.isNaN(Date.parse(s.day))||new Date(s.day).toISOString().slice(0,10)!==s.day||!integer(s.daily))throw Error('Invalid daily statistics');return {date:s.day,visits:s.daily};}).sort((a,b)=>a.date.localeCompare(b.date));
 if(new Set(days.map(d=>d.date)).size!==days.length)throw Error('Duplicate statistics dates');
 return {version:1,status:'ready',source:'GoatCounter',site:config.code,timeZone,generatedAt:now.toISOString(),startedAt:config.startedAt,totalVisits:Math.max(0,data.total-(data.total_events??0)),days:days.filter(d=>d.date>=config.startedAt&&d.date<=today).slice(-90)};
}
export async function updateVisitors({root=project,fetcher=fetch,token=process.env.GOATCOUNTER_API_TOKEN,now=new Date()}={}){
 const config=JSON.parse(await fs.readFile(path.join(root,'dist/content/analytics.json'),'utf8'));
 const target=path.join(root,'dist/content/visitors.json');
 if(!config.code){await fs.writeFile(target,JSON.stringify({version:1,status:'pending',source:'GoatCounter',timeZone:config.timeZone||'UTC',generatedAt:null,startedAt:null,totalVisits:null,days:[]}));return 'pending';}
 if(!/^[a-z0-9][a-z0-9-]{0,60}$/.test(config.code)||!datePattern.test(config.startedAt||''))throw Error('Invalid analytics configuration');
 try{
  if(!token)throw Error('GOATCOUNTER_API_TOKEN is not configured');
  const endpoint=new URL(`https://${config.code}.goatcounter.com/api/v0/stats/total`);
  endpoint.searchParams.set('start',config.startedAt+'T00:00:00Z');
  endpoint.searchParams.set('end',new Date(Math.ceil(now.getTime()/3600000)*3600000).toISOString());
  endpoint.searchParams.set('path_by_name','true');endpoint.searchParams.set('include_paths','/');
  const options={headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},signal:AbortSignal.timeout(15000),redirect:'error'};
  const response=await fetcher(endpoint,options);
  // A new account has no '/' path until its first genuine visit. Verify the
  // account is empty instead of treating the missing path as a bad API key.
  if(response.status===404){
   const emptyEndpoint=new URL(endpoint);emptyEndpoint.searchParams.delete('include_paths');emptyEndpoint.searchParams.delete('path_by_name');
   const emptyResponse=await fetcher(emptyEndpoint,{...options,signal:AbortSignal.timeout(15000)});
   if(emptyResponse.ok){const empty=await emptyResponse.json();if(empty.total===0){const result=visitorSnapshot(empty,config,now);await fs.writeFile(target,JSON.stringify(result));return 'ready';}}
  }
  if(!response.ok){console.warn('Statistics service HTTP status: '+response.status);throw Error('Statistics request failed');}
  const result=visitorSnapshot(await response.json(),config,now);await fs.writeFile(target,JSON.stringify(result));return 'ready';
 }catch{
  // Preserve the last successfully published snapshot during provider outages.
  // No error bodies or credentials are ever published or printed.
  try{
   const response=await fetcher('https://bezel808.github.io/content/visitors.json',{signal:AbortSignal.timeout(10000)});
   if(!response.ok)throw Error();const previous=await response.json();
   if(previous.status!=='ready'||previous.site!==config.code||previous.startedAt!==config.startedAt)throw Error();
   const checked=visitorSnapshot({total:previous.totalVisits,total_events:0,stats:previous.days.map(d=>({day:d.date,daily:d.visits}))},config,new Date(previous.generatedAt));
   await fs.writeFile(target,JSON.stringify(checked));console.warn('Visitor statistics unavailable; retaining the last published snapshot.');return 'cached';
  }catch{await fs.writeFile(target,JSON.stringify({version:1,status:'unavailable',source:'GoatCounter',timeZone:config.timeZone||'UTC',generatedAt:null,startedAt:config.startedAt,totalVisits:null,days:[]}));console.warn('Visitor statistics are waiting for a verified connection.');return 'unavailable';}
 }
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===path.resolve(process.argv[1]))console.log('Visitor statistics: '+await updateVisitors());
