import {source,here} from './core.mjs'
import {mkdirSync,mkdtempSync,readFileSync,writeFileSync,rmSync} from 'node:fs'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {dirname} from 'node:path'
import {spawnSync} from 'node:child_process'
import assert from 'node:assert/strict'
const root=new URL('../../',here)
const include=[...Object.keys(source),'src/ui/manual.js','work/economy/core.mjs','work/economy/survey.mjs','work/economy/checks.mjs','work/economy/stranded.json','tests/networks.test.js']
export async function trial(edits,run,name='') {
 const dir=pathToFileURL(mkdtempSync(fileURLToPath(new URL('.case-',here)))+'/')
 let diff=''
 try{
   for(const file of include){
     const data=readFileSync(new URL(file,root),file.endsWith('.wasm')?undefined:'utf8')
     const path=fileURLToPath(new URL(file,dir))
     let text=data
     for(const [match,replacement] of edits[file]||[]){
       assert.equal(text.split(match).length,2,file+' changed near '+match)
       text=text.replace(match,()=>replacement)
     }
     mkdirSync(dirname(path),{recursive:true})
     writeFileSync(path,text)
     if(text===data)continue
     const old=fileURLToPath(new URL('old.js',dir))
     writeFileSync(old,data)
     const r=spawnSync('diff',['-U2','--label','a/'+file,'--label','b/'+file,old,path],{encoding:'utf8',timeout:2500})
     assert.equal(r.status,1)
     diff+=r.stdout
     const v=spawnSync(process.execPath,['--check',path],{encoding:'utf8',timeout:3500})
     assert.equal(v.status,0,v.stderr)
   }
   const result=await run(dir)
   if(name)writeFileSync(new URL(name+'.patch',here),diff)
   return result
 }finally{rmSync(dir,{recursive:true,force:true})}
}
export const readChanges=name=>JSON.parse(readFileSync(new URL(name+'.json',here)))
export const combine=(...changes)=>{
 const all={}
 for(const change of changes)for(const [file,entries] of Object.entries(change))(all[file]??=[]).push(...entries)
 return all
}
