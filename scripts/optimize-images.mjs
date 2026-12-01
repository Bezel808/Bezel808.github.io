import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
import sharp from 'sharp';

const minimumBytes=512*1024;
const digest=buffer=>createHash('sha256').update(buffer).digest('hex').slice(0,32);
// Leave small images, animation and lossless diagrams alone unless a genuinely
// smaller web copy can be made. Originals are never overwritten.
export async function optimizeImage(buffer){
 if(buffer.length<minimumBytes||buffer.subarray(0,3).toString()==='GIF'||buffer.includes(Buffer.from('acTL')))return buffer;
 const input=sharp(buffer,{limitInputPixels:60000000}),meta=await input.metadata();
 if(!['jpeg','png','webp'].includes(meta.format)||(meta.pages||1)>1)return buffer;
 let pipeline=input.autoOrient();
 if(meta.format!=='png')pipeline=pipeline.resize({width:2400,height:2400,fit:'inside',withoutEnlargement:true});
 const smaller=await pipeline.webp({quality:90,lossless:meta.format==='png',effort:4}).toBuffer();
 return smaller.length<buffer.length*.9?smaller:buffer;
}

// Build-time web copies also accelerate older posts without changing their
// Markdown, original URLs, or the writer's conflict-detection hashes.
export async function preparePostImages(root,posts){
 const urls=new Set();
 for(const post of posts){if(post.cover)urls.add(post.cover);for(const match of post.html.matchAll(/\bsrc="([^"<>]+)"/g))urls.add(match[1]);}
 const replacements=new Map();
 for(const url of urls){
  if(!/^\/assets\/blog\/[\w.-]+\.(?:jpe?g|png|webp)$/i.test(url))continue;
  const original=path.join(root,'dist',url.slice(1));let buffer;
  try{const stat=await fs.stat(original);if(stat.size<minimumBytes)continue;buffer=await fs.readFile(original)}catch(e){if(e.code==='ENOENT')continue;throw e;}
  const targetURL='/assets/blog/optimized/v1-'+digest(buffer)+'.webp',target=path.join(root,'dist',targetURL.slice(1));
  try{await fs.access(target);replacements.set(url,targetURL);continue}catch{}
  const optimized=await optimizeImage(buffer);if(optimized===buffer)continue;
  await fs.mkdir(path.dirname(target),{recursive:true});await fs.writeFile(target,optimized);replacements.set(url,targetURL);
 }
 for(const post of posts){
  if(replacements.has(post.cover))post.cover=replacements.get(post.cover);
  post.html=post.html.replace(/\bsrc="([^"<>]+)"/g,(attribute,url)=>replacements.has(url)?`src="${replacements.get(url)}"`:attribute);
 }
 return replacements;
}
