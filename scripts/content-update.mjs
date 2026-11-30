import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
export function contentOnly(files){
 return files.length>0&&files.every(file=>/^content\/posts\/[^/]+\.md$/.test(file)||/^dist\/assets\/blog\/[\w.-]+\.(png|jpg|jpeg|webp|gif)$/i.test(file)||file==='dist/content/travel.json');
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===path.resolve(process.argv[1])){
 let fast=false;const before=process.env.BEFORE;
 if(before&&/^[a-f0-9]{40}$/.test(before)&&!/^0+$/.test(before)){
  try{fast=contentOnly(execFileSync('git',['diff','--name-only','-z',before,'HEAD'],{encoding:'utf8'}).split('\0').filter(Boolean));}catch{}
 }
 console.log('content_only='+fast);
}
