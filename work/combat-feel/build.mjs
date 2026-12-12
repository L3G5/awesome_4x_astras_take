import { build } from 'vite';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const root=fileURLToPath(new URL('./local',import.meta.url));
const {version}=JSON.parse(readFileSync(root+'/package.json'));
await build({root,configFile:false,base:'./',cacheDir:'./.vite',
  define:{__VERSION__:JSON.stringify(version)},
  build:{target:'es2022',assetsInlineLimit:0,outDir:'candidate',emptyOutDir:false}});
