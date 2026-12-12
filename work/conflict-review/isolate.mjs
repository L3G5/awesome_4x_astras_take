import {root,sources,load,fingerprints} from './core.mjs'
import {mkdtempSync,readFileSync,writeFileSync,rmSync,mkdirSync} from 'node:fs'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {dirname} from 'node:path'
import {spawnSync} from 'node:child_process'
import assert from 'node:assert/strict'

const here=new URL('.',import.meta.url)
const ui=['src/battle/lobby.js','src/battle/report.js','src/battle/view.js','src/battle/watch.js','src/galaxy/view.js','src/galaxy/panels.js']
const files=[...sources,...ui]
export async function isolate(change,verify,output=null) {
  const dir=pathToFileURL(mkdtempSync(fileURLToPath(new URL('.review-',here)))+'/')
  try {
    const tree=Object.fromEntries(files.map(f=>[f,readFileSync(new URL(f,root),f.endsWith('.wasm')?undefined:'utf8')]))
    const before={...tree}
    const edit=(path,find,replacement)=>{
      const file='src/'+path+'.js'
      assert.equal(tree[file].split(find).length,2,'Changed source in '+file+' near '+find)
      tree[file]=tree[file].replace(find,()=>replacement)
    }
    change(edit)
    let patch=''
    for(const file of files) {
      const path=fileURLToPath(new URL(file,dir))
      mkdirSync(dirname(path),{recursive:true})
      writeFileSync(path,tree[file])
      if(before[file]===tree[file])continue
      const original=fileURLToPath(new URL('before.js',dir))
      writeFileSync(original,before[file])
      const delta=spawnSync('diff',['-U2','--label','a/'+file,'--label','b/'+file,original,path],{encoding:'utf8',timeout:3000})
      assert.equal(delta.status,1)
      patch+=delta.stdout
      const check=spawnSync(process.execPath,['--check',path],{encoding:'utf8',timeout:4000})
      assert.equal(check.status,0,check.stderr)
    }
    const results=await verify(await load(dir),fingerprints(dir),dir)
    if(output)writeFileSync(new URL(output,here),patch)
    return results
  }finally{
    rmSync(dir,{recursive:true,force:true})
  }
}
