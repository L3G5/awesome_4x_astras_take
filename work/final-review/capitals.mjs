// Replay the baseline copy produced by sweep.mjs. Only campaign commands change state.
import assert from 'node:assert/strict'
import {readFileSync,writeFileSync} from 'node:fs'
import {assertCampaign} from '../saves/check.js'
const local=path=>new URL('.cache/'+path,import.meta.url)
const mod=path=>import(local('variant/28/'+path))
await (await mod('work/helm/helm.js')).initHelm()
const {createCampaign,stats,owned,navy,known,relation,flight,isArmed,fleetOf}=await mod('src/campaign/state.js')
const {perform,tradeReason}=await mod('src/campaign/actions.js')
const {voyageStatus,candidates}=await mod('src/campaign/voyages.js')
const {victoryCheck,endTurn,dismissReport}=await mod('src/campaign/turns.js')
const {autoConflict}=await mod('src/campaign/conflict.js')
const {priorityNetwork}=await mod('src/campaign/networks.js')
const {order}=await mod('work/balance/style.mjs')
const {FACTIONS}=await mod('src/campaign/catalog.js')
const runs=JSON.parse(readFileSync(local('runs-28.json')))
const policies={invest:[1,1],voyage:[2,0],push:[0,0],auto:[0,0]}
function save(name,s) {
  assertCampaign(s)
  writeFileSync(local(name+'.json'),JSON.stringify(s))
}

function play(s,style,observe,intervention) {
  const choice=policies[style][1]
  let n=0,turn
  while(!s.victory) {
    assert(++n<1400)
    if(s.pending) { autoConflict(s); continue }
    if(s.report) { dismissReport(s); continue }
    if(turn!==s.turn) {
      observe?.(s)
      turn=s.turn
    }
    const v=voyageStatus(s)
    let a=intervention?.(s)
    if(!a && !v.v && s.turn>=2) a={type:'promise',choice}
    else if(!a && v.ready) {
      const options=candidates(s)
      const t=options.find(o=>v.route.kind==='world'?o.id!==0:o.type==='frigate') || options[0]
      if(t) a={type:'appoint',target:t.id}
    }
    a??=order(s,style)
    if(!a) { assert(endTurn(s)); continue }
    const result=perform(s,a)
    assert(result.ok,result.message)
    if(!s.pending) victoryCheck(s)
  }
  return s.victory
}

function tryAttack(snapshot,target,style,team,world) {
  const s=structuredClone(snapshot), moves=[]
  let stop=false
  const end=play(s,style,null,s=>{
    if(stop || moves.length>=12) return
    const relationNow=relation(s,0,target), f=fleetOf(s,team)
    if(!f || s.worlds[world].owner!==target || s.turn>snapshot.turn+3) {
      stop=true
      return
    }
    let a
    if(relationNow.status!=='war') {
      const option=relationNow.status==='trade'?'endTrade':'war'
      if(tradeReason(s,0,target,option)) return
      a={type:'diplomacy',other:target,option}
    } else if(!flight(s,f,world).reason) a={type:'jump',fleet:team,world}
    if(a) moves.push({turn:s.turn,...a})
    return a
  })
  return {end,moves}
}

let any=0,seen=0,decision=0,networkActive=0,opportunity=0,coexist=0
const cases=[]
for(const run of runs) {
  const {seed,style,winner,reason,end}=run
  const s=createCampaign({seed,leader:policies[style][0],level:'standard'})
  const states=[]
  let alerted=false,both=false
  const result=play(s,style,s=>{
    const near=s.factions.slice(1).filter(f=>!f.eliminated && stats(s,f.id).capitals>=2 && relation(s,0,f.id).met)
    if(near.length) {
      alerted=true
      decision++
      const net=priorityNetwork(s)
      if(net) {networkActive++; both=true}
    }
    if(reason!=='Dominion' || !winner) return
    if(stats(s,winner).capitals>=2) states.push(JSON.parse(JSON.stringify(s)))
  })
  assert.equal(end,result.turn)
  assert.equal(winner,result.winner)
  if(alerted) opportunity++
  if(both) coexist++
  if(reason!=='Dominion'||!winner) continue
  const met=states.filter(t=>relation(t,0,winner).met)
  any+=Number(states.length>0)
  seen+=Number(met.length>0)
  if(seed==='3' && style==='voyage') save('beforeDominion',states.at(-1))
  const row={seed,style,winner,end,first:states[0]?.turn,met:met[0]?.turn,
    last:states.at(-1)?.turn,finalProgress:run.ourProgress,choices:0}
  for(const t of met.reverse()) {
    const sites=owned(t,winner).filter(w=>w.home!==-1 && known(t,w.id))
    if(sites.length>=2) row.twoKnown=t.turn
    if(!sites.length || row.winning) continue
    for(const f of navy(t).filter(isArmed)) for(const w of sites) {
      if(!flight(t,f,w.id).course?.length || row.winning) continue
      const {end:ending,moves}=tryAttack(t,winner,style,f.id,w.id)
      if(!moves.some(m=>m.type==='jump')) continue
      row.choices++
      const info={at:t.turn,destination:w.name,owner:FACTIONS[winner].short,fleet:f.name,ending,moves}
      if(ending.turn>end && !row.delayed) row.delayed=info
      if(!ending.winner) {
        row.winning=info
        save('win-'+style+'-'+seed,t)
      }
    }
  }
  cases.push(row)
}
const totals={losses:cases.length,hadTwo:any,met:seen,bothKnown:cases.filter(r=>r.twoKnown).length,
  atLeastTwoTurns:cases.filter(r=>r.met && r.end-r.met>=2).length,
  activeProgress:cases.filter(r=>r.finalProgress>0).length,
  decision,networkActive,opportunity,coexist,flipped:cases.filter(r=>r.winning).length,delayed:cases.filter(r=>r.delayed).length}
writeFileSync(local('capitals.json'),JSON.stringify({totals,cases},null,2)+'\n')
console.log(totals)
console.log(cases.filter(r=>r.winning).map(r=>[r.seed,r.style,r.winning]))

// Retain a short report. All per-run decisions stay alongside the generated saves.
const {build,variants,swapped}=JSON.parse(readFileSync(local('summary.json')))
const ranks=Object.entries(variants).map(([threshold,{all:t,byPolicy}])=>({
  threshold:Number(threshold),promoted:t.promo,byT10:t.promoByT10,median:t.medianPromo,
  fourTurnsLeft:t.promo4TurnsLeft,earlyOffensive:byPolicy.push.promo,changedWinner:t.changedWinner,
}))
const openings=Object.fromEntries(Object.entries(swapped).map(([style,v])=>[style,
  {changedWinner:v.changedWinner,gains:v.gains,losses:v.losses}]))
const counter=cases.find(r=>r.style==='voyage' && r.seed==='3')
const statsReport={build,seeds:runs.filter(r=>r.style==='invest').map(r=>r.seed),baseline:variants[28].all,
  capitals:totals,example:counter?.winning,ranks,openings,
  academy:swapped.invest.pairs.filter(p=>['ASTERION','ODYSSEY'].includes(p.seed))}
writeFileSync(local('results.json'),JSON.stringify(statsReport,null,2)+'\n')
