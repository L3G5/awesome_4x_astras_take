import assert from 'node:assert/strict'
import {initHelm} from '../../work/helm/helm.js'
import {createCampaign,relation} from '../../src/campaign/state.js'
import {perform,tradeReason} from '../../src/campaign/actions.js'
import {endTurn,dismissReport} from '../../src/campaign/turns.js'
import {autoConflict} from '../../src/campaign/conflict.js'
await initHelm()

const s = createCampaign()
const action = a => {
  const r=perform(s,a)
  assert(r.ok,r.message)
}
const advance = () => {
  assert(endTurn(s))
  while(s.pending) { autoConflict(s); dismissReport(s) }
}
const diplomatic = option => ({type:'diplomacy',other:3,option})
const scout = world => action({type:'jump',fleet:3,world})
const pure = fn => {
  const before=JSON.stringify(s), answer=fn()
  assert.equal(before===JSON.stringify(s),true,'Preview or rejected command changed the save')
  return answer
}

scout(2)
scout(27)
advance()
scout(22)
assert(relation(s,0,3).met)
assert(pure(()=>tradeReason(s,0,3,'endTrade')))
assert(!pure(()=>perform(s,diplomatic('endTrade'))).ok)
action(diplomatic('war'))
while(s.turn<5) advance()
action(diplomatic('peace'))
const truce = relation(s,0,3).truce
assert.equal(truce,11)
action(diplomatic('aid'))
action(diplomatic('trade'))
assert.equal(pure(()=>tradeReason(s,0,3,'endTrade')),'')
action(diplomatic('endTrade'))
assert.equal(relation(s,0,3).truce,truce)
advance()
assert(!pure(()=>perform(s,diplomatic('war'))).ok)
advance()
action(diplomatic('aid'))
const early=pure(()=>perform(s,diplomatic('trade')))
assert(!early.ok,'Trade reopened after only two turns')
advance()
assert.equal(tradeReason(s,0,3,'trade'),'')
console.log('PASS  Previews and refused orders are pure. The full peace truce survived an early cancellation. New trade permitted on turn 8.')
