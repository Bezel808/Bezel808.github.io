// Run only when replacing the vendored Three.js file, then commit the result.
// Keep vendor/LICENSE alongside it. This does not change exports or geometry.
import fs from 'node:fs/promises';
import {transform} from 'esbuild';
const file=new URL('../dist/vendor/three.module.js',import.meta.url);
const source=await fs.readFile(file,'utf8');
const {code}=await transform(source,{minify:true,format:'esm',target:['safari16','chrome110'],legalComments:'inline'});
await fs.writeFile(file,code);
console.log(`Three.js: ${Buffer.byteLength(source)} → ${Buffer.byteLength(code)} bytes`);
