import {build} from 'esbuild'
import {readFile} from 'node:fs/promises'
const notice=await readFile('node_modules/@awasm/noble/LICENSE','utf8')
await build({entryPoints:['worker.mjs'],outfile:'fast-box.mjs',bundle:true,format:'esm',platform:'browser',target:'es2022',minify:true,legalComments:'eof',banner:{js:'/*! @awasm/noble 0.2.0\n'+notice+'*/'}})
