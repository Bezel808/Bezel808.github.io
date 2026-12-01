import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import {optimizeImage,preparePostImages} from '../scripts/optimize-images.mjs';
import {parsePost} from '../scripts/build-blog.mjs';
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jQ1sAAAAASUVORK5CYII=','base64');
async function photograph(){
 const width=2600,height=800,data=Buffer.alloc(width*height*3);
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){const i=(y*width+x)*3;data[i]=x%256;data[i+1]=y%256;data[i+2]=(x+y)%256;}
 return sharp(data,{raw:{width,height,channels:3}}).jpeg({quality:100,chromaSubsampling:'4:4:4'}).withMetadata({orientation:6}).toBuffer();
}
test('Large photos get smaller, correctly oriented web copies; small images and animations are preserved',async()=>{
 const original=await photograph(),copy=await optimizeImage(original),meta=await sharp(copy).metadata();
 assert.ok(original.length>512*1024);assert.ok(copy.length<original.length*.9);assert.equal(meta.format,'webp');
 assert.equal(meta.height,2400);assert.ok(meta.width<meta.height);assert.equal(meta.orientation,undefined);
 assert.equal(await optimizeImage(png),png);
 const gif=Buffer.concat([Buffer.from('GIF89a'),Buffer.alloc(600000)]);assert.equal(await optimizeImage(gif),gif);
 const apng=Buffer.concat([png,Buffer.from('acTL'),Buffer.alloc(600000)]);assert.equal(await optimizeImage(apng),apng);
});
test('Old articles use cached optimized copies without rewriting Markdown, originals or publication hashes',async t=>{
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'linus-image-'));t.after(()=>fs.rm(root,{recursive:true,force:true}));
 const dir=path.join(root,'dist/assets/blog');await fs.mkdir(dir,{recursive:true});
 const original=await photograph();await fs.writeFile(path.join(dir,'photo.jpg'),original);
 const source='---\ntitle: Photo\ndate: "2026-12-01"\nslug: photo\ncover: /assets/blog/photo.jpg\n---\n![photo](/assets/blog/photo.jpg)\n![external](https://example.com/image.jpg)';
 const post=parsePost(source,'photo.md'),hash=post.sourceHash;await preparePostImages(root,[post]);
 assert.match(post.cover,/^\/assets\/blog\/optimized\/v1-[a-f0-9]{32}\.webp$/);assert.ok(post.html.includes(post.cover));
 assert.ok(post.html.includes('https://example.com/image.jpg'));assert.equal(post.sourceHash,hash);
 assert.deepEqual(await fs.readFile(path.join(dir,'photo.jpg')),original);
 const output=path.join(root,'dist',post.cover),before=(await fs.stat(output)).mtimeMs;
 const again=parsePost(source,'photo.md');await preparePostImages(root,[again]);assert.equal(again.cover,post.cover);assert.equal((await fs.stat(output)).mtimeMs,before);
});
