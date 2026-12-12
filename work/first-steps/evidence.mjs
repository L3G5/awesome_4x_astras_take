import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
const base=new URL('dist/',import.meta.url)
const read=f=>JSON.parse(readFileSync(new URL(f+'.json',base)))
const report={first:read('build-info'),second:read('v08/build-info'),layouts:[],routes:[]}
const load=(id,script,revision='v08/')=>{
 const trial=read(revision+id+'-'+script)
 assert.deepEqual(trial.errors,[],id+' '+script)
 return trial.steps
}
for(const id of ['desktop','phone','wide','small','short']){
 const old=load(id,'speed',''),quick=load(id,'speed')
 const first=load(id,'opening'),trial=load(id,'sample')
 const projects=s=>s.labels.filter(a=>a.startsWith('study/')).map(a=>a.slice(6))
 assert.equal(old.double.turn,3)
 assert.equal(quick.double.turn,2)
 assert.deepEqual(projects(trial.available),['drive','shield','bios','physics'])
 assert.equal(trial.available.scrolling.length,0)
 assert.equal(trial.active.research,'physics')
 assert.equal(read('v08/'+id+'-sample').research,'bios')
 report.layouts.push({id,repeatTurns:[old.double.turn,quick.double.turn],visibleStudies:projects(first.research),researchScroll:first.research.scrolling,
  compactStudies:projects(trial.available),compactScroll:trial.available.scrolling,landingButtons:first.sites.labels.filter(k=>k.startsWith('jump/')),
  settlementActions:first.repeat.labels.filter(k=>k.startsWith('settle/')),encounterScroll:first.engage.scrolling,
  fallbackShown:first.engage.text.includes('Fallback'),mapMisses:first.map.obscured.filter(k=>k.startsWith('world/'))})
}
for(const id of ['desktop','phone','wide']){
 const fight=load(id,'fight'),peace=load(id,'peace'),withdraw=load(id,'follow')
 assert.equal(fight.turn6.turn,6)
 assert.equal(peace.turn6.turn,6)
 assert.equal(fight.return.xp,5)
 assert.match(fight.report.text,/Victory · Seraph/)
 assert.match(fight.posted.text,/Daybreak · Keeper’s shield/)
 assert.equal(peace.thirdColony.colonies.length,3)
 assert.equal(peace.thirdColony.turn,4)
 assert.match(peace.posted.text,/Shipwrights’ quarter/)
 assert.equal(withdraw.back.orders,1)
 assert.match(withdraw.same.text,/No jumps left/)
 report.routes.push({id,
   voyage:{report:fight.report.text.slice(0,172),promotion:fight.return.objective,remaining:fight.return.orders,reward:fight.posted.text.slice(0,158),turn:fight.turn6.turn},
   peaceful:{objective:peace.accepted.objective,coloniesAtTurn4:peace.thirdColony.colonies,reward:peace.posted.text.slice(0,178),turn:peace.turn6.turn},
   withdrawal:{turn:withdraw.same.turn,objective:withdraw.same.objective,remaining:withdraw.same.orders,disabled:withdraw.same.disabled.filter(k=>k.startsWith('jump/')),brief:withdraw.same.brief||withdraw.same.text.match(/.{0,20}No jumps left.{0,20}/)?.[0]}
 })
}
console.log(JSON.stringify(report,null,2))
