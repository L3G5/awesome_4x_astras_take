import {withVariant} from './sandbox.mjs'
import {pathToFileURL} from 'node:url'
import {join} from 'node:path'

await withVariant(process.argv[2]||'proposal',async (_,files,dir)=>{
  await import(pathToFileURL(join(dir,'tests/campaign.test.js')))
})
