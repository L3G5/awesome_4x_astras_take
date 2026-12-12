import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {fresh,run,build,jump,research,advance,here,settle,step,reload} from './core.mjs'
import {forecast,stats,owned,navy,slots,output,blueprint,settleReason} from '../../src/campaign/state.js'
import {perform} from '../../src/campaign/actions.js'
import {nextOrder} from '../../src/campaign/rivals.js'

const stranded=()=>reload(JSON.parse(readFileSync(new URL('stranded.json',here))))
const old=process.env.ECONOMY_CONTROL==='1'

await test('A colony still standing means the usual 15 credits and one order',()=>{
 const s=fresh(), f=s.factions[0]
 step(s,jump(2,1))
 const {credits,orders}=f
 f.credits=14
 assert.equal(perform(s,settle()).ok,false)
 assert.equal(f.orders,orders)
 f.credits=credits
 step(s,settle())
 assert.equal(f.credits,credits-15)
 assert.equal(f.orders,orders-1)
 assert.equal(owned(s).length,2)
})

await test('An ark survives loss of the last colony and can found a new one at zero cash',()=>{
 const s=stranded(), f=s.factions[0], w=s.worlds[1]
 assert.equal(owned(s).length,0)
 assert.equal(f.credits,0)
 assert.equal(w.name,'Carina')
 const {orders}=f
 if(old){
   assert.equal(settleReason(s,w),'Requires 15 credits')
   assert.equal(perform(s,settle()).ok,false)
   return
 }
 assert.equal(settleReason(s,w),'')
 step(s,settle())
 assert.equal(f.orders,orders-1)
 assert.equal(f.credits,0)
 assert.equal(owned(s).length,1)
 assert.equal(w.charter,'learning')
 assert(!navy(s).some(t=>t.ships.some(u=>u.type==='colony')))
 reload(s)
 f.credits=15
 const next=s.worlds.find(v=>!v.vault&&!settleReason(s,v))
 f.credits=0
 assert(next)
 assert.equal(settleReason(s,next),'Requires 15 credits')
})

await test('The waiver preserves the order and climate restrictions',()=>{
 const s=stranded(),f=s.factions[0],w=s.worlds[1]
 w.harsh=true
 assert.equal(settleReason(s,w),'Requires Living domes')
 w.harsh=false
 f.orders=0
 assert.equal(perform(s,settle()).ok,false)
 assert.equal(w.owner,-1)
})

await test('The same zero-fee landing is available to a rival ark',()=>{
 const s=fresh(),f=s.factions[1],ark=navy(s,1).find(t=>t.ships.some(u=>u.type==='colony'))
 s.worlds[7].owner=-1
 f.credits=0
 ark.at=8
 s.acting=1
 s.phase='rivals'
 const order=nextOrder(s,1)
 if(old) return assert.notEqual(order?.type,'settle')
 assert.equal(order.type,'settle')
 assert.equal(perform(s,order,1).ok,true)
 assert.equal(f.credits,0)
 assert.equal(s.worlds[8].owner,1)
})

for(const grow of [false,true])await test('Replacement on Solace '+(grow?'when the fourth slot opens':'while all slots stay full'),()=>{
 const s=run(fresh(),grow?[[research('bios'),build('lab')],[],[],[],[]]:[[build('lab')],[],[]])
 const w=s.worlds[0]
 assert.equal(w.buildings.length,slots(s,w))
 step(s,build('market',0,'yard'))
 advance(s)
 advance(s)
 assert.equal(w.project,null)
 assert.equal(slots(s,w),grow?4:3)
 assert(w.buildings.includes('market'))
 assert.equal(w.buildings.includes('yard'),grow&&!old)
 assert.equal(blueprint(s,w,'frigate').reason,grow&&!old?'':'Requires a shipyard')
 reload(s)
})

// Boundary states isolate each way the next turn can change the slot count.
for(const mode of ['full','growth','bios','forge','both'])await test('Third beacon forecast after replacement and '+mode,()=>{
 const s=fresh(), f=s.factions[0], w=s.worlds[0]
 // Captured beacons can exist before the protocol is learned.
 const active=mode==='full'||mode==='growth'
 f.tech=active?['bios','forge','physics','beacon']:['physics']
 if(active)w.buildings.push('lab')
 f.science=200
 if(mode==='bios')f.research='bios'
 if(mode==='forge'||mode==='both'){ f.tech.push('bios'); f.research='forge' }
 for(const i of [1,2])Object.assign(s.worlds[i],{owner:0,pop:2,buildings:['beacon']})
 w.buildings.push('beacon')
 w.pop=5
 w.growth=mode==='bios'?55:mode==='growth'||mode==='both'?90:0
 w.project={key:'market',replace:'beacon',remaining:output(s,w).work+Number(mode==='forge')*3,credits:20,ore:18}
 const before=structuredClone(s),y=forecast(s)
 assert.deepEqual(s,before)
 const keep=!old&&mode!=='full'
 assert.equal(y.nextBeacons,keep?3:2)
 assert.equal(y.payment,keep&&active?25:0)
 advance(s)
 assert.equal(w.project,null)
 assert.equal(y.nextBeacons,stats(s).beacons)
 assert.equal(f.credits,before.factions[0].credits+y.net)
 assert.equal(f.alignment,Number(keep&&active))
})
