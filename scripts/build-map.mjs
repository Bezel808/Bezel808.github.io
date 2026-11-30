import {build} from 'esbuild';
await build({entryPoints:['tools/travel-map.js'],outfile:'dist/travel-atlas.js',bundle:true,format:'iife',platform:'browser',target:['safari16','chrome110'],minify:true,legalComments:'external'});
