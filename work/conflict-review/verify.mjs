import {load,copy,campaign,hash,fingerprints} from './core.mjs'
import {reach,commandRetreat,samples} from './fixture.mjs'
import {isolate} from './isolate.mjs'
import {outcomes} from './draft.mjs'
import assert from 'node:assert/strict'

const prod=await load()
const deployed=process.argv.includes('live')||typeof prod.captureText==='function'
const key=s=>hash(JSON.stringify(s))
const evidence={source:fingerprints(),deployed,samples:{},checks:0}
function verifyReplay(a,r) {
  const replay=a.playback(copy(r))
  replay.seek(replay.ticks)
  assert.equal(replay.sim.winner,r.winner)
  assert.equal(replay.sim.reason,r.reason)
  for(const ship of replay.sim.ships) {
    const persisted=r.ships[ship.id]
    assert.equal(ship.kills,persisted.kills)
    if(!persisted.stranded) assert.equal(Math.max(0,Math.ceil(ship.hp)),persisted.hp)
  }
}
function escort(a,turn) {
  const s=campaign(a,{style:'quiet',level:'standard',seed:'STAND-2'},null,s=>s.turn===turn)
  const deal=(option,other)=>({type:'diplomacy',option,other})
  const hop=world=>({type:'jump',world,fleet:3})
  const actions=turn===12?[deal('war',2),hop(16),hop(16)]:
    [deal('aid',3),deal('trade',3),deal('war',1),hop(23),hop(23)]
  for(const act of actions)assert(a.perform(s,act).ok)
  assert(a.endTurn(s))
  while(s.pending && !(s.pending.invasion && s.pending.attacker && s.pending.defender)){
    a.autoConflict(s)
    a.dismissReport(s)
  }
  assert(s.pending)
  return s
}
function warden(a){
  const s=a.createCampaign({seed:'SPAR-11',leader:1,level:'standard'})
  assert(a.perform(s,{type:'detach',fleet:1,uids:[1]}).ok)
  assert(a.perform(s,{type:'jump',fleet:1,world:3}).ok)
  return s
}
function check(a,name,s,retreat=false) {
  const before=copy(s)
  const pending=copy(s.pending),w=s.worlds[pending.world]
  const build=a.encounter(s)
  const expected=copy(s)
  a.assertCampaign(s)
  assert.deepEqual(s,before)
  const run=(api,save)=>retreat?commandRetreat(api,save):api.autoConflict(save)
  const old=run(prod,expected)
  const xp=s.admiral.xp
  const r=run(a,s)
  a.assertCampaign(copy(s))
  prod.assertCampaign(copy(s))
  a.assertCampaign(copy(expected))
  verifyReplay(a,r)
  // Same tactical outcomes, before and after the patch.
  assert.deepEqual(r.ships,old.ships)
  assert.deepEqual(r.falls,old.falls)
  assert.deepEqual(r.replay,old.replay)
  assert.deepEqual(s.fleets,expected.fleets)
  assert.equal(s.turn,before.turn)
  assert.equal(w.owner,expected.worlds[w.id].owner)
  assert.equal(r.winner,old.winner)
  assert.equal(r.ourVictory,r.winner===0)
  assert.equal(s.admiral.xp-xp,r.winner===0?2:0)
  assert(!s.pending&&s.report&&s.battles[0]===s.report)
  assert.equal(a.endTurn(s),false)
  if(r.winner===-1){
    assert(s.history[0].text.startsWith('Draw at '))
    assert(!r.captured)
    assert.equal(w.owner,before.worlds[w.id].owner)
    assert.equal(r.prize,null)
  }
  const joint=new Set(r.ships.filter(u=>!u.side).map(u=>u.owner)).size>1
  if(joint)assert.equal(a.sideName(r,0),'Coalition')
  const visitor=pending.invasion&&pending.attacker!==0&&pending.defender!==0
  if(visitor){
    const host=a.FACTIONS[pending.defender].short
    assert(build.desc.includes(host))
    assert(!build.desc.includes('your colony'))
    if(r.captured)assert(a.captureText(r).includes(host))
  }
  if(name==='gateDraw') {
    assert(!w.vault)
    assert.equal(a.at(s,w.id).length,0)
    assert.equal(s.factions[0].marks,0)
  }
  const actualLoss=r.ships.filter(u=>!u.owner&&u.fleet&&!u.hp).length
  assert(s.history[0].text.includes('. '+actualLoss+' ship'))
  if(name==='guestRetreat'){
    assert.deepEqual(r.falls,[{id:16,count:1}])
    assert.equal(a.fleetOf(s,3).at,16)
    assert.equal(a.fleetOf(s,3).moves,0)
    assert.equal(s.worlds[16].owner,0)
  }
  if(name==='strandedRetreat'){
    assert(!r.falls.length)
    assert(r.ships.some(u=>u.escaped&&u.stranded&&!u.hp&&u.owner===0))
  }
  const details={turn:s.turn,site:w.name,winner:r.winner,draw:r.winner===-1,captured:r.captured,
    beforeLog:expected.history[0].text,afterLog:s.history[0].text,
    xpBefore:expected.admiral.xp-xp,xpAfter:s.admiral.xp-xp,ownerBefore:before.worlds[w.id].owner,
    ownerAfter:w.owner,falls:r.falls,ships:key(r.ships)}
  if(visitor)Object.assign(details,{description:build.desc,capture:a.captureText(r)})
  // Saving a report, dismissing and resuming should not duplicate an action.
  const saved=copy(s)
  const resume=t=>{
    a.dismissReport(t)
    for(let i=0;t.pending;i++) {
      assert(i<20)
      assert.equal(t.turn,before.turn)
      a.assertCampaign(t)
      a.autoConflict(t)
      a.dismissReport(t)
    }
    a.assertCampaign(t)
    assert.equal(t.phase,t.victory?'over':'player')
    if(!t.victory)assert.equal(t.turn,before.turn+Number(before.phase==='rivals'))
    const once=key(t)
    a.dismissReport(t)
    assert.equal(key(t),once)
  }
  resume(s);resume(saved)
  assert.deepEqual(s,saved)
  details.resumed=s.victory?.reason??'Turn '+s.turn
  if(name==='gateDraw'){
    assert(a.perform(s,{type:'jump',fleet:2,world:3}).ok)
    assert(!s.pending)
  }
  evidence.samples[name]=details
  evidence.checks++
}
async function verify(a,files) {
  evidence.proposed=files
  for(const id of Object.keys(samples)) check(a,id,reach(prod,id))
  check(a,'gateDraw',warden(prod))
  check(a,'guestRetreat',reach(prod,'visitor'),true)
  check(a,'strandedRetreat',reach(prod,'stranded'),true)
  check(a,'jointDefeat',escort(prod,12))
  check(a,'jointWin',escort(prod,20))
  // Extra branch coverage only. No claim that the scripted play reached turn 40.
  const tail=reach(prod,'joint')
  tail.turn=a.FINAL_TURN
  check(a,'lastTurnFixture',tail)
  assert.equal(tail.turn,40)
  assert(tail.victory)
  console.error('Passed',evidence.checks,'campaign, replay and save checks')
}
if(deployed)await verify(prod,fingerprints())
else await isolate(outcomes,verify,'outcomes.patch')
console.log(JSON.stringify(evidence,null,2))
