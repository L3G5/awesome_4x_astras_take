import {test} from 'node:test'
import assert from 'node:assert/strict'
import {engine,jump,study,settle,build,jobs,merge,detach,write} from './harness.mjs'
const g=await engine()
const rate=s=>[s.factions[0].credits,s.factions[0].ore,s.factions[0].science,s.admiral.xp,s.factions[0].marks]
const remain=s=>[s.factions[0].orders,...g.navy(s).map(t=>t.moves)]
const checks={}
await test('Scouting and withdrawing spends movement each time. Survey rewards only apply once.',()=>{
 const s=g.fresh('ASTERION',2)
 for(let i=1;i<=2;i++){
   g.step(s,jump(3,3))
   assert(g.withdraw(s))
   assert.deepEqual(rate(s),[110,90,10,1,0])
   assert.deepEqual(remain(s),[4-i,1,1,2-i])
   assert.equal(g.fleetOf(s,3).at,0)
 }
 assert(!g.perform(s,jump(3,3)).ok)
 g.step(s,jump(1,3))
 assert(!g.sendSupport(s,[3]))
 assert(g.sendSupport(s,[2]))
 const loaded=g.reload(s)
 assert(!g.sendSupport(loaded,[2]))
 assert(g.withdraw(loaded))
 assert.deepEqual(remain(loaded),[0,0,0,0])
 assert.deepEqual(rate(loaded),[110,90,10,1,0])
 assert.equal(loaded.worlds[3].vault,true)
 checks.scout={rate:rate(loaded),remaining:remain(loaded)}
})
await test('Detaching, merging, and supporting cannot refill movement',()=>{
 const s=g.fresh()
 g.issue(s,jump(1,2))
 const escort=g.step(s,detach(1,1)).fleet
 assert.equal(g.fleetOf(s,escort).moves,0)
 g.issue(s,jump(3,2))
 assert.equal(g.fleetOf(s,3).moves,1)
 g.issue(s,merge(3,escort))
 assert.equal(g.fleetOf(s,3).moves,0)
 g.reload(s)
})
await test('A captured cache does not refresh after withdrawal, revisiting, or changing jobs',()=>{
 const s=g.fresh('ASTERION',2)
 g.step(s,study('bios'))
 g.step(s,jump(1,3))
 assert(g.sendSupport(s,[2,3]))
 g.resolve(s)
 assert.deepEqual(rate(s),[140,125,10,3,1])
 assert.equal(g.perform(s,settle()).ok,false)
 assert.equal(g.settleReason(s,s.worlds[3]),'Requires Living domes')
 while(s.turn<5)g.advance(s)
 assert(g.tideOpen(s))
 const first=rate(s)
 for(let i=0;i<2;i++){
  g.step(s,jump(3,28))
  assert(g.withdraw(s))
  assert.deepEqual(rate(s),[first[0],first[1],first[2]+10,first[3]+1,1])
 }
 assert(g.perform(s,settle()).ok)
 const now=rate(s)
 for(const k of ['credits','science','growth','work'])g.step(s,jobs(3,k))
 assert.deepEqual(rate(s),now)
 assert.equal(s.worlds[28].vault,true)
 assert.equal(s.worlds[3].owner,0)
 g.advance(s)
 const before=rate(s)
 g.issue(s,jump(3,0))
 g.issue(s,jump(3,3))
 assert.deepEqual(rate(s),before)
 assert.equal(s.worlds[3].vault,false)
 g.reload(s)
 checks.vault={after:rate(s),turn:s.turn,gate:s.worlds[3].owner}
})
await test('Tactical retreat makes all returning ships spend the rest of their turn',()=>{
 const s=g.fresh()
 g.step(s,jump(1,3))
 assert(g.sendSupport(s,[2,3]))
 const config=g.encounter(s),sim=g.recordBattle(config)
 sim.order(sim.ships.filter(u=>!u.side).map(u=>u.id),'retreat')
 sim.step(config.duration)
 const r=g.settleConflict(s,config,sim)
 assert.equal(r.winner,1)
 assert.equal(r.ships.filter(u=>!u.side&&u.escaped).length,6)
 assert.deepEqual(remain(s),[1,0,0,0])
 assert.deepEqual(rate(s),[110,90,0,1,0])
 g.dismissReport(s)
 for(const team of g.navy(s))assert.equal(team.at,0)
 assert(!g.perform(s,jump(1,3)).ok)
 g.reload(s)
})
await test('Idris pays the low-tide fare on both fleets even after backing out',()=>{
 const s=g.fresh('ASTERION',1),f=s.factions[0]
 for(const c of [jump(2,1),settle(2,'learning'),study('bios'),jump(1,3)])g.step(s,c)
 assert(g.sendSupport(s,[3]))
 g.resolve(s)
 while(s.turn<10){
   for(const w of g.owned(s)){
     if(!g.blueprint(s,w,'lab').reason)g.issue(s,build('lab',w.id))
     if(w.staff?.focus!=='science')g.issue(s,jobs(w.id,'science'))
   }
   const tech=['forge','slip'].find(t=>!f.tech.includes(t))
   if(!f.research&&tech)g.issue(s,study(tech))
   g.advance(s)
 }
 assert(!g.tideOpen(s)&&f.tech.includes('slip'))
 const credits=f.credits,orders=f.orders
 g.step(s,jump(1,28))
 assert.equal(g.supportOptions(s).fee,10)
 assert(g.sendSupport(s,[3]))
 const after=g.reload(s)
 assert(g.withdraw(after))
 assert.equal(after.factions[0].credits,credits-20)
 assert.equal(after.factions[0].orders,orders-2)
 assert.equal(g.fleetOf(after,1).at,3)
 assert.equal(g.fleetOf(after,3).at,3)
 assert.equal(after.worlds[28].vault,true)
 checks.fold={turn:s.turn,before:credits,after:after.factions[0].credits,orders:after.factions[0].orders}
})
await test('A refugee signal can exceed normal growth once. It cannot also yield an ark.',()=>{
 const s=g.fresh('BELLS-13')
 for(const c of [jobs(0,'growth'),study('bios'),jump(3,1),jump(3,6)])g.issue(s,c)
 for(let t=1;t<7;t++)g.advance(s)
 const w=s.worlds[0],cmd={type:'discover',world:6,choice:0}
 assert.equal(w.pop,8)
 const before=g.output(s,w)
 g.issue(s,cmd)
 assert.equal(w.pop,10)
 assert.equal(g.output(s,w).growth,0)
 assert(!g.perform(s,cmd).ok)
 assert(!g.perform(s,{...cmd,choice:1}).ok)
 g.reload(s)
 checks.rescue={turn:s.turn,before,after:g.output(s,w),pop:w.pop}
})
write('checks.json',checks)
