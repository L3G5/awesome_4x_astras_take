// Run with node work/voyage-review/review.mjs from the project root.
import assert from 'node:assert/strict'
import {initHelm} from '../helm/helm.js'
import {assertCampaign} from '../saves/check.js'
import {order} from '../balance/style.mjs'
import {createCampaign,navy,stars} from '../../src/campaign/state.js'
import {perform} from '../../src/campaign/actions.js'
import {autoConflict,vessel} from '../../src/campaign/conflict.js'
import {dismissReport,endTurn,victoryCheck} from '../../src/campaign/turns.js'
import {voyageStatus,candidates} from '../../src/campaign/voyages.js'
import {writeFileSync} from 'node:fs'
import {gzipSync} from 'node:zlib'
import {closingLine} from '../../src/campaign/voyages.js'
import {distinction} from './memory.mjs'

await initHelm()
const save=s=>assertCampaign(JSON.parse(JSON.stringify(s)))
const hull=(s,id)=>navy(s).flatMap(f=>f.ships).find(u=>u.uid===id)
function resolve(s) {
  while(s.pending){
    autoConflict(s)
    dismissReport(s)
  }
}
function play(s,a) {
  const r=perform(s,a)
  assert.ok(r.ok,r.message)
  if(!s.pending)victoryCheck(s)
  resolve(s)
}
const base=createCampaign()
play(base,{type:'jump',fleet:1,world:3})
play(base,{type:'promise',choice:0})
console.table(candidates(base).map(({id,name,detail})=>({name,detail,service:distinction(hull(base,id))})))

function firstSkill(key) {
  const s=save(base)
  play(s,{type:'appoint',target:2})
  assert.equal(hull(s,2).hp,10)
  play(s,{type:'jump',fleet:2,world:1})
  play(s,{type:'settle',fleet:2,charter:'learning'})
  play(s,{type:'rank',key})
  play(s,{type:'jump',fleet:3,world:1})
  assert.ok(endTurn(s))
  play(s,{type:'jump',fleet:3,world:6})
  return {hp:hull(s,2).hp,alloy:s.factions[0].ore}
}
const medic=firstSkill('medic'), scans=firstSkill('prospect')
assert.equal(medic.hp-scans.hp,12)
assert.equal(scans.alloy-medic.alloy,8)
console.log('Daybreak and Concord supplies on turn 2',{medic,scans})

function branch(id) {
  const s=save(base)
  play(s,{type:'appoint',target:id})
  let checked=false
  for(let step=0;step<700 && !s.victory;step++){
    const action=order(s,'push')
    if(action)play(s,action)
    else {assert.ok(endTurn(s));resolve(s)}
    if(!checked && s.turn===13 && id===2){
      const reports=s.battles.filter(r=>r.ships.some(u=>u.uid===id && u.hp))
      const daybreak=hull(s,id)
      console.log('Daybreak by turn 13',reports.map(r=>[r.name,r.ships.find(u=>u.uid===id).damage]),daybreak)
      assert.equal(reports.length,5)
      assert.equal(daybreak.veterancy,4)
      assert.equal(stars(daybreak),1)
      checked=true
    }
  }
  if(id===2)assert.ok(checked)
  assert.ok(s.victory)
  return save(s)
}
const endings=[1,2,3].map(branch)
if(process.argv.includes('--save-endings')) {
  writeFileSync(new URL('./endings.json.gz',import.meta.url),gzipSync(JSON.stringify(endings)))
}
for(const s of endings) {
  const {v,lost}=voyageStatus(s)
  console.log(v.name,s.victory,{lost,events:v.events,postedReports:s.battles.filter(b=>b.ships.some(u=>u.post)).length},closingLine(s))
}
assert.equal(hull(endings[0],1).hp,106)
assert.equal(endings[0].battles[0].ships.find(u=>u.uid===1).kills,3)
assert.equal(endings[1].battles.some(r=>r.ships.some(u=>u.uid===2)),false)
assert.deepEqual(endings.map(s=>s.victory.winner),[0,3,0])
assert.match(closingLine(endings[0]),/Kharos, Peregrine had 106 hull/)
assert.match(closingLine(endings[1]),/burning for Daybreak/)
assert.match(closingLine(endings[2]),/burning for Sparrow/)

// A veteran can receive Tess's post on the same turn as recruitment.
const tess=createCampaign({seed:'15',leader:2})
play(tess,{type:'promise',choice:0})
for(const world of [1,6])play(tess,{type:'jump',fleet:3,world})
const charts=save(tess)
play(charts,{type:'discover',world:6,choice:1})
play(tess,{type:'discover',world:6,choice:0})
assert.equal(charts.factions[0].science-tess.factions[0].science,18)
assert.equal(charts.factions[0].surveyed.length,4)
assert.equal(charts.factions[0].known.length,13)
const crew=navy(tess).at(-1).ships[0]
assert.equal(stars(crew),1)
assert.equal(tess.battles.length,0)
const before=vessel(tess,0,crew)
play(tess,{type:'jump',fleet:1,world:3})
play(tess,{type:'appoint',target:crew.uid})
const after=vessel(tess,0,crew)
assert.equal(after.speed,before.speed*1.3)
assert.equal(after.maxShield,before.maxShield+25)
console.log('Corvus',crew,save(tess).admiral.voyage,after.speed,after.maxShield)
