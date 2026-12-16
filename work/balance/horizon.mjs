// Run on either side of the 0.22 change. Keep the game and its strategy
// scripts together so each build pursues its own beacon prerequisites.
import assert from 'node:assert/strict'
import { initHelm } from '../helm/helm.js'
import { assertCampaign } from '../saves/check.js'
import { createCampaign, stats, researchOptions } from '../../src/campaign/state.js'
import { perform } from '../../src/campaign/actions.js'
import { autoConflict } from '../../src/campaign/conflict.js'
import { endTurn, dismissReport } from '../../src/campaign/turns.js'
import { order } from './style.mjs'

await initHelm()

function simulate(seed,leader,style,growth=false) {
  const s=createCampaign({seed,leader}), f=s.factions[0]
  const ranks=[], records=[]
  function resolve() {
    while(s.pending || s.report) {
      if(s.pending) autoConflict(s)
      if(s.report) dismissReport(s)
    }
  }
  function act(action) {
    const result=perform(s,action)
    assert.ok(result.ok,result.message)
    if(action.type==='rank') ranks.push(s.turn)
    resolve()
  }
  if(growth) act({type:'jobs',world:0,plan:{focus:'growth'}})
  while(!s.victory) {
    const issued=f.orders
    for(let i=0;!s.victory;i++) {
      assert.ok(i<75,'Strategy failed to finish a turn')
      const action=order(s,style)
      if(!action) break
      act(action)
    }
    const {colonies,population}=stats(s)
    if(s.turn===1 || s.turn%5===0) records.push({turn:s.turn,colonies,population,
      home:s.worlds[0].pop,tech:f.tech.length,xp:s.admiral.xp,issued,left:f.orders})
    assertCampaign(s)
    if(!s.victory) {
      assert.ok(endTurn(s))
      resolve()
    }
  }
  const complete=researchOptions(s,0).every(t=>t.done || t.blocked)
  return {seed,leader,style,growth,ranks,records,...s.victory,tech:f.tech.length,complete}
}

for(let i=0;i<8;i++) {
  for(const style of ['invest','voyage','push','auto']) {
    console.log(JSON.stringify(simulate(i?'TIDE'+i:'ASTERION',i%3,style)))
  }
}
console.log(JSON.stringify(simulate('ASTERION',0,'invest',true)))
