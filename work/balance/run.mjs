import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {initHelm,TYPES} from '../../work/helm/helm.js'
import {createCampaign,stats,relation,hostile,at,capacityUsed} from '../../src/campaign/state.js'
import {perform} from '../../src/campaign/actions.js'
import {autoConflict} from '../../src/campaign/conflict.js'
import {endTurn,dismissReport} from '../../src/campaign/turns.js'
import {order} from './style.mjs'

const files = ['actions','atlas','catalog','conflict','rivals','state','turns'].map(k=>'src/campaign/'+k+'.js')
  .concat(['src/battle/scenarios.js','work/helm/helm.js','work/helm/helm.wasm','work/balance/style.mjs','work/balance/run.mjs'])
const fingerprint = () => Object.fromEntries(files.map(f=>[f,createHash('sha256').update(readFileSync(new URL('../../'+f,import.meta.url))).digest('hex').slice(0,16)]))
const build = fingerprint()
await initHelm()
const fixtures = ['ASTERION','ODYSSEY','WATCH','0','1','2','3','4']
const levels = process.argv.slice(2)
if (!levels.length) levels.push('standard')

const run = (seed,style,level,leader) => {
  const s = createCampaign({seed,level,leader})
  const p = s.factions[0], ranks = [], trace = [], pair = new Set()
  let steps=0, battles=0,wins=0,first=null,peak=0,repeat=0,solo=0,soloWins=0,invasions=0,foreign=0,losses=0, captures=0
  let used=0,total=0,actions=0,signals=0,trades=0,beacon=null,third=null,pact=null,firstFight=null
  const perTurn = Array(45).fill(0)
  function audit() {
    const ids = new Set()
    for (const f of s.factions) {
      assert(f.ore >= 0 && f.credits >= 0 && f.science >= 0 && f.orders >= 0)
      assert(capacityUsed(s,f.id) <= 24)
    }
    for (const f of s.fleets) {
      assert(f.ships.length > 0 && f.ships.length <= 12 && f.moves >= 0)
      for (const unit of f.ships) {
        assert(!ids.has(unit.uid) && unit.hp > 0 && unit.hp <= TYPES[unit.type].maxHp)
        ids.add(unit.uid)
      }
      if (!s.pending && f.owner < 4) {
        if (hostile(s,f.owner,s.worlds[f.at].owner) || at(s,f.at).some(o=>hostile(s,f.owner,o.owner))) {
          foreign++
        }
      }
    }
  }
  try {
    while (!s.victory) {
      assert(++steps < 1000)
      if (s.pending) {
        const pending = s.pending
        const replay = !battles ? JSON.parse(JSON.stringify(s)) : null
        const o = autoConflict(s)
        if (replay) {
          autoConflict(replay)
          assert.equal(JSON.stringify(replay),JSON.stringify(s))
        }
        battles++
        if (!firstFight) firstFight = {turn:s.turn,win:o.ourVictory}
        if (pending.defender !== 4) first ??= s.turn
        if (o.ourVictory) wins++
        peak = Math.max(peak, ++perTurn[s.turn])
        const defense = o.ships.filter(u=>u.side===(pending.attacker===0 ? 1 : 0))
        if (pending.invasion) invasions++
        if (pending.invasion && defense.length===1 && defense[0].type==='scout' && !defense[0].fleet) {
          solo++
          soloWins += Number(o.captured)
        }
        if (o.captured) {
          if (o.ourVictory) captures++
          else losses++
          const key = s.turn + '/' + o.world
          if (pair.has(key)) repeat++
          pair.add(key)
        }
        trace.push([s.turn,o.name,o.ourVictory?'W':'L',pending.attacker===0?'attack':'defend',o.captured,defense.length])
        audit()
        continue
      }
      if (s.report) {
        dismissReport(s)
        audit()
        continue
      }
      assert(s.phase==='player' && s.acting===0)
      const score = stats(s)
      if (score.beacons >= 3) beacon ??= s.turn
      if (score.colonies >= 3) third ??= s.turn
      const action = order(s,style)
      if (action) {
        actions++
        const before = p.orders
        const r = perform(s,action)
        assert(r.ok,JSON.stringify({action,r}))
        used += before-p.orders
        if (action.type==='rank') ranks.push(s.turn)
        if (action.type==='discover') signals++
        if (action.option==='trade') {pact??=s.turn;trades++}
      } else {
        total += p.orders
        assert(endTurn(s))
      }
      audit()
    }
  } catch (e) {
    console.error(JSON.stringify({seed,style,level,leader,turn:s.turn,phase:s.phase,acting:s.acting}))
    throw e
  }
  const live = s.factions.filter(f=>!f.eliminated).length
  return {seed,leader,level,style,...s.victory,live,actions,orders:used,available:used+total,
    ranks,third,survey:p.surveyed.length,signals,pact,trades,beacon,firstFight,first,
    battles,peak,wins,captures,losses,invasions,repeat,solo,soloWins,foreign,
    ...(seed==='ASTERION' && level==='standard' ? {trace} : {})}
}

const rows=[]
for (const level of levels) {
  for (const [style,leader] of [['auto',0],['invest',1],['voyage',2],['push',0]]) {
    for (const seed of fixtures) rows.push(run(seed,style,level,leader))
  }
}
const summary = []
const avg = (rows,key) => +(rows.reduce((n,r)=>n+r[key],0)/rows.length).toFixed(1)
const total = (rows,key) => rows.reduce((n,r)=>n+r[key],0)
for (const level of levels) for (const style of ['auto','invest','voyage','push']) {
  const subset = rows.filter(r=>r.style===style && r.level===level)
  const wins = subset.filter(r=>r.winner===0)
  summary.push({level,style,wins:wins.length,alignment:wins.filter(r=>r.reason==='Alignment').length,
    dominion:wins.filter(r=>r.reason==='Dominion').length,turn:avg(subset,'turn'),
    spentPct:Math.round(100*total(subset,'orders')/total(subset,'available')),
    surveys:avg(subset,'survey'),signals:avg(subset,'signals'),
    fights:avg(subset,'battles'), peak:Math.max(...subset.map(r=>r.peak)),
    invasions:total(subset,'invasions'),loneScouts:total(subset,'solo'),
    soleScoutDefeats:total(subset,'soloWins'),sameTurnFlips:total(subset,'repeat'),hostileOverlaps:total(subset,'foreign')})
}
const changed = Object.entries(fingerprint()).filter(([file,digest])=>build[file]!==digest).map(([file])=>file)
console.error(JSON.stringify({changed,summary}))
console.log(JSON.stringify({node:process.version,build,changed,summary,rows}))
