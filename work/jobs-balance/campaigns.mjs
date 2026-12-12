import {inspect} from './choices.mjs'
import assert from 'node:assert/strict'
import {engine,hash,read,here} from './engine.mjs'
import {writeFileSync} from 'node:fs'
const styles={invest:1,voyage:2,push:0,auto:0}
const [file='original.js',suite='main',modes='passive,balanced,growth,science,ore,work,credits,district',n='16',tag='raw']=process.argv.slice(2)
const seeds=Array.from({length:Number(n)},(_,i)=>suite==='main'?(i?'FREIGHT-'+i:'ASTERION'):'GARDEN-'+(i+100))
const log={file,suite,seeds,models:{},hash:hash(read('campaigns.mjs')+read('engine.mjs')),profiles:{}}
const active=await engine(file)
const campaign=(g,seed,style,focus)=>{
 const s=g.createCampaign({seed,leader:styles[style],level:'standard'})
 const f=s.factions[0]
 const r={rows:[],first:{},commands:0,changes:0,battles:0,unpaid:0,aiUnpaid:0,starved:0,aiStarved:0,updates:0,unfunded:0,completedTech:0,low:0}
 const record=(key,t=s.turn)=>r.first[key]??=t
 const totals=(worlds,resource)=>worlds.reduce((sum,w)=>sum+g.output(s,w)[resource],0)
 let predictions=[]
 globalThis.audit={
   before(state){
    assert.equal(state,s)
    predictions=s.factions.map(o=>{
      if(o.eliminated)return
      const x=g.forecast(s,o.id)
      if(o.credits+x.credits<0)r[o.id?'aiStarved':'starved']++
      if(!o.id){
       const c=g.owned(s),gross=totals(c,'credits'),labs=c.filter(w=>w.buildings.includes('lab')).length,markets=c.filter(w=>w.buildings.includes('market')).length
       if(focus==='balanced')for(const w of c)inspect(log.choices??={},g,w,o)
       r.updates++
       if(x.aligning&&!x.payment)r.unfunded++
       if(o.tech.length===12)r.completedTech++
       if(o.credits<15)r.low++
       r.rows.push([s.turn-1,x.colonies,x.population,x.science,x.ore,gross,x.upkeep,x.credits,o.credits,o.ore,o.tech.length,labs,markets,
        totals(c.filter(w=>w.project),'work'),x.beacons,o.alignment,x.military,x.partners])
      }
      return [Math.max(0,o.credits+x.net),x.nextBeacons]
    })
   },
   unpaid(id){r[id?'aiUnpaid':'unpaid']++},
   after(state){
    for(const o of state.factions){
     if(o.eliminated)continue
     assert.deepEqual(predictions[o.id],[o.credits,g.owned(s,o.id).filter(w=>w.buildings.includes('beacon')).length])
    }
    if(f.tech.length>=1)record('tech')
    if(f.tech.includes('beacon'))record('protocol')
    if(f.tech.length===12)record('all')
    if(f.alignment)record('pay')
    if(s.factions.some(o=>o.id&&o.alignment))record('aiPay')
    if(g.owned(s).some(w=>w.pop>=6))record('six')
    if(g.owned(s).some(w=>w.pop>=8))record('eight')
   }
 }
 function resolve(){
   for(let i=0;s.pending||s.report;i++){
    assert(i<48)
    if(s.pending){g.autoConflict(s);r.battles++}
    if(s.report)g.dismissReport(s)
   }
 }
 function issue(action){
   const res=g.perform(s,action)
   assert(res.ok,JSON.stringify([s.seed,s.turn,focus,action,res.message]))
   resolve()
 }
 function plan(w){
   if(focus==='delayed'&&s.turn<6)return {focus:'balanced'}
   if(focus==='district'||focus==='delayed'){
     if(w.pop<4)return {focus:'growth'}
     if(w.buildings.includes('yard'))return {focus:'work'}
     if(w.charter==='industry')return {focus:'ore'}
     return {focus:w.charter==='learning'&&f.tech.length<12?'science':'balanced'}
   }
   if(focus==='manual'){
     const j={},cap=g.jobCapacity(w)
     let left=w.pop
     function give(k,n){const v=Math.min(n,left,cap[k]-(j[k]||0));j[k]=(j[k]||0)+v;left-=v}
     for(const k of g.SPECIALISTS)j[k]=0
     give('grower',2)
     if(w.project)give('engineer',Math.max(0,Math.ceil((w.project.remaining-g.colonyOutput(w,f.tech,g.manualPlan(j)).work)/g.JOBS.engineer.rate)))
     if(f.credits<35)give('broker',1)
     if(f.tech.length<12)give('researcher',3)
     give('miner',2)
     give('broker',2)
     return g.manualPlan(j)
   }
   return {focus}
 }
 function staff(){
   if(focus==='passive'||focus==='balanced')return
   for(const w of g.owned(s)){
     const next=plan(w)
     if(JSON.stringify(next)===JSON.stringify(w.staff||{focus:'balanced'}))continue
     issue({type:'jobs',world:w.id,plan:next})
     r.changes++
   }
 }
 while(!s.victory){
   staff()
   for(let k=0;!s.victory;k++){
     assert(k<60)
     const action=g.order(s,style)
     if(!action)break
     issue(action)
     r.commands++
     if(action.type==='settle'||action.type==='jump'||action.type==='build'){
       if(g.owned(s).length>=3)record('third')
       if(!s.victory)staff()
     }
   }
   if(s.victory)break
   assert(g.endTurn(s))
   resolve()
 }
 g.assertCampaign(JSON.parse(JSON.stringify(s)))
 if(g.validStaff)for(const w of s.worlds)if(w.staff)assert(g.validStaff(w,w.staff))
 return {...r,turn:s.turn,winner:s.victory.winner,reason:s.victory.reason}
}
log.columns=['turn','worlds','pop','science','ore','gross','upkeep','net','cash','alloy','tech','labs','markets','activeWork','sites','aligned','fleet','trade']
for(const mode of modes.split(',')){
 const g=mode==='passive'?await engine(null):active
 log.models[mode]=g.model
 for(const style in styles){
  const rows=seeds.map(seed=>campaign(g,seed,style,mode))
  log.profiles[mode+'/'+style]=rows
  const sum=k=>rows.reduce((n,t)=>n+t[k],0)
  console.log(mode,style,rows.filter(t=>!t.winner).length,'wins, turn',+(sum('turn')/seeds.length).toFixed(1),'unpaid',sum('unpaid'),sum('aiUnpaid'))
 }
 writeFileSync(new URL('dist/'+tag+'.json',here),JSON.stringify(log))
}
