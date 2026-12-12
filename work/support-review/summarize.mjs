import {read,here} from './harness.mjs'
import {summarize} from './trials.mjs'
import {writeFileSync} from 'node:fs'
const raw=(tag,style)=>JSON.parse(read('dist/'+tag+'-'+style+'.json'))
const summary=[]
function report(test,level,variant,tag,styles){
 for(const strategy of styles.split(',')){
  const records=tag.split('+').flatMap(part=>raw(part,strategy))
  summary.push({test,level,variant,strategy,...summarize(records)})
 }
}
report('opening','standard','stock','thrust','plain,industry,assist,select,pair')
report('opening','standard','stock','quiet','invest,voyage,escorted')
report('opening','standard','stock','controls','groupBalanced,convoyBalanced,waitAll')
report('opening','standard','stock','muster','wait')
report('paired','standard','stock','muster+holdout','group,convoy')
report('paired','standard','stock','controls+holdout','groupBare,convoyBare')
report('paired','fierce','stock','fierce','group,groupBare,convoy,convoyBare')
for(const m of ['war','visible'])report('response','standard',m,m+'+'+m+'Hold','group,groupBare,convoy,industry,escorted,invest')
for(const [m,tag] of [['stock','admStock'],['escort','admMuster'],['proposal','exactOnce'],['earlyWork','admJobs'],['both','admBoth'],['sensors','admVisible'],['war','admWar'],['threshold48','admRecover'],['threshold42','admLoss']]){
 report('initial','fierce',m,tag,'group,convoy,industry,escorted,invest')
}
for(const [m,tag] of [['stock','finalStock'],['escort','finalMuster'],['proposal','finalOnce'],['threshold48','finalRecover'],['escortAndJobs','finalGuard']]){
 report('fresh','fierce',m,tag,'group,groupBare,convoy,industry,waitAll,escorted,invest')
}
for(const [m,tag] of [['stock','admStock+finalStock'],['proposal','exactOnce+finalOnce']]){
 report('all','fierce',m,tag,'group,convoy,industry,escorted,invest')
}
writeFileSync(new URL('campaigns.csv',here),[Object.keys(summary[0]),...summary.map(r=>Object.values(r))].map(line=>line.join(',')).join('\n')+'\n')
console.table(summary.filter(row=>row.test==='all'))
