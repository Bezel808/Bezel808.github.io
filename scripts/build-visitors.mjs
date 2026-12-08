import {build} from 'esbuild';
await build({entryPoints:['tools/visitors/visitors.js'],outfile:'dist/visitors.js',bundle:true,format:'esm',platform:'browser',target:['safari16','chrome110'],minify:true,legalComments:'external'});
