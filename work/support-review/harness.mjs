import assert from 'node:assert/strict'
import {readFileSync,writeFileSync,readdirSync,cpSync,mkdtempSync} from 'node:fs'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {createHash} from 'node:crypto'
export const here=new URL('.',import.meta.url)
export const read=path=>readFileSync(new URL(path,here),'utf8')
export const write=(file,data)=>writeFileSync(new URL(file,here),JSON.stringify(data,null,2)+'\n')
export const hash=text=>createHash('sha256').update(text).digest('hex').slice(0,12)
const source=new URL(read('dist/live').trim()+'/',here)
const files=['work/helm/helm.wasm','work/helm/helm.js','work/balance/style.mjs','work/saves/check.js','src/battle/scenarios.js','src/battle/recording.js',...readdirSync(new URL('src/campaign/',source)).filter(f=>f.endsWith('.js')).map(f=>'src/campaign/'+f)]
export const manifest=Object.fromEntries(files.map(f=>[f,hash(readFileSync(new URL(f,source)))]))
export async function engine(changes={}){
 let dir=source
 if(Object.keys(changes).length){
  dir=pathToFileURL(mkdtempSync(fileURLToPath(new URL('dist/trial-',here)))+'/')
  cpSync(source,dir,{recursive:true})
  for(const [file,fn] of Object.entries(changes)){
   const path=new URL('src/campaign/'+file+'.js',dir),s=readFileSync(path,'utf8'),value=fn(s)
   assert.notEqual(value,s)
   writeFileSync(path,value)
  }
 }
 const load=f=>import(new URL(f,dir))
 const g=await load('work/helm/helm.js')
 await g.initHelm()
 const api={dir}
 for(const f of ['work/helm/helm.js','work/balance/style.mjs','work/saves/check.js','src/battle/recording.js',...files.filter(f=>f.startsWith('src/campaign/'))])Object.assign(api,await load(f))
 api.fresh=(seed='ASTERION',leader=0,level='standard')=>api.createCampaign({seed,leader,level})
 api.reload=s=>api.assertCampaign(JSON.parse(JSON.stringify(s)))
 api.step=(s,cmd)=>{const r=api.perform(s,cmd);assert(r.ok,JSON.stringify([s.seed,s.turn,cmd,r.message]));return r}
 api.resolve=(s,prepare=()=>{},observe=()=>{})=>{
   for(let i=0;s.pending||s.report;i++){
    assert(i<40)
    if(s.pending){
     const p=s.pending
     prepare(s,p)
     if(!s.pending)continue
     const report=api.autoConflict(s)
     observe(s,p,report)
    }
    if(s.report)api.dismissReport(s)
   }
 }
 api.issue=(s,c,...hooks)=>{const result=api.step(s,c);api.resolve(s,...hooks);return result}
 api.advance=(s,...hooks)=>{assert(api.endTurn(s));api.resolve(s,...hooks)}
 return api
}
export const jump=(fleet,world)=>({type:'jump',fleet,world})
export const settle=(fleet=2,charter='industry')=>({type:'settle',fleet,charter})
export const build=(key='frigate',world=0)=>({type:'build',key,world})
export const jobs=(world=0,focus='work')=>({type:'jobs',world,plan:{focus}})
export const study=key=>({type:'research',key})
export const merge=(fleet,other)=>({type:'merge',fleet,other})
export const detach=(fleet,...uids)=>({type:'detach',fleet,uids})
export const seeds=(n,start=0)=>Array.from({length:n},(_,i)=>start+i?'BELLS-'+(start+i):'ASTERION')
