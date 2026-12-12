import {load,copy,campaign,fingerprints} from './core.mjs'
import {reach,commandRetreat,samples} from './fixture.mjs'
import {isolate} from './isolate.mjs'
import {visitors} from './visitors.mjs'
import assert from 'node:assert/strict'

const prod=await load()
const live=process.argv.includes('live')||prod.refuge.toString().includes('canLand')
const result={source:fingerprints(),live,tests:[]}
samples.tradeGuest=['SWELL-9','march','calm',15,9]
samples.tradeInvader=['SWELL-4','march','calm',25,3]
function ok(a,s) {
  a.assertCampaign(copy(s))
  prod.assertCampaign(copy(s))
}
const opening=campaign(prod,{style:'invest',seed:'STAND-1',level:'standard'},null,s=>s.turn===9)
async function test(a,files) {
  result.files=files
  // Same state at Orison. Staying neutral means an immediate recall.
  {
    const s=copy(opening)
    assert.equal(a.fleetOf(s,3).at,9)
    assert.equal(s.worlds[9].owner,1)
    const previousBattles=s.battles.length
    assert(a.endTurn(s))
    ok(a,s)
    assert.equal(s.worlds[9].owner,2)
    assert(!s.pending&&!s.report)
    assert.equal(s.battles.length,previousBattles)
    const moved=a.fleetOf(s,3)
    assert.equal(s.worlds[moved.at].owner,0)
    assert.equal(moved.destination,null)
    assert(s.history.some(e=>e.turn===9&&e.text.includes('Wayfarer recalled')))
    result.tests.push({scenario:'Neutral visitor',world:9,returned:moved.at})
  }
  // Declaring war changes the same visitor into a defender.
  {
    const s=copy(opening)
    assert(a.perform(s,{type:'diplomacy',option:'war',other:2}).ok)
    assert(a.endTurn(s))
    ok(a,s)
    assert(s.pending?.manual&&s.pending.defender===1&&s.pending.defend.includes(3))
    const r=commandRetreat(a,s,u=>u.owner===0)
    ok(a,s)
    assert(r.captured&&r.falls.length===1)
    const dest=r.falls[0].id
    assert.equal(a.fleetOf(s,3).at,dest)
    assert.equal(s.worlds[dest].owner,0)
    assert.equal(a.fleetOf(s,3).moves,0)
    assert(!s.history.some(e=>e.turn===9&&e.text.includes('Wayfarer recalled')))
    result.tests.push({scenario:'Active defender',world:9,returned:dest})
  }
  for(const [key,id] of [['closedEnd',6],['tradeGuest',12],['tradeInvader',10]]) {
    const s=reach(prod,key)
    const before=copy(a.fleetOf(s,id))
    const p=copy(s.pending)
    const status=a.relation(s,p.attacker,before.owner).status
    assert(!p.attack.includes(id)&&!p.defend.includes(id))
    const r=a.autoConflict(s)
    ok(a,s)
    assert(r.captured)
    const after=a.fleetOf(s,id)
    assert.deepEqual(after.ships,before.ships)
    assert(!r.ships.some(u=>u.fleet===id))
    if(key==='closedEnd') {
      assert.equal(status,'peace')
      assert.equal(s.worlds[after.at].owner,before.owner)
      assert.equal(after.moves,0)
      assert.equal(after.destination,null)
    }else{
      assert.equal(status,'trade')
      assert.deepEqual(after,before)
    }
    result.tests.push({scenario:key,flag:before.owner,world:p.world,at:after.at,status})
    const loaded=copy(s)
    a.dismissReport(s);a.dismissReport(loaded)
    assert.deepEqual(s,loaded)
    ok(a,s)
  }
  // Original departure had become a foreign colony while the fleet was there.
  {
    const s=reach(prod,'closedStart')
    const p=copy(s.pending)
    assert.equal(p.from,24)
    assert.equal(a.relation(s,0,s.worlds[p.from].owner).status,'peace')
    const predicted=a.refuge(s,0,p.from)
    assert.notEqual(predicted,p.from)
    assert.equal(s.worlds[predicted].owner,0)
    const r=commandRetreat(a,s)
    ok(a,s)
    assert.deepEqual(r.falls,[{id:predicted,count:3}])
    assert.equal(a.fleetOf(s,p.lead).at,predicted)
    assert.equal(a.fleetOf(s,p.lead).moves,0)
    result.tests.push({scenario:'Closed departure',origin:p.from,returned:predicted})
  }
  {
    const s=reach(prod,'stranded')
    assert.equal(a.refuge(s,0),null)
    const r=commandRetreat(a,s)
    ok(a,s)
    assert(!r.falls.length&&r.ships.some(u=>u.stranded))
    result.tests.push({scenario:'No refuge',returns:r.falls})
  }
  console.error(result.tests.length,'border and fallback cases passed')
}
if(live)await test(prod,result.source)
else await isolate(visitors('conquest'),test,'visitor.patch')
console.log(JSON.stringify(result,null,2))
