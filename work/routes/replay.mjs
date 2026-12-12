import assert from 'node:assert/strict'
import {readFileSync,writeFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {initHelm} from '../helm/helm.js'
import {assertCampaign} from '../saves/check.js'
import {fleetOf, navy, flight, surveyed, sensor} from '../../src/campaign/state.js'
import {perform} from '../../src/campaign/actions.js'
import {autoConflict} from '../../src/campaign/conflict.js'
import {dismissReport,victoryCheck} from '../../src/campaign/turns.js'
import {previewTravel,travelStep} from './travel.js'

const cache=path=>new URL('.cache/'+path,import.meta.url)
const {build,names}=JSON.parse(readFileSync(cache('index.json')))
await initHelm()

const sha=s=>createHash('sha256').update(JSON.stringify(s)).digest('hex')
const same=(a,p)=>a?.type==='jump' && a.fleet===p.fleet && a.world===p.destination
const scripted=(s,a)=>{
  assert(perform(s,a).ok)
  if(!s.pending) victoryCheck(s)
  while(s.pending || s.report) {
    if(s.pending) autoConflict(s)
    if(s.report) dismissReport(s)
  }
}

const examples={}
function keep(key,s,style,plan,extra={}) {
  if(examples[key]) return
  assertCampaign(s)
  const name=id=>s.worlds[id].name
  const f=fleetOf(s,plan.fleet)
  examples[key]={style,seed:s.seed,turn:s.turn,fleet:f.id,name:f.name,from:name(f.at),
    destination:name(f.destination),orders:s.factions[0].orders,via:plan.via.map(name),stop:plan.reason,...extra}
  writeFileSync(cache(key+'.json'),JSON.stringify(s))
}

// Try a click on a disposable copy. Verify every leg at the actual point of departure.
function click(original,plan) {
  const s=structuredClone(original), uid=plan.fleet
  let i=0
  for (;i<plan.via.length;i++) {
    const {action,reason,to}=travelStep(s,plan,i)
    if(!action) return {s,count:i,interrupt:reason}
    const f=fleetOf(s,uid), c=s.factions[0], step=flight(s,f,action.world)
    assert(!step.reason && !step.threat && !step.cost && step.seen)
    assert(sensor(s,to) && surveyed(s,to))
    assert(same(action,plan))
    const result=perform(s,action)
    assert(result.ok && !result.fight && !s.pending && !s.report)
    victoryCheck(s)
    assert.equal(f.at,to)
    assert.equal(f.moves,plan.moves-i-1)
    assert.equal(c.credits,original.factions[0].credits)
    assert.equal(c.orders,plan.orders-i-1)
    assert(c.orders>=plan.reserve)
    assert.equal(s.turn,original.turn)
  }
  return {s,count:i}
}

// Favor the bulk alternative by taking only one leg per plotted fleet. Use
// registry order. Stop the entire group if a new contact or decision appears.
function group(start,plans) {
  const s=structuredClone(start), issued=[]
  for(const original of plans) {
    const p=previewTravel(s,original.fleet)
    if(p.via[0]!==original.via[0] || p.contacts.some(c=>!original.contacts.includes(c))) break
    const {action,to}=travelStep(s,p,0)
    if(!action) break
    const result=perform(s,action)
    assert(result.ok && !result.fight && result.next===to)
    victoryCheck(s)
    issued.push(p)
    if(p.via.length===1 && ['Signal here','Settlement available'].includes(p.reason)) break
  }
  assert(s.factions[0].orders>=1 && start.turn===s.turn)
  return issued
}

const counts=()=>({groupMatched:0, groupPressesSaved:0})
const totals=counts(), policies={}
function replay({style,seed,turns}) {
  const local=policies[style]??=counts()
  function add(key,n=1) {
    for (const bucket of [local,totals]) bucket[key]=(bucket[key]||0)+n
  }
  add('campaigns')
  for(const {state,actions,finish} of turns) {
    add('turns')
    assert.equal(seed,state.seed)
    const plans=navy(state).map(f=>previewTravel(state,f.id)).filter(p=>p.via.length)
    const used=plans.filter(p=>same(actions.find(a=>a.type==='jump' && a.fleet===p.fleet),p))
    add('offeredFleets',plans.length)
    add('followedFleets',used.length)
    if(plans.length) add('turnsWithOffer')
    if(plans.length>=2) {
      add('multiOffer')
      if(used.length<2) add('fewerThanTwoUsed')
      if(used.length===plans.length) add('allUsed')
      const issued=group(state,plans)
      if(issued.length<2) add('groupInterrupted')
      if(issued.some(p=>!used.some(k=>k.fleet===p.fleet))) add('groupChangedChoice')
      if(issued.length>=2 && actions.some((_,i)=>issued.every((p,n)=>same(actions[i+n],p)))) {
        add('groupMatched')
        add('groupPressesSaved',issued.length-1)
      }
      if(!used.length) {
        add('noneUsed')
        keep('diverge',state,style,plans[0],{offered:plans.map(p=>fleetOf(state,p.fleet).name),script:actions.map(a=>a.type)})
      }
    }

    // Replay the baseline once and record each reason a repeated order stays manual.
    const s=structuredClone(state), moved=new Set(), fresh=new Set()
    for(const [i,a] of actions.entries()) {
      if(a.type==='jump') {
        add('jumps')
        const f=fleetOf(s,a.fleet)
        if(f.destination===a.world) {
          add('repeats')
          const p=previewTravel(s,f.id)
          if(p.via.length) {
            add('eligible')
            if(!moved.has(f.id)) {
              fresh.add(i)
              add('eligibleFirstJump')
            }
            if(p.via.length>=2) add('multiForecast')
          } else {
            add('stop · '+p.reason)
            if(p.reason==='Paid fold ahead') keep('paid',s,style,p)
          }
        }
        moved.add(f.id)
      }
      scripted(s,a)
    }
    assert.equal(sha(s),finish)

    // Accept the prototype only if it preserves the exact sequence of commands.
    // A reroute, a build, or any other intervening command requires manual play.
    let assisted=state
    for(let i=0;i<actions.length;) {
      const a=actions[i]
      if(a.type==='jump' && a.world===fleetOf(assisted,a.fleet).destination) {
        const p=previewTravel(assisted,a.fleet)
        if(p.via.length) {
          const result=click(assisted,p)
          assert(result.count>=1)
          if(result.interrupt) {
            add('interrupt · '+result.interrupt)
            if(result.interrupt==='New contact') keep('contact',assisted,style,p,{actual:result.count})
            if(result.interrupt==='Course changed') keep('reroute',assisted,style,p,{actual:result.count})
          }
          if(Array.from({length:result.count},(_,n)=>same(actions[i+n],p)).every(Boolean)) {
            add('presses')
            add('carried',result.count)
            if(result.count>=2) {
              add('multiPresses')
              if(result.count>(p.scanFrom??Infinity)) add('continuedAfterScan')
              const key=fresh.has(i)?'registry':'repeat'
              keep(key,assisted,style,p,{actual:result.count,left:result.s.factions[0].orders})
            }
            if(fresh.has(i)) {
              add('registryPresses')
              add('registryJumps',result.count)
            }
            assisted=result.s
            i+=result.count
            continue
          }
          add('declined')
          keep('pivot',assisted,style,p,{next:actions[i+1]?.type??'end turn'})
        }
      }
      scripted(assisted,a)
      i++
    }
    assert.deepEqual(assisted,s)
    add('identicalTurns')
  }
}
for(const file of names) replay(JSON.parse(gunzipSync(readFileSync(cache(file)))))
const helper=createHash('sha256').update(readFileSync(new URL('travel.js',import.meta.url))).digest('hex').slice(0,16)
const report={build,helper,totals,policies,examples}
writeFileSync(cache('report.json'),JSON.stringify(report,null,2)+'\n')
console.log(JSON.stringify({totals,examples},null,2))
