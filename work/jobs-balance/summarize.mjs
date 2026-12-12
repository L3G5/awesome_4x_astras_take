import assert from 'node:assert/strict'
import {writeFileSync} from 'node:fs'
import {read,here,hash} from './engine.mjs'
const joins={
 main:['opening','specialist','industrial','late'],
 holdout:['test','testextra','testmore','latehold'],
 main2:['two'],
 holdout2:['alt','altextra']
}
const load=name=>JSON.parse(read('dist/'+name+'.json'))
const table=(name,rows)=>writeFileSync(new URL(name+'.csv',here),[Object.keys(rows[0]),...rows.map(row=>Object.values(row))].map(line=>line.join(',')).join('\n')+'\n')
const sum=(a,f=x=>x)=>a.reduce((v,r)=>v+f(r),0)
const mean=(a,f)=>a.length?+(sum(a,f)/a.length).toFixed(2):''
const groups={},keys=[],profiles=[],curve=[],sample=[],witness=[]
const cols=load('opening').columns
for(const [group,parts] of Object.entries(joins)){
 const profiles={}
 for(const part of parts){
  const data=load(part)
  for(const [k,v] of Object.entries(data.profiles)){
   assert.equal(v.length,data.seeds.length)
   if(!keys.includes(k))keys.push(k)
   profiles[k]=v
   for(const [i,r] of v.entries()){
    if(r.unpaid||r.aiUnpaid)witness.push({group,policy:k,seed:data.seeds[i],unpaid:r.unpaid,rival:r.aiUnpaid})
   }
  }
 }
 groups[group]=profiles
}
for(const key of keys){
 const [mode,style]=key.split('/')
 for(const [model,g1,g2] of [['proposal','main','holdout'],['engineer2','main2','holdout2']]){
   const a=groups[g1][key],b=groups[g2][key]
   if(!a||!b)continue
   const r=a.concat(b)
   const wins=v=>v.filter(t=>!t.winner).length
   const reach=k=>r.filter(t=>t.first[k])
   const timing=k=>mean(reach(k),t=>t.first[k])
   const stats={model,mode,style,n:r.length,main:wins(a),holdout:wins(b),wins:wins(r),avgTurn:mean(r,t=>t.turn),
    alignment:r.filter(t=>!t.winner&&t.reason==='Alignment').length,dominion:r.filter(t=>!t.winner&&t.reason==='Dominion').length,
    firstTech:timing('tech'),thirdWorld:timing('third'),firstSix:timing('six'),firstEight:timing('eight'),protocol:timing('protocol'),
    starts:reach('pay').length,startTurn:timing('pay'),rivalStarts:reach('aiPay').length,rivalStartTurn:timing('aiPay'),
    finishedTree:reach('all').length,treeTurn:timing('all'),unspentTurns:sum(r,t=>t.completedTech),updates:sum(r,t=>t.updates),
    unpaid:sum(r,t=>t.unpaid),rivalUnpaid:sum(r,t=>t.aiUnpaid),low:sum(r,t=>t.low),unfunded:sum(r,t=>t.unfunded),
    avgCommands:mean(r,t=>t.commands),avgStaffChanges:mean(r,t=>t.changes),avgBattles:mean(r,t=>t.battles)}
   profiles.push(stats)
   if(model!=='proposal')continue
   if(['passive','balanced','district','manual','work','delayed'].includes(mode)&&['invest','push'].includes(style)){
     for(const row of r[0].rows)sample.push({mode,style,...Object.fromEntries(cols.map((k,i)=>[k,row[i]]))})
   }
 }
}
for(const mode of [...new Set(keys.map(k=>k.split('/')[0]))]){
 const cases=keys.filter(k=>k.startsWith(mode+'/')).flatMap(k=>groups.main[k].concat(groups.holdout[k]))
 for(let turn=1;turn<40;turn++){
   const rows=cases.map(x=>x.rows[turn-1]).filter(Boolean)
   if(!rows.length)break
   assert(rows.every(row=>row[0]===turn))
   curve.push({mode,turn,n:rows.length,...Object.fromEntries(cols.slice(1).map((key,i)=>[key,mean(rows,r=>r[i+1])]))})
 }
}
const choices={}
for(const [tag,suite] of [['availability','main'],['avhold','holdout']]){
 const data=load(tag)
 for(const [k,v] of Object.entries(data.profiles))assert.deepEqual(v,groups[suite][k])
 for(const [k,v] of Object.entries(data.choices)){
   const item=choices[k]??={}
   for(const [a,b] of Object.entries(v)){
    if(a==='deltas'){
      const mix=item.deltas??={}
      for(const [delta,count] of Object.entries(b))mix[delta]=(mix[delta]||0)+count
    }else item[a]=(item[a]||0)+b
   }
 }
}
table('outcomes',profiles)
table('trajectory',curve)
table('asterion',sample)
const metadata={baseline:'0889b7b',proposal:hash(read('original.js')),engineer2:hash(read('dist/two.js')),witness,choices}
writeFileSync(new URL('choices.json',here),JSON.stringify(metadata,null,2)+'\n')
for(const [mode,items] of Object.entries(Object.groupBy(profiles.filter(t=>t.model==='proposal'),t=>t.mode))){
 const f=k=>sum(items,t=>t[k])
 console.log(mode,items.map(t=>t.wins).join('/'),f('wins'),'ends',mean(items,t=>t.avgTurn),'changes',mean(items,t=>t.avgStaffChanges),'updates',f('updates'),'unpaid',f('unpaid'),'low',f('low'),'unfunded',f('unfunded'),'research done',f('finishedTree'),'turns unused',f('unspentTurns'))
}
console.log(witness)
