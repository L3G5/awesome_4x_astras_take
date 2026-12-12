import {cpSync,readFileSync,mkdirSync,writeFileSync} from 'node:fs'
import {dirname} from 'node:path'
import {fileURLToPath} from 'node:url'
import {createHash} from 'node:crypto'
import {build} from 'vite'

const base=new URL('../../',import.meta.url),snapshot=new URL('.cache/game/',import.meta.url)
const files=['package.json','index.html','src','public','work/saves/check.js','work/routes/travel.js',
  'work/patrol/patrol.js','work/orders/waypoints.js','work/helm/helm.js','work/helm/helm.wasm','work/helm/legacy-v1.wasm',
  ...['audio','effects','score','voices'].map(n=>'work/audio/'+n+'.js')]
for(const path of files) {
  const dest=new URL(path,snapshot)
  mkdirSync(dirname(fileURLToPath(dest)),{recursive:true})
  cpSync(new URL(path,base),dest,{recursive:true})
}
const {version}=JSON.parse(readFileSync(new URL('package.json',snapshot)))
const output=await build({configFile:false,root:fileURLToPath(snapshot),base:'./',cacheDir:'.vite',
  define:{__VERSION__:JSON.stringify(version)},logLevel:'error',
  build:{target:'es2022',assetsInlineLimit:0}})
const hash=createHash('sha256')
for(const item of output.output) hash.update(item.type==='chunk'?item.code:item.source)
const stamp={version,hash:hash.digest('hex').slice(0,16)}
writeFileSync(new URL('.cache/stamp.json',import.meta.url),JSON.stringify(stamp))
console.log(stamp)
