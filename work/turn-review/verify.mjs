import assert from 'node:assert/strict'
import {readFileSync,writeFileSync} from 'node:fs'
import {gzipSync} from 'node:zlib'
import {initHelm} from './dist/work/helm/helm.js'
import {assertCampaign} from './dist/work/saves/check.js'
import {perform} from './dist/src/campaign/actions.js'
import {autoConflict} from './dist/src/campaign/conflict.js'
import {endTurn,dismissReport,victoryCheck} from './dist/src/campaign/turns.js'
import {navy,stats,relation} from './dist/src/campaign/state.js'
await initHelm()
const here=new URL('.',import.meta.url)
const full=assertCampaign(JSON.parse(readFileSync(new URL('dist/tests/fixtures/dominion.json',here))))
// Apply the same projection to the comparison state after each command.
function cut(s){
 const out=structuredClone(s)
 out.history=out.history.filter(e=>e.turn>=14)
 out.admiral.deeds=out.admiral.deeds.filter(e=>e.turn>=17)
 out.battles=out.battles.filter(b=>b.turn>=17)
 return assertCampaign(out)
}
const start=cut(full)
assert.equal(start.turn,17)
assert.equal(start.battles.length,0)
const raw=JSON.stringify(start)
writeFileSync(new URL('kharos.json',here),raw)
const size=s=>({bytes:Buffer.byteLength(s),gzip:gzipSync(s).length})
const cancel={type:'diplomacy',other:1,option:'endTrade'}
const war={type:'diplomacy',other:1,option:'war'}
const jump={type:'jump',fleet:1,world:14}
const campaigns={
 idle:['end','end','end'],
 late:['end',cancel,'end','end'],
 divert:[cancel,'end','end','end','end'],
 kharos:[cancel,'end',war,jump,jump,'delegate','dismiss','end','end','end'],
}
function execute(s,step) {
 if(step==='end')assert(endTurn(s))
 else if(step==='delegate'){assert(s.pending);autoConflict(s)}
 else if(step==='dismiss'){assert(s.report);dismissReport(s)}
 else {
  const result=perform(s,step)
  assert(result.ok,result.message)
  if(!s.pending)victoryCheck(s)
 }
 assertCampaign(s)
}
function brief(s){
 const team=navy(s).find(f=>f.id===1),foe=navy(s,1).find(f=>f.name==='Cerulean 2')
 return {turn:s.turn,aligned:s.factions[0].alignment,veyr:relation(s,0,1).status,capitals:stats(s,1).capitals,
    firstLight:team&&s.worlds[team.at].name,cerulean:foe&&s.worlds[foe.at].name,kharos:s.worlds[14].owner,lumen:s.worlds[21].owner}
}
const report={source:'e0fab63a231a21953fed74b1533fd4e4094b0f50',fixture:'tests/fixtures/dominion.json',full:size(JSON.stringify(full)),compact:size(raw),cases:{}}
for(const [key,steps] of Object.entries(campaigns)){
 const reference=structuredClone(full),s=JSON.parse(raw),trace=[brief(s)]
 for(const step of steps) {
  assert(!s.victory)
  execute(reference,step)
  execute(s,step)
  assert.deepEqual(cut(reference),s)
  if(step==='end'||step==='dismiss')trace.push(brief(s))
 }
 const won=s.victory?.winner===0&&s.victory.turn<=21
 const bonus=won&&s.worlds[14].owner===0
 assert.equal(won,key==='kharos'||key==='divert')
 assert.equal(bonus,key==='kharos')
 assert.deepEqual(s.victory,won?{turn:21,winner:0,reason:'Alignment'}:{turn:19,winner:1,reason:'Dominion'})
 report.cases[key]={steps,trace,victory:s.victory,bonus,missions:s.battles.map(b=>({site:b.name,won:b.ourVictory,captured:b.captured,turn:b.turn,survivors:b.ships.filter(u=>u.owner===0&&u.hp>0).map(u=>u.name)}))}
 console.log(key,s.victory,bonus)
}
console.log(report.full,report.compact)
writeFileSync(new URL('evidence.json',here),JSON.stringify(report,null,2)+'\n')
