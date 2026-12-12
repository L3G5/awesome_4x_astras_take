// Locate actual end-turn chains and terminal captures without editing a save.
import {load,copy,campaign,fingerprints,hash} from './core.mjs'
import assert from 'node:assert/strict'
const a=await load()
const cases={}
function sequence(s,roundTrip) {
  const start=s.turn, steps=[]
  while(s.pending) {
    const p=copy(s.pending)
    a.assertCampaign(s)
    assert.equal(s.turn,start)
    assert.equal(a.endTurn(s),false)
    assert(!a.perform(s,{type:'research',key:'bios'}).ok)
    const order=s.factions[p.attacker].orders
    const r=a.autoConflict(s)
    assert.equal(s.factions[p.attacker].orders,order)
    assert(!s.pending&&s.report===r)
    a.assertCampaign(s)
    assert.equal(a.endTurn(s),false)
    if(roundTrip)s=copy(s)
    a.dismissReport(s)
    if(roundTrip)s=copy(s)
    steps.push({world:p.world,attacker:p.attacker,seed:p.seed,order,captured:r.captured,winner:r.winner})
    assert(steps.length<30)
  }
  a.assertCampaign(s)
  if(s.victory){
    assert.equal(s.phase,'over')
    assert.equal(s.turn,start)
    assert.equal(a.endTurn(s),false)
  }else assert.equal(s.phase,'player')
  const before=JSON.stringify(s)
  a.dismissReport(s)
  assert.equal(JSON.stringify(s),before)
  return {steps,turn:s.turn,victory:s.victory,state:hash(before)}
}
for(let i=1;i<=10&&Object.keys(cases).length<3;i++)for(const style of ['push','auto','march'])for(const level of ['standard','calm','fierce']) {
  if(Object.keys(cases).length===3)break
  const params={style,level,seed:'SWELL-'+i}
  campaign(a,params,s=>{
    if(s.phase==='player'&&cases.playerVictory)return
    if(s.phase==='rivals'&&cases.chain&&cases.rivalVictory)return
    const record=sequence(copy(s),false)
    const mode=record.victory?(s.phase==='player'?'playerVictory':'rivalVictory'):record.steps.length>1?'chain':null
    if(!mode||cases[mode])return
    assert.deepEqual(record,sequence(copy(s),true))
    if(mode==='chain')assert.equal(record.turn,s.turn+1)
    cases[mode]={...params,phase:s.phase,before:s.turn,...record}
  })
}
console.error(Object.keys(cases))
assert.equal(Object.keys(cases).length,3)
console.log(JSON.stringify({source:fingerprints(),cases},null,2))
