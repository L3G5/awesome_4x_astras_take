// Counterfactual player decisions only. Neither AI policy nor state is patched.
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {initHelm} from '../../work/helm/helm.js'
import {createCampaign,stats,relation} from '../../src/campaign/state.js'
import {perform} from '../../src/campaign/actions.js'
import {endTurn,dismissReport} from '../../src/campaign/turns.js'
import {autoConflict} from '../../src/campaign/conflict.js'
import {order} from './style.mjs'
const paths = [...Object.keys(JSON.parse(readFileSync(new URL('./initial.json',import.meta.url))).build),'work/balance/trade.mjs']
const fingerprint = ()=>Object.fromEntries(paths.map(file=>[file,createHash('sha256').update(readFileSync(new URL('../../'+file,import.meta.url))).digest('hex').slice(0,16)]))
const build = fingerprint()
await initHelm()
const modes = ['always','wait','once','none']
function trial(seed,style,mode) {
  const s=createCampaign({seed,leader:style==='invest'?1:2})
  const pledged = new Set(), removed = new Map()
  const eligible = id => mode==='always' || mode==='wait' && (!removed.has(id) || s.turn >= removed.get(id)+3) || mode==='once' && !pledged.has(id)
  let steps=0,fights=0,wealth,renewals=0
  while(!s.victory) {
    assert(++steps<1000)
    if (s.pending) {autoConflict(s);fights++;continue}
    if (s.report) {dismissReport(s);continue}
    for(const id of pledged) {
      if(relation(s,0,id).status !== 'trade' && !removed.has(id)) removed.set(id,s.turn)
    }
    const a = order(s,style,eligible)
    if(a) {
      const result=perform(s,a)
      assert(result.ok,result.message)
      if(a.option==='trade') {
        if(pledged.has(a.other)) renewals++
        pledged.add(a.other)
        removed.delete(a.other)
      }
    } else {
      if (!wealth && s.factions[0].alignment===1) wealth = [s.factions[0].credits,stats(s).credits,s.factions[0].tech.length]
      endTurn(s)
    }
  }
  const trace = s.history.filter(r=>r.kind==='diplomacy' && r.text.includes('Concord')).reverse().map(r=>[r.turn,r.text])
  return {style,mode,seed,win:s.victory.winner===0,turn:s.turn,fights,renewals,wealth,...(seed==='ASTERION'&&style==='invest'&&mode==='always'?{trace}:{})}
}
const rows=[],summary=[]
for(const style of ['invest','voyage']) for(const mode of modes) {
  const subset = ['ASTERION','ODYSSEY','WATCH','0','1','2','3','4'].map(seed=>trial(seed,style,mode))
  const total = key=>subset.reduce((n,r)=>n+r[key],0)
  rows.push(...subset)
  summary.push({style,mode,wins:total('win'),avgTurn:+(total('turn')/subset.length).toFixed(1),fights:total('fights'),renewals:total('renewals')})
}
const changed = Object.keys(build).filter(file=>build[file]!==fingerprint()[file])
console.error(JSON.stringify({changed,summary}))
console.log(JSON.stringify({build,changed,summary,rows}))
