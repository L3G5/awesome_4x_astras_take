import assert from 'node:assert/strict'
import {stock,play,scenarios} from './trials.mjs'
import {write} from './harness.mjs'
let pick
const g={...stock,sendSupport(s,ids){
  const before=structuredClone(s),accepted=stock.sendSupport(s,ids)
  const count=s.pending.attack.flatMap(id=>stock.fleetOf(s,id).ships).length
  if(accepted&&count>(pick?.count||12))pick={count,before,after:structuredClone(s)}
  return accepted
}}
const r=play(g,'BELLS-11',scenarios.waitAll)
assert.equal(pick.count,18)
const {before,after}=pick
const rebased=g.reload(after),p=after.pending
const loaded=g.autoConflict(rebased),fresh=g.autoConflict(structuredClone(after))
assert.deepEqual(loaded,fresh)
assert.equal(loaded.ships.filter(t=>t.side===0).length,pick.count)
const withdrawn=structuredClone(after)
assert(g.withdraw(withdrawn))
for(const id of p.attack){
 assert.equal(g.fleetOf(withdrawn,id).at,p.from)
 assert.equal(g.fleetOf(withdrawn,id).moves,g.fleetOf(after,id).moves)
}
const blueIds=state=>g.navy(state).flatMap(t=>t.ships.map(u=>u.uid)).sort((a,b)=>a-b)
assert.deepEqual(blueIds(withdrawn),blueIds(before))
assert.equal(withdrawn.factions[0].orders,before.factions[0].orders-p.support.length)
assert.equal(g.supportOptions(after),null)
const solo=g.autoConflict(structuredClone(before))
const brief=a=>({captured:a.captured,winner:a.winner,losses:a.ships.filter(t=>!t.side&&!t.hp).length,foes:a.ships.filter(t=>t.side).length})
const proof={seed:r.seed,turn:before.turn,site:before.worlds[p.world].name,jointActions:r.reinforced,over12:r.big,teams:p.attack.map(id=>g.fleetOf(after,id).ships.length),orders:1+p.support.length,lead:brief(solo),all:brief(loaded),roundtrip:true,returns:true}
write('stress.json',proof)
console.log(proof)
