import {build as bundle} from 'esbuild';
import fs from 'node:fs/promises';
import {createHash} from 'node:crypto';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const project=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
export async function writerVersion(root=project){const hash=createHash('sha256');for(const file of ['scripts/build-writer.mjs','scripts/writer.mjs','scripts/optimize-images.mjs','scripts/build-blog.mjs','package-lock.json','tools/writer/writer.js','tools/writer/rich-editor.js','tools/writer/writer.css','tools/writer/index.html','tools/writer/travel.html','tools/writer/travel-editor.js','dist/travel-data.js'])hash.update(await fs.readFile(path.join(root,file)));return hash.digest('hex');}
export async function buildWriter(root=project){
 const outdir=path.join(root,'.writer/ui');await fs.mkdir(outdir,{recursive:true,mode:0o700});
 const version=await writerVersion(root),stamp=path.join(outdir,'build-version');
 try{if((await fs.readFile(stamp,'utf8'))===version){await fs.access(path.join(outdir,'writer.js'));await fs.access(path.join(outdir,'writer.css'));return;}}catch{}

 await bundle({entryPoints:[path.join(root,'tools/writer/writer.js')],bundle:true,format:'esm',platform:'browser',target:['safari16','chrome110'],outdir,minify:true,legalComments:'external',logLevel:'warning',loader:{'.woff':'file','.woff2':'file','.ttf':'file'},assetNames:'assets/[name]-[hash]'});
 await fs.writeFile(stamp,version,{mode:0o600});
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===path.resolve(process.argv[1]))await buildWriter();
