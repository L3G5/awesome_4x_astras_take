import assert from 'node:assert/strict'
import {readFileSync,writeFileSync} from 'node:fs'
import {gzipSync} from 'node:zlib'
import {initHelm} from './dist/work/helm/helm.js'
import {assertCampaign} from './dist/work/saves/check.js'
import {createCampaign,output,navy,owned,slots,blueprint,forecast,colonyForecast} from './dist/src/campaign/state.js'
import {jobsFor,manualPlan} from './dist/src/campaign/workforce.js'
import {buildingImpact,staffPreview,bestIncomeColony} from './dist/src/campaign/employment.js'
import {order} from './dist/work/balance/style.mjs'
import {PROJECTS} from './dist/src/campaign/catalog.js'
import {perform} from './dist/src/campaign/actions.js'
import {autoConflict} from './dist/src/campaign/conflict.js'
import {endTurn,dismissReport} from './dist/src/campaign/turns.js'
await initHelm()
const save=(name,value)=>writeFileSync(new URL(name+'.json',import.meta.url),JSON.stringify(value,null,2)+'\n')
function resolve(s) {
 for(let i=0;s.pending||s.report;i++){
   assert(i<50)
   if(s.pending) autoConflict(s)
   if(s.report) dismissReport(s)
 }
}
function act(s,cmd) {
 const result=perform(s,cmd)
 assert(result.ok,JSON.stringify({turn:s.turn,cmd,result}))
 resolve(s)
}
const advance=s=>{assert(endTurn(s));resolve(s)}
const hire=(s,focus)=>act(s,{type:'jobs',world:0,plan:typeof focus==='string'?{focus}:focus})
function settle(s) {
 const fleet=navy(s).find(f=>f.ships.some(u=>u.type==='colony')).id
 act(s,{type:'jump',fleet,world:1})
 act(s,{type:'settle',fleet,charter:'industry'})
}
function snapshot(s,id=0) {
 const w=s.worlds[id],d=staffPreview(s,w)
 return {turn:s.turn,people:w.pop,growth:w.growth,focus:w.staff?.focus??'balanced',slots:slots(s,w),buildings:[...w.buildings],jobs:jobsFor(w),rates:output(s,w),sixthIn:d.milestone,projectIn:d.project}
}
function opening() {
 const s=createCampaign({seed:'ASTERION',leader:0,level:'standard'}),w=s.worlds[0]
 act(s,{type:'research',key:'drive'})
 hire(s,'growth')
 act(s,{type:'build',world:0,key:'market'})
 settle(s)
 advance(s);advance(s)
 assert.equal(slots(s,w),w.buildings.length)
 save('opening',assertCampaign(s))
 const change=buildingImpact(s,w,blueprint(s,w,'lab',0,'market'),'market')
 act(s,{type:'build',world:0,key:'lab',replace:'market'})
 const branches={}
 for(const policy of ['growth','balanced']){
   const branch=structuredClone(s)
   if(policy!=='growth')hire(branch,policy)
   const start=snapshot(branch)
   assert.equal(start.projectIn,2)
   advance(branch);advance(branch)
   const done=snapshot(branch)
   assert(done.buildings.includes('lab'))
   assert.equal(done.buildings.includes('market'),policy==='growth')
   assert.equal(done.rates.credits,policy==='growth'?23:13)
   branches[policy]={start,done,history:branch.history.filter(e=>e.turn===branch.turn)}
 }
 return {change,branches}
}
// Deliberately withhold colonization, trade and survey rewards while funding
// consecutive escorts on Admiral. The safe route takes the offered Jobs fix.
function stress(focus,settlement,accept) {
 const s=createCampaign({level:'fierce',seed:'ASTERION',leader:0}),w=s.worlds[0]
 act(s,{type:'research',key:'shield'})
 if(focus!=='balanced')hire(s,focus==='manual'?manualPlan({miner:2,engineer:2,grower:0,broker:0,researcher:0}):focus)
 const report={focus,settlement,accept,builds:0,negative:0,warnings:0,minBalance:110,departures:0,rows:[]}
 while(s.turn<=12&&!s.victory){
   if(s.turn===settlement)settle(s)
   if(!blueprint(s,w,'frigate').reason){
     act(s,{type:'build',world:0,key:'frigate'})
     report.builds++
   }
   const f=s.factions[0],money=forecast(s),risk=money.atRisk
   const row={turn:s.turn,credits:f.credits,net:money.net,pop:w.pop,upkeep:money.upkeep}
   report.negative+=Number(money.net<0)
   report.minBalance=Math.min(f.credits,report.minBalance)
   if(risk){
      if(!report.warnings&&focus==='manual'&&!settlement&&!accept)save('dist/payroll',assertCampaign(s))
      report.warnings++
      row.risk=risk.name
      row.shortfall=money.shortfall
      const remedy=bestIncomeColony(s)
      row.gain=remedy.gain
      if(accept){
        act(s,{type:'jobs',world:remedy.w.id,plan:{focus:'credits'}})
        row.after=forecast(s).net
        assert(!forecast(s).atRisk)
      }
   }
   report.rows.push(row)
   advance(s)
   report.departures+=s.history.filter(e=>e.turn===s.turn&&e.text.startsWith('Unpaid crew.')).length
 }
 return report
}
function opportunity(s) {
 const eligible=owned(s).filter(w=>!w.project&&w.buildings.length===slots(s,w))
 const result={hasOption:false,savesOne:false}
 for(const w of eligible) {
   const {milestone}=colonyForecast(s,w)
   for(const key of Object.keys(PROJECTS)){
      const replace=w.buildings[0],b=blueprint(s,w,key,0,replace)
      if(b.reason)continue
      result.hasOption=true
      if(milestone>0&&milestone<=b.turns){
        result.savesOne=true
        if(!result.world)Object.assign(result,{name:w.name,world:w.id,key,replace,milestone,eta:b.turns})
      }
   }
 }
 return result
}
function sample(){
 const outcome={},mid=[]
 for(const [style,leader] of [['voyage',2],['auto',0],['invest',1],['push',0]]){
   const out=outcome[style]={turns:0,withOption:0,saves:0,midTurns:0,midOptions:0,midSaved:0}
   for(let i=0;i<12;i++){
     const seed=i?'GROWTH-'+i:'ASTERION',s=createCampaign({seed,leader,level:'standard'})
     while(s.turn<=16&&!s.victory){
       const o=opportunity(s)
       out.turns++
       out.withOption+=Number(o.hasOption)
       out.saves+=Number(o.savesOne)
       if(s.turn>=8){
         out.midTurns++
         out.midOptions+=Number(o.hasOption)
         out.midSaved+=Number(o.savesOne)
         if(o.savesOne)mid.push({style,seed,turn:s.turn,worlds:owned(s).length,...o,s:structuredClone(s)})
       }
       for(let j=0;!s.victory;j++){
         assert(j<60)
         const cmd=order(s,style)
         if(!cmd)break
         act(s,cmd)
       }
       if(!s.victory)advance(s)
     }
   }
 }
 const picks=mid.sort((a,b)=>b.worlds-a.worlds || b.turn-a.turn)
 for(const {s,...p} of picks){
   const w=s.worlds[p.world],building=p.replace
   const start=structuredClone(s)
   act(s,{type:'build',world:p.world,key:p.key,replace:building})
   const before=snapshot(s,p.world)
   for(let j=0;j<p.eta&&!s.victory;j++)advance(s)
   if(s.victory||w.owner!==0||!w.buildings.includes(building)||!w.buildings.includes(p.key)||w.pop<6)continue
   save('dist/midgame',assertCampaign(start))
   return {outcome,example:{...p,before,after:snapshot(s,p.world)}}
 }
 return {outcome}
}
const first=opening()
const rows=['balanced','growth','manual'].flatMap(f=>[stress(f,0,false),stress(f,2,false)])
rows.push(stress('manual',0,true))
save('dist/stress',rows)
const payroll=rows.map(({rows,...r})=>({...r,firstRisk:rows.find(row=>row.risk)}))
const opportunities=sample()
assert.equal(opportunities.example.seed,'GROWTH-8')
assert.equal(payroll[4].departures,3)
assert.equal(payroll[6].departures,0)
save('evidence',{release:'119aedd24f63a61b0250b051a6a5a6527fc22016',first,payroll,opportunities})
const more=Object.fromEntries(['midgame','payroll'].map(key=>[key,JSON.parse(readFileSync(new URL('dist/'+key+'.json',import.meta.url)))]))
writeFileSync(new URL('extra-saves.json.gz',import.meta.url),gzipSync(JSON.stringify(more)))
console.log({payroll,opportunities})
