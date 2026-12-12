import {campaign,copy} from './core.mjs'
import assert from 'node:assert/strict'
export const samples={
  drawHeld:['SWELL-8','invest','fierce',18,3],
  drawStopped:['SWELL-17','auto','standard',16,14],
  joint:['SWELL-12','auto','fierce',21,19],
  visitor:['SWELL-22','march','standard',19,20],
  closedStart:['SWELL-2','march','standard',6,10],
  stranded:['SWELL-2','march','standard',19,0],
  closedEnd:['SWELL-5','quiet','standard',16,2],
}
export function reach(a,id) {
  const [seed,style,level,turn,world]=samples[id]
  const s=campaign(a,{seed,style,level},s=>s.turn===turn&&s.pending.world===world)
  assert.equal(s.pending?.world,world,id)
  a.assertCampaign(s)
  return copy(s)
}
export function commandRetreat(a,s,select=u=>u.owner===0) {
  const config=a.encounter(s)
  const sim=a.recordBattle(config)
  const ids=sim.ships.filter(select).map(u=>u.id)
  assert(ids.length>0)
  assert.equal(sim.order(ids,'retreat'),ids.length)
  sim.resolve()
  return a.settleConflict(s,config,sim)
}
