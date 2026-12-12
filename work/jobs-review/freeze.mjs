import {cpSync,readFileSync,mkdirSync,writeFileSync} from 'node:fs'
import {dirname} from 'node:path'
import {fileURLToPath} from 'node:url'
import {createHash} from 'node:crypto'
import {execFileSync} from 'node:child_process'
import {build} from 'vite'

const old=process.argv.includes('--v11')
const base=new URL('../../',import.meta.url),storage=new URL(old?'.cache/v11/':process.argv.includes('--recheck')?'.cache/recheck/':'.cache/',import.meta.url)
const snapshot=new URL('game/',storage)
const files=['package.json','index.html','src','public','work/saves/check.js','work/routes/travel.js',
  'work/patrol/patrol.js','work/orders/waypoints.js','work/helm/helm.js','work/helm/helm.wasm','work/helm/legacy-v1.wasm',
  ...['audio','effects','score','voices'].map(n=>'work/audio/'+n+'.js')]
const git=(...args)=>execFileSync('git',args,{cwd:base,maxBuffer:15*1024*1024})
const tag='5d23c90'
const paths=old?git('ls-tree','-r','--name-only',tag,'--',...files).toString().trim().split('\n'):files
for(const path of paths) {
  const dest=new URL(path,snapshot)
  mkdirSync(dirname(fileURLToPath(dest)),{recursive:true})
  if(old)writeFileSync(dest,git('show',tag+':'+path))
  else cpSync(new URL(path,base),dest,{recursive:true})
}
const {version}=JSON.parse(readFileSync(new URL('package.json',snapshot)))
const output=await build({configFile:false,root:fileURLToPath(snapshot),base:'./',cacheDir:'.vite',
  define:{__VERSION__:JSON.stringify(version)},logLevel:'error',
  build:{target:'es2022',assetsInlineLimit:0}})
const hash=createHash('sha256')
for(const item of output.output) hash.update(item.type==='chunk'?item.code:item.source)
const stamp={version,hash:hash.digest('hex').slice(0,16)}
writeFileSync(new URL('stamp.json',storage),JSON.stringify(stamp))
console.log(stamp)
