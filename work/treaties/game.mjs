import {readFileSync,readdirSync} from 'node:fs'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import {initHelm} from '../helm/helm.js'
import {order} from '../balance/style.mjs'
import {assertCampaign} from '../saves/check.js'
import {relation,createCampaign} from '../../src/campaign/state.js'
import {tradeReason,perform} from '../../src/campaign/actions.js'
import {autoConflict} from '../../src/campaign/conflict.js'
import {endTurn,dismissReport} from '../../src/campaign/turns.js'
await initHelm()
export const hash=b=>createHash('sha256').update(b).digest('hex').slice(0,16)
const root=new URL('../../',import.meta.url)
const files=['work/helm/helm.wasm','work/helm/helm.js','src/battle/recording.js','src/battle/scenarios.js','work/saves/check.js','work/balance/style.mjs','src/galaxy/panels.js',...readdirSync(new URL('src/campaign',root)).filter(f=>f.endsWith('.js')).map(f=>'src/campaign/'+f)]
export const source=Object.fromEntries(files.map(f=>[f,hash(readFileSync(new URL(f,root)))]))
export const rivals=s=>s.factions.slice(1).filter(f=>!f.eliminated&&relation(s,0,f.id).met).map(f=>f.id)
export const pact=(s,id)=>relation(s,0,id)
export const allowed=(s,id,option)=>!tradeReason(s,0,id,option)
export const deal=(other,option)=>({type:'diplomacy',other,option})
export const fresh=({seed,style,level='standard'})=>createCampaign({seed,leader:style==='voyage'?2:1,level})
export const reload=s=>assertCampaign(JSON.parse(JSON.stringify(s)))
export const action=(s,cmd)=>{
  const r=perform(s,cmd)
  assert(r.ok,JSON.stringify([s.seed,s.turn,cmd,r]))
  return r.message
}
export function advance(s,log) {
  assert(endTurn(s))
  for(let i=0;s.pending||s.report;i++) {
    assert(i<40)
    if(s.pending){
      const p=s.pending
      const r=autoConflict(s)
      log?.(p,r)
    }
    if(s.report)dismissReport(s)
  }
}
export function startAt(params,turn){
  const s=fresh(params)
  while(!s.victory&&s.turn<turn) {
    for(let i=0;;i++) {
      assert(i<50)
      const cmd=order(s,params.style)
      if(!cmd)break
      action(s,cmd)
      if(s.pending){autoConflict(s);dismissReport(s)}
      if(s.victory)break
    }
    if(!s.victory)advance(s)
  }
  assert(!s.victory&&s.turn===turn)
  return reload(s)
}
export function finish(s,style){
  const events=[]
  const track=(p,r)=>events.push({turn:r.turn,world:r.name,enemy:r.enemy,captured:r.captured})
  while(!s.victory){
    const cmd=order(s,style)
    if(cmd){
      action(s,cmd)
      if(s.pending){
        const p=s.pending,r=autoConflict(s)
        track(p,r);dismissReport(s)
      }
    }else advance(s,track)
  }
  assertCampaign(s)
  return {...s.victory,events}
}
