import assert from 'node:assert/strict'
import {privateBuild} from './private.mjs'
import {load,run} from './lab.mjs'

const g=await privateBuild('check')
const command=p=>({type:'passage',from:p.from,to:p.to})
const clone=s=>JSON.parse(JSON.stringify(s))
const denied=(s,p,actor=0)=>{
  const before=structuredClone(s)
  assert.equal(g.perform(s,command(p),actor).ok,false)
  assert.deepEqual(s,before)
}
let snapshots=0,links=0,trade=0,flights=0,resumed=0
for(const prefix of ['SURF','ECHO']) {
  const trial=load('passage-'+prefix)
  assert.equal(trial.build,g.digest)
  for(const r of trial.rows.filter(r=>r.offered)) {
    const original=load(['passage',prefix,r.style,r.seed.split('-')[1]].join('-'))
    g.assertCampaign(original)
    const old=structuredClone(original)
    const proposals=g.offers(original)
    assert.deepEqual(original,old)
    assert.deepEqual(proposals,r.choices.map(({from,to,distance,other})=>({from,to,distance,other})))
    assert(proposals.every((p,i)=>!i||proposals[i-1].distance>=p.distance))
    // A preview cannot depend on unobserved fleets.
    const fog=clone(original)
    fog.fleets=fog.fleets.filter(f=>g.sensor(fog,f.at,0))
    assert.deepEqual(g.offers(fog),proposals)
    const p=proposals[0]
    denied(original,{from:p.to,to:p.to})
    denied(original,p,1)
    for(const turn of [5,6,10,13]) denied({...original,turn},p)
    const empty=clone(original)
    empty.factions[0].orders=0
    denied(empty,p)
    snapshots++
    for(const offer of proposals) {
      const {from,to,other,distance}=offer
      const s=clone(original),yard=s.worlds[to],site=s.worlds[from]
      assert.equal(yard.owner,0)
      assert(yard.buildings.includes('yard'))
      assert(g.surveyed(s,from))
      assert(distance>=3)
      assert.equal(g.path(s,from,to,0,n=>g.known(s,n)).length,distance)
      const stolen=clone(original)
      stolen.worlds[from].owner=other===1?2:1
      denied(stolen,offer)
      const action=command(offer)
      assert(g.perform(s,action).ok)
      assert.deepEqual(s.fleets,old.fleets)
      assert.deepEqual(s.admiral,old.admiral)
      assert.deepEqual(s.factions[0],{...old.factions[0],orders:old.factions[0].orders-1})
      assert.deepEqual(s.worlds[from].heritage,{...old.worlds[from].heritage,link:to})
      assert.deepEqual(s.lanes,[...old.lanes,[from,to]])
      for (const f of s.factions) {
        assert.deepEqual(f.surveyed,old.factions[f.id].surveyed)
        if (f.eliminated) continue
        if(g.surveyed(s,from,f.id)) assert(g.known(s,to,f.id))
        if(g.surveyed(s,to,f.id)) assert(g.known(s,from,f.id))
        assert.equal(g.foldPrice({...s,turn:13},to,from,f.id),0)
        assert.deepEqual(g.path(s,to,from,f.id),[from])
      }
      assert.deepEqual(g.offers(s),[])
      denied(s,offer)
      const reloaded=clone(s)
      g.assertCampaign(reloaded)
      assert.deepEqual(g.offers({...reloaded,turn:17}),[])
      // Reapplying after a whole-state undo must give the same result.
      const redo=clone(old)
      assert(g.perform(redo,action).ok)
      assert.deepEqual(redo,s)
      links++
      if(other && site.owner===other) {
        const close={type:'diplomacy',other,option:'endTrade'}
        const closed=clone(old)
        assert(g.perform(closed,close).ok)
        denied(closed,offer)
        const expiry=clone(s)
        assert(g.perform(expiry,close).ok)
        assert(g.pathsFrom(expiry,from).includes(to))
        assert(g.tradeReason(expiry,0,other,'war').includes('Truce'))
        const f=g.navy(s).find(f=>f.at===to)
        if(f) {
          const preview=g.flight(s,f,from)
          assert.equal(preview.cost,0)
          assert.equal(preview.reason,'')
          assert.equal(g.flight(expiry,g.fleetOf(expiry,f.id),from).reason,'Closed border')
          const jump=clone(s)
          assert(g.perform(jump,{type:'jump',fleet:f.id,world:from}).ok)
          assert.equal(g.fleetOf(jump,f.id).moves,f.moves-1)
          assert.equal(g.fleetOf(jump,f.id).at,from)
          assert.equal(jump.factions[0].orders,s.factions[0].orders-1)
          flights++
        }
        trade++
      }
      if(offer===p) {
        const end=run(g,reloaded,r.style)
        assert.deepEqual({turn:end.turn,winner:end.winner,reason:end.reason,battles:end.battles.length},r.choices[0].result)
        resumed++
      }
    }
    assert.deepEqual(original,old)
  }
}
assert(links && flights && resumed)
console.log({snapshots,links,trade,flights,resumed})
