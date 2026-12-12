import {load,fingerprints} from './core.mjs'
import assert from 'node:assert/strict'
const a=await load()
const results={source:fingerprints(),wins:0,losses:0}
for(let i=1;i<=1000;i++){
  const seed='SPAR-'+i
  const s=a.createCampaign({seed,leader:1,level:'standard'})
  assert(a.perform(s,{type:'detach',fleet:1,uids:[1]}).ok)
  assert(a.perform(s,{type:'jump',fleet:1,world:3}).ok)
  const r=a.autoConflict(s)
  if(r.winner===-1){
    a.dismissReport(s)
    results.draw={seed,reason:r.reason,standing:a.at(s,3).map(f=>f.owner),vault:s.worlds[3].vault,
      freeJump:a.perform(s,{type:'jump',fleet:2,world:3}),settle:a.settleReason(s,s.worlds[3])}
    console.error(results.draw)
    break
  }
  if(r.winner===0)results.wins++
  else results.losses++
}
console.log(JSON.stringify(results,null,2))
