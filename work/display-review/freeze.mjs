import {mkdirSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {execFileSync} from 'node:child_process'
import {build} from 'vite'

const root=fileURLToPath(new URL('.cache/game/',import.meta.url))
const files=['package.json','index.html','src','public','work/saves/check.js','work/routes/travel.js',
  'work/patrol/patrol.js','work/drills/drills.js','work/orders/waypoints.js',
  'work/helm/helm.js','work/helm/helm.wasm','work/helm/legacy-v1.wasm','work/helm/legacy-v2.wasm',
  ...['audio','effects','score','voices'].map(n=>'work/audio/'+n+'.js')]
const revision='36f407b'
const snapshot=execFileSync('git',['archive',revision,'--',...files],{cwd:new URL('../../',import.meta.url),maxBuffer:12*1024*1024})
mkdirSync(root,{recursive:true})
execFileSync('tar',['-xf','-'],{cwd:root,input:snapshot})
await build({root,base:'./',configFile:false,cacheDir:'.vite',define:{__VERSION__:'"0.15.0"'},
  build:{target:'es2022',assetsInlineLimit:0},logLevel:'error'})
