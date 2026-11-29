import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawn,execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {buildWriter,writerVersion} from './build-writer.mjs';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const state=path.join(root,'.writer/session.json');
async function running(){try{const info=JSON.parse(await fs.readFile(state,'utf8'));if(!/^http:\/\/127\.0\.0\.1:\d+$/.test(info.origin)||info.url!==info.origin+'/#'+info.token)return null;const response=await fetch(info.origin+'/api/ping',{headers:{'X-Writer-Token':info.token},signal:AbortSignal.timeout(1200)});if(!response.ok)return null;const pong=await response.json();return pong.writer?{...info,publishing:!!pong.publishing}:null;}catch{return null;}}
let info=await running();const preferredPort=info?Number(new URL(info.origin).port):0;
if(info&&info.version!==await writerVersion(root)){
 if(info.publishing)throw new Error('文章正在发布，先等发布完成再重新打开新版后台。');
 process.kill(info.pid,'SIGTERM');for(let i=0;i<20&&await running();i++)await new Promise(resolve=>setTimeout(resolve,100));info=null;
}
if(info)await buildWriter(root);
if(!info){await fs.mkdir(path.join(root,'.writer'),{recursive:true,mode:0o700});await fs.rm(state,{force:true});const log=await fs.open(path.join(root,'.writer/server.log'),'a',0o600);const child=spawn(process.execPath,[path.join(root,'scripts/writer.mjs')],{cwd:root,detached:true,env:{...process.env,LINUSLAB_WRITER_PORT:String(preferredPort)},stdio:['ignore',log.fd,log.fd]});child.unref();await log.close();for(let i=0;i<40;i++){await new Promise(resolve=>setTimeout(resolve,300));info=await running();if(info)break;}}
if(!info)throw new Error('写作后台未能启动，请查看 .writer/server.log。');
if(!process.argv.includes('--no-open'))await promisify(execFile)('open',[info.url]);
console.log('私人博客写作后台已就绪。');
