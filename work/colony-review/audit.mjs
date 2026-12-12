import assert from 'node:assert/strict'
import {readFileSync,writeFileSync} from 'node:fs'
import {gzipSync} from 'node:zlib'
import {initHelm} from './dist/work/helm/helm.js'
import {assertCampaign} from './dist/work/saves/check.js'
import {autoConflict} from './dist/src/campaign/conflict.js'
import {perform} from './dist/src/campaign/actions.js'
import {endTurn,dismissReport} from './dist/src/campaign/turns.js'
import {createCampaign,owned,navy,availableRank,blueprint,forecast,capacityUsed,colonyForecast} from './dist/src/campaign/state.js'
import {CATALOG,SHIPS,NAVY_CAP} from './dist/src/campaign/catalog.js'
import {order} from './dist/work/balance/style.mjs'
await initHelm()
const save=(file,value)=>writeFileSync(new URL(file,import.meta.url),JSON.stringify(value,null,2)+'\n')
const profiles={voyage:2,auto:0,push:0,patrol:1}
const fixtures={}
// Compare each end-of-orders Construction yard with changing only that yard
// to Balanced. Never run the alternative on the actual campaign.
function yardFocus(s) {
 const stats={yards:0,busy:0,faster:0,alternative:0,idleGain:0,lastStepGain:0,creditsBack:0,oreBack:0,scienceBack:0}
 for(const w of owned(s).filter(w=>w.buildings.includes('yard')&&w.staff?.focus==='work')){
   const a=colonyForecast(s,w),b=colonyForecast(s,{...w,staff:{focus:'balanced'}})
   stats.yards++
   if(w.project)stats.busy++
   if(a.project<b.project)stats.faster++
   if(a.project!==b.project||a.project>1)continue
   const delta=k=>b.rates[k]-a.rates[k]
   const gains=['credits','ore','science','growth'].map(delta)
   if(!gains.every(n=>n>=0)||!gains.some(n=>n>0))continue
   stats.alternative++
   stats[w.project?'lastStepGain':'idleGain']++
   for(const k of ['credits','ore','science'])stats[k+'Back']+=delta(k)
 }
 return stats
}
function keep(key,score,s,data){
 if(fixtures[key]&&score<=fixtures[key].score)return
 const state=assertCampaign(JSON.parse(JSON.stringify(s)))
 fixtures[key]={score,seed:state.seed,turn:state.turn,...data}
 writeFileSync(new URL('dist/'+key+'.json',import.meta.url),JSON.stringify(state))
}
function settle(s){
 for(let i=0;s.report||s.pending;i++){
  assert(i<40)
  if(s.pending)autoConflict(s)
  if(s.report)dismissReport(s)
 }
}
// Track the end-turn toast in src/galaxy/view.js using the actual interrupted
// state, the pre-turn event reference and each higher-priority announcement.
function update(s,saveCandidate){
 const f=s.factions[0],tech=f.research,rank=!!availableRank(s),last=s.history[0],start=s.turn
 const projects=new Map(owned(s).filter(w=>w.project).map(w=>[w.id,w.project.key]))
 const teams=new Set(navy(s).map(t=>t.id)),next=s.serial
 const before=saveCandidate?structuredClone(s):null
 assert(endTurn(s))
 const interrupted=!!s.pending||!!s.report
 settle(s)
 if(s.victory||s.turn===start)return
 const events=s.history.slice(0,s.history.indexOf(last)<0?160:s.history.indexOf(last))
 const outcome=events.find(e=>e.turn>=start&&['warning','diplomacy','research','build','gate'].includes(e.kind))
 const toast=interrupted?'defense':tech&&!f.research?'technology':!rank&&availableRank(s)?'promotion':outcome?.kind||'turn'
 const done=events.filter(e=>e.kind==='build'&&e.turn===s.turn).map(e=>{
  const key=projects.get(e.world)
  assert(key)
  const fleet=SHIPS[key]?navy(s).find(t=>t.at===e.world&&t.ships.some(u=>u.type===key&&u.uid>=next)):null
  if(SHIPS[key])assert(fleet)
  return {world:e.world,site:s.worlds[e.world].name,key,shown:toast==='build'&&outcome===e,
    ...(fleet?{fleet:fleet.name,joined:teams.has(fleet.id),name:fleet.ships.find(u=>u.type===key&&u.uid>=next).name}:{})}
 })
 return {before,toast,done,growth:events.filter(e=>e.kind==='colony'&&e.text.includes('grew to')).length}
}
function policy(s,style){
 const cmd=order(s,style==='patrol'?'voyage':style)
 if(style!=='patrol'||!s.factions[0].orders||cmd&&!['build','jump'].includes(cmd.type))return cmd
 const sites=owned(s)
 if(sites.length<3)return cmd
 if(cmd?.type==='jump'&&navy(s).find(t=>t.id===cmd.fleet).ships.some(u=>u.type==='colony'))return cmd
 const start=key=>{
  const w=sites.find(w=>!blueprint(s,w,key).reason)
  return w&&{type:'build',key,world:w.id}
 }
 if(sites.length<6&&!sites.some(w=>w.project?.key==='colony')&&!navy(s).some(t=>t.ships.some(u=>u.type==='colony'))){
  const action=start('colony')
  if(action)return action
 }
 if(sites.filter(w=>w.buildings.includes('yard')||w.project?.key==='yard').length<Math.min(3,Math.ceil(sites.length/2))){
  const action=start('yard')
  if(action)return action
 }
 if((!cmd||cmd.type==='build'&&!['lab','beacon','mine','colony'].includes(cmd.key))&&
    capacityUsed(s,0)<Math.min(NAVY_CAP,sites.length*3)&&forecast(s).net>4){
  const action=start('frigate')
  if(action)return action
 }
 return cmd
}
function run(seed,style){
 const s=createCampaign({seed,leader:profiles[style],level:'standard'}),f=s.factions[0]
 const rows=[]
 let prior=null
 while(!s.victory){
   const sites=owned(s),worlds=sites.length,turn=s.turn
   const sample=turn>=5&&turn<=24&&worlds>=4&&worlds<=8
   const idle=sites.filter(w=>!w.project)
   const yards=idle.filter(w=>w.buildings.includes('yard'))
   const ready=yards.filter(w=>!blueprint(s,w,'frigate').reason)
   const status=forecast(s)
   const done=prior?.done||[],hulls=done.filter(d=>d.fleet)
   const buildable=sample?idle.filter(w=>Object.keys(CATALOG).some(k=>!blueprint(s,w,k).reason)):[]
   const t={worlds,turn,idle:idle.length,ready:ready.length,canBuild:buildable.length,
     noSites:Number(!buildable.length),stalled:Number(!!idle.length&&!buildable.length),
     orders:f.orders,credits:f.credits,ore:f.ore,net:status.net,low:Number(f.credits<15),deficit:Number(status.net<0),risk:Number(!!status.atRisk),cap:Number(capacityUsed(s,0)>=NAVY_CAP),
     completed:done.length,multiple:Number(done.length>=2),some:Number(!!done.length),notified:done.filter(d=>d.shown).length,
     hidden:Number(done.length>0&&done.every(d=>!d.shown)),growth:prior?.growth||0,
     achieved:hulls.length,joined:hulls.filter(d=>d.joined).length,hullToast:hulls.filter(d=>d.shown).length,
     homeHulls:hulls.filter(d=>d.world===0).length,researchHidden:prior?.toast==='technology'?done.length:0,defenseHidden:prior?.toast==='defense'?done.length:0,
     jobs:0,builds:0,hulls:0,same:0,duplicate:0,queuedAgain:0,one:0,other:0,paid:0}
   if(sample&&ready.length>=2&&f.credits>=48&&f.ore>=52&&capacityUsed(s,0)<=NAVY_CAP-2){
     keep('yards',worlds*12+10*ready.length+Number(ready.some(w=>w.id===0)),s,{style,worlds,sites:ready.map(w=>[w.id,w.name,blueprint(s,w,'frigate').turns])})
   }
   if(sample&&prior.before&&done.length&&hulls.length&&prior.toast!=='defense'){
     const key=prior.toast==='technology'?'study':'projects'
     keep(key,done.length*30+hulls.length*10+Number(hulls.some(d=>d.joined))*4+worlds,prior.before,{style,worlds,toast:prior.toast,done})
   }
   const commands=[]
   for(let i=0;!s.victory;i++){
     assert(i<64)
     let action
     if(style==='push'||style==='patrol'){
       const w=owned(s).find(w=>w.buildings.includes('yard')&&w.staff?.focus!=='work')
       if(w)action={type:'jobs',world:w.id,plan:{focus:'work'}}
     }
     action??=policy(s,style)
     if(!action)break
     if(action.type==='jobs')t.jobs++
     if(action.type==='build'){
        t.builds++
        const {key,world}=action,ship=!!SHIPS[key]
        const bp=blueprint(s,s.worlds[world],key,0,action.replace)
        if(bp.turns===1)t.one++
        if(ship){
         t.hulls++
         if(commands.includes(key))t.duplicate++
         commands.push(key)
         if(hulls.some(d=>d.world===world)){
          t.queuedAgain++
          if(hulls.some(d=>d.world===world&&d.key===key))t.same++
         }
        }
     }
     const priorOrders=f.orders
     const res=perform(s,action)
     assert(res.ok,JSON.stringify({seed,style,turn,action,error:res.message}))
     t.paid+=priorOrders-f.orders
     if(priorOrders!==f.orders&&action.type!=='build')t.other++
     settle(s)
   }
   t.afterRisk=Number(!!forecast(s).atRisk)
   t.unspent=f.orders
   t.multiOrders=Number(t.builds>=2)
   t.shipOrders=Number(t.hulls>=1)
   if(sample)rows.push({...t,...yardFocus(s)})
   if(s.victory)break
   prior=update(s,turn>=4&&turn<24&&sites.length>=3)
 }
 assertCampaign(s)
 return {rows,winner:s.victory.winner}
}
const count=Number(process.argv[2]||16)
const totals={}
for(const style in profiles){
 const campaigns=Array.from({length:count},(_,i)=>run(i?'DOCKS-'+i:'ASTERION',style))
 const rows=campaigns.flatMap(c=>c.rows)
 const summary=totals[style]={campaigns:campaigns.filter(c=>c.rows.length).length,turns:rows.length,wins:campaigns.filter(c=>!c.winner).length}
 for(const k of Object.keys(rows[0]||{}))if(!['turn','net','ore','credits'].includes(k))summary[k]=rows.reduce((a,t)=>a+t[k],0)
 console.log(style,summary.turns,summary.completed,summary.notified,summary.achieved,summary.hulls,summary.same)
 save('dist/'+style+'.json',campaigns)
}
const all=totals.all={}
for(const [k,v] of Object.entries(totals))if(k!=='all')for(const [key,value] of Object.entries(v))all[key]=(all[key]||0)+value
save('evidence.json',{release:'acc1c9fe21e61903b243671e6ccfd63e38b74853',count,totals,fixtures})
if(fixtures.study&&fixtures.yards){
 const actual=Object.fromEntries(['study','yards'].map(k=>[k,JSON.parse(readFileSync(new URL('dist/'+k+'.json',import.meta.url)))]))
 writeFileSync(new URL('saves.json.gz',import.meta.url),gzipSync(JSON.stringify(actual)))
}
