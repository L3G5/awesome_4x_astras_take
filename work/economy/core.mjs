import assert from 'node:assert/strict'
import {readFileSync,readdirSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {initHelm} from '../helm/helm.js'
import {assertCampaign} from '../saves/check.js'
import {createCampaign,owned,navy,capacityUsed,forecast,slots,stats,output} from '../../src/campaign/state.js'
import {perform} from '../../src/campaign/actions.js'
import {autoConflict} from '../../src/campaign/conflict.js'
import {endTurn,dismissReport} from '../../src/campaign/turns.js'
await initHelm()
export const here=new URL('.',import.meta.url)
const root=new URL('../../',here)
export const fingerprint=x=>createHash('sha256').update(x).digest('hex').slice(0,12)
const files=['work/balance/style.mjs','work/helm/helm.wasm','work/helm/helm.js','work/saves/check.js','src/galaxy/hud.js','src/galaxy/panels.js','src/galaxy/holdings.js','src/battle/scenarios.js','src/battle/recording.js',...readdirSync(new URL('src/campaign/',root)).filter(f=>f.endsWith('.js')).map(f=>'src/campaign/'+f)]
export const source=Object.fromEntries(files.map(f=>[f,fingerprint(readFileSync(new URL(f,root)))]))
export const fresh=(seed='ASTERION',leader=0,level='standard')=>createCampaign({seed,level,leader})
export const reload=s=>assertCampaign(JSON.parse(JSON.stringify(s)))
export const build=(key,world=0,replace=null)=>({type:'build',world,key,replace})
export const research=key=>({type:'research',key})
export const jump=(fleet,world)=>({type:'jump',fleet,world})
export const settle=(fleet=2,charter='learning')=>({type:'settle',fleet,charter})
function resolve(s,onBattle){
 for(let i=0;s.pending||s.report;i++){
  assert(i<48)
  if(s.pending){
   const p=s.pending,r=autoConflict(s)
   onBattle?.(p,r)
  }
  if(s.report)dismissReport(s)
 }
}
export function step(s,command,onBattle){
 const r=perform(s,command)
 assert(r.ok,JSON.stringify([s.seed,s.turn,command,r.message]))
 resolve(s,onBattle)
 return r.message
}
export function advance(s,onBattle){
 assert(endTurn(s))
 resolve(s,onBattle)
}
export function run(s,rows){
 for(const row of rows){
   for(const cmd of row)step(s,cmd)
   if(s.victory)break
   advance(s)
   if(s.victory)break
 }
 return reload(s)
}
export function snapshot(s){
 const f=s.factions[0],w=s.worlds[0],y=forecast(s)
 return {turn:s.turn,credits:f.credits,net:y.net,upkeep:y.upkeep,ore:f.ore,science:f.science,tech:f.tech.length,worlds:owned(s).length,
   ships:navy(s).flatMap(f=>f.ships).length,capacity:capacityUsed(s,0),score:stats(s).score,
   pop:w.pop,growth:w.growth,slots:slots(s,w),work:output(s,w).work,buildings:[...w.buildings],project:w.project?.key}
}
