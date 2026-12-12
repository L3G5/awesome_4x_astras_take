// Test whether replaying one early decision can change access to a passage.
// The policies never see the result of the alternative before choosing.
import assert from 'node:assert/strict'
import {privateBuild} from './private.mjs'
import {load,policies,run,save,standard} from './lab.mjs'
const g=await privateBuild('choice')
const prefix=process.argv[2]||'SURF'
const reference=load('passage-'+prefix)
assert.equal(g.digest,reference.build)
const rows=[]
for (const {style,seed,choices,baseline} of reference.rows) {
  let changed,options,turn
  const s=g.createCampaign({leader:policies[style][0],seed,level:'standard'})
  const result=run(g,s,style,{
    onTurn(s){
      if(!options && g.offers(s).length){options=g.offers(s);turn=s.turn}
    },
    before(s){
      const a=standard(g,s,style)
      if(!changed && s.turn<11 && a?.type==='discover') {
        const world=s.worlds[a.world],choice=1-a.choice
        if(!g.discoveryReason(s,world,choice)) {
          changed={id:world.id,key:world.event,turn:s.turn,original:a.choice}
          return {...a,choice}
        }
      }
      return a
    }
  })
  if(!changed) assert.equal(result.winner,baseline.winner)
  const endpoints=pairs=>pairs.map(p=>p.from+'-'+p.to).sort()
  rows.push({style,seed,changed,turn,before:endpoints(choices),after:endpoints(options||[]),winner:result.winner,baseline:baseline.winner})
}
save('choice-'+prefix,{build:g.digest,rows})
console.log('Changed',rows.filter(r=>r.changed).length)
