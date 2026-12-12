import assert from 'node:assert/strict'
import {read,engine} from './engine.mjs'
const g=await engine(process.argv[2])
const pilot=()=>g.createCampaign({seed:'ASTERION',leader:0,level:'standard'})
let missed=[]
globalThis.audit={before(){},after(){},unpaid(id,ship){if(!id)missed.push(ship.name)}}
function assign(s,plan,id=0){
 const before=structuredClone(s.factions)
 const r=g.perform(s,{type:'jobs',world:id,plan})
 assert.equal(r.ok,true)
 assert.deepEqual(s.factions,before)
}
function advance(s){
 assert(g.endTurn(s))
 while(s.pending||s.report){
   if(s.pending)g.autoConflict(s)
   if(s.report)g.dismissReport(s)
 }
}
function observe(s){
 const w=s.worlds[0],y=g.forecast(s)
 return {jobs:g.jobsFor(w),...g.output(s,w),net:y.net}
}
const s=pilot(),opening={}
for(const focus of Object.keys(g.FOCUS).filter(k=>k!=='manual')){
 assign(s,{focus})
 opening[focus]={...observe(s),frigate:g.blueprint(s,s.worlds[0],'frigate').turns}
}
assert.deepEqual(opening.balanced,opening.science)
assert.equal(opening.work.frigate,1)
assert.equal(opening.balanced.frigate,2)
const repeated=pilot()
assign(repeated,{focus:'balanced'})
for(let i=0;i<20;i++)assign(s,{focus:i%2?'balanced':'credits'})
advance(s)
advance(repeated)
assert.deepEqual(s,repeated)
const witness={}
for(const plan of [{focus:'balanced'},{focus:'credits'},g.manualPlan({grower:0,miner:0,engineer:0,researcher:1,broker:0})]){
 missed=[]
 const t=g.assertCampaign(JSON.parse(read('../economy/crew.json')))
 assign(t,plan)
 const before=observe(t)
 advance(t)
 g.assertCampaign(t)
 witness[plan.focus]={...before,nextTurn:t.turn,nextCash:t.factions[0].credits,retired:missed}
}
assert.deepEqual(witness.balanced.retired,['Peregrine'])
assert.deepEqual(witness.credits.retired,[])
assert.equal(witness.credits.nextCash,3)
assert.equal(witness.manual.nextCash,1)
assert.equal(witness.manual.science,witness.balanced.science)
// A captured beacon before Living domes. Only the natural 24 growth is doubled.
const b=pilot(),w=b.worlds[0],f=b.factions[0]
w.pop=5
w.buildings.push('beacon')
f.science=100
w.growth=10
assign(b,{focus:'growth'})
assert(g.perform(b,{type:'build',world:0,key:'market',replace:'beacon'}).ok)
w.project.remaining=1
assert(g.perform(b,{type:'research',key:'bios'}).ok)
const forecast=g.forecast(b)
advance(b)
assert.equal(w.growth,94)
assert.equal(w.pop,5)
assert.equal(forecast.nextBeacons,0)
assert.equal(g.stats(b).beacons,forecast.nextBeacons)
console.log(JSON.stringify({opening,witness,bios:{growthAfter:w.growth,beaconsAfter:forecast.nextBeacons}},null,2))
