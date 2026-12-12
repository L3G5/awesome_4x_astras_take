import {source} from './game.mjs'
import {mkdtempSync,readFileSync,writeFileSync,rmSync,mkdirSync} from 'node:fs'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {dirname} from 'node:path'
import {spawnSync} from 'node:child_process'
import assert from 'node:assert/strict'
export const here=new URL('.',import.meta.url)
const root=new URL('../../',here)
const files=[...Object.keys(source),'work/treaties/game.mjs','work/treaties/sweep.mjs']
export async function isolate(changes,validate,output=null) {
  const dir=pathToFileURL(mkdtempSync(fileURLToPath(new URL('.trial-',here)))+'/')
  try {
    let patch=''
    for(const file of files){
      const source=readFileSync(new URL(file,root),file.endsWith('.wasm')?undefined:'utf8')
      const path=fileURLToPath(new URL(file,dir))
      mkdirSync(dirname(path),{recursive:true})
      let code=source
      for(const [find,replace] of changes[file]||[]){
        assert.equal(code.split(find).length,2,'Changed source in '+file+' near '+find)
        code=code.replace(find,()=>replace)
      }
      writeFileSync(path,code)
      if(code===source)continue
      const original=fileURLToPath(new URL('before.js',dir))
      writeFileSync(original,source)
      const diff=spawnSync('diff',['-U2','--label','a/'+file,'--label','b/'+file,original,path],{encoding:'utf8',timeout:3000})
      assert.equal(diff.status,1)
      patch+=diff.stdout
      const check=spawnSync(process.execPath,['--check',path],{encoding:'utf8',timeout:4000})
      assert.equal(check.status,0,check.stderr)
    }
    const results=await validate(dir)
    if(output)writeFileSync(new URL(output,here),patch)
    return results
  }finally{
    rmSync(dir,{recursive:true,force:true})
  }
}
