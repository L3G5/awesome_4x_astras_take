import {build} from 'vite'
import {fileURLToPath} from 'node:url'
import {readFileSync} from 'node:fs'
const root=fileURLToPath(new URL('dist/',import.meta.url))
const {version}=JSON.parse(readFileSync(root+'package.json'))
if(version!=='0.18.0')throw new Error('Unexpected release')
await build({root,base:'./',cacheDir:root+'.vite-cache',configFile:false,logLevel:'warn',
 define:{__VERSION__:JSON.stringify(version)},build:{outDir:root+'site',target:'es2022',assetsInlineLimit:0}})
