import assert from 'node:assert/strict'
import {loadSaves} from './fixtures.mjs'
import {source,action,reload,pact,hash,advance,deal,finish} from './game.mjs'
import {tradeReason} from '../../src/campaign/actions.js'
import {TECH} from '../../src/campaign/catalog.js'
import {stats,relation,owned,blueprint} from '../../src/campaign/state.js'
import {order} from '../balance/style.mjs'
const summary={source}
const saveHash=s=>hash(JSON.stringify(s))
const saved=loadSaves()
const difference=(before,after)=>Object.fromEntries(Object.keys(before).map(k=>[k,after[k]-before[k]]).filter(([,n])=>n!==0))
function metrics(s,id){
  const me=s.factions[0],y=stats(s)
  return {cash:me.credits,ore:me.ore,orders:me.orders,income:y.credits,research:y.science,legacy:y.score,xp:s.admiral.xp,
    trust:pact(s,id).trust,theirCash:s.factions[id].credits,theirIncome:stats(s,id).credits}
}
function enact(s,id,option) {
  const from=metrics(s,id),message=action(s,deal(id,option))
  return {message,diff:difference(from,metrics(s,id))}
}
function sample(s,id) {
  return {seed:s.seed,turn:s.turn,id,hash:saveHash(s),before:{...pact(s,id)},gift:enact(s,id,'aid'),cooldown:tradeReason(s,0,id,'aid')}
}
summary.limited=sample(saved.limited,1)
summary.capped=sample(saved.capped,3)
assert.equal(summary.limited.gift.diff.trust,22)
assert.equal(summary.capped.gift.diff.trust,undefined)
assert.equal(summary.capped.gift.diff.theirCash,25)

const pivot=saved.pivot,aid=reload(pivot)
assert.equal(relation(pivot,2,3).status,'war')
summary.pivot={seed:pivot.seed,hash:saveHash(pivot),turn:pivot.turn,kharTrust:pact(pivot,2).trust,
  gift:enact(aid,2,'aid'),without:finish(pivot,'invest'),with:finish(aid,'invest')}
assert.deepEqual([summary.pivot.without.winner,summary.pivot.with.winner],[2,0])

function cancel(s,id) {
  const {seed,turn}=s,a=reload(s),b=reload(s)
  const closed=enact(b,id,'endTrade')
  const after={war:tradeReason(b,0,id,'war'),trade:tradeReason(b,0,id,'trade')}
  advance(a);advance(b)
  return {seed,id,hash:saveHash(s),turn,alignment:s.factions[id].alignment,before:pact(s,id),closed,after,
    nextTurn:{kept:a.victory,canceled:b.victory,warReason:!b.victory?tradeReason(b,0,id,'war'):null}}
}
summary.normal=cancel(saved.normal,3)
summary.truce=cancel(saved.truce,3)
summary.lastChance=cancel(saved.lastChance,3)
assert.equal(summary.normal.nextTurn.warReason,'')
assert.equal(summary.truce.nextTurn.warReason,'Truce until turn 24')
assert.equal(summary.lastChance.nextTurn.canceled.winner,3)
assert.equal(summary.lastChance.nextTurn.kept.winner,3)
assert.equal(summary.lastChance.nextTurn.kept.reason,'Alignment')

function compare(s,id){
  const {seed,turn}=s
  const prior=[]
  for(let i=0;;i++){
    const c=order(s,'invest')
    assert(c&&i<8)
    if(c.option==='trade'&&c.other===id)break
    prior.push(c)
    action(s,c)
    assert(!s.pending)
  }
  s=reload(s)
  const site=owned(s).find(w=>!blueprint(s,w,'market').reason)
  const project=blueprint(s,site,'market')
  const result={hash:saveHash(s),seed,turn,id,prior,beacons:stats(s).beacons,before:pact(s,id),
    market:{world:site.id,name:site.name,credits:project.credits,alloy:project.ore,turns:project.turns}}
  const wait=reload(s),build=reload(s),sign=reload(s)
  result.trade=enact(sign,id,'trade')
  action(build,{type:'build',key:'market',world:site.id})
  result.after=[]
  const generated=b=>b.factions[0].tech.reduce((v,key)=>v+TECH[key].cost,b.factions[0].science)
  const against=b=>({cash:b.factions[0].credits-wait.factions[0].credits,
    ore:b.factions[0].ore-wait.factions[0].ore,
    science:generated(b)-generated(wait),
    lead:b.factions[0].tech.filter(key=>!wait.factions[0].tech.includes(key)),
    trust:pact(b,id).trust-pact(wait,id).trust})
  for(let i=0;i<4;i++){
    for(const b of [wait,build,sign]) {
      assert(!b.victory)
      advance(b)
    }
    assert.equal(wait.turn,sign.turn)
    result.after.push({turn:wait.turn,trade:against(sign),market:against(build),relation:{...pact(sign,id)}})
  }
  return result
}
summary.stable=compare(saved.stable,2)
summary.immediate=compare(saved.immediate,3)
assert.equal(summary.stable.after[0].trade.cash,5)
assert.equal(summary.immediate.after[0].trade.cash,process.argv.includes('--delay')?5:-15)
console.log(JSON.stringify(summary,null,2))
