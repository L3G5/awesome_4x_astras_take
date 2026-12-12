import assert from 'node:assert/strict'
import {fresh,advance,step,reload,source} from './core.mjs'
import {order} from '../balance/style.mjs'
import {owned,navy,forecast,slots,blueprint,capacityUsed} from '../../src/campaign/state.js'
import {NAVY_CAP} from '../../src/campaign/catalog.js'
const count=Number(process.argv[2]||16)
const examples={}
function trial(seed,policy,charter){
 const leader=policy==='invest'?1:policy==='voyage'?2:0
 const s=fresh(seed,leader),f=s.factions[0]
 const jobs=new Map()
 const metrics={wins:0,turn:0,peak:0,commands:0,turns:0,aligned:0,capped:0,noArk:0,poor:0,retire:0,
   full:0,over:0,placed:0,done:0,earlier:0,replacing:0,freeSlot:0,exchanges:0,expensive:0,
   stranded:0,trapped:0,labs:0,researched:0,freeScience:0,forecastMiss:0,tradeDrop:0}
 const note=(key,extra)=>{examples[key]??={seed,policy,charter,turn:s.turn,...extra}}
 while(!s.victory){
   metrics.turns++
   metrics.peak=Math.max(metrics.peak,capacityUsed(s,0))
   const cities=owned(s),units=navy(s).flatMap(t=>t.ships)
   const ark=units.some(u=>u.type==='colony')||cities.some(w=>w.project?.key==='colony')
   if(!cities.length){metrics.stranded++;if(f.credits<15&&forecast(s).net<=0){metrics.trapped++;note('trapped',{cash:f.credits})}}
   if(capacityUsed(s,0)===NAVY_CAP){
     metrics.capped++
     if(!ark){metrics.noArk++;note('noArk',{cities:cities.length})}
   }
   if(owned(s).some(w=>w.buildings.length>=slots(s,w)))metrics.full++
   if(owned(s).some(w=>w.buildings.length>slots(s,w))){metrics.over++;note('over')}
   if(f.tech.length===12){metrics.researched++;metrics.freeScience+=forecast(s).science}
   if(f.alignment)metrics.aligned++
   if(f.credits>=500)metrics.expensive++
   for(let i=0;!s.victory;i++){
     assert(i<60)
     let cmd=order(s,policy)
     if(!cmd)break
     if(cmd.type==='settle'&&charter)cmd={...cmd,charter}
     if(cmd.type==='build'){
       const w=s.worlds[cmd.world],bp=blueprint(s,w,cmd.key,0,cmd.replace)
       metrics.placed++
       if(cmd.replace)metrics.replacing++
       if(cmd.key==='market')metrics.exchanges++
       if(cmd.key==='lab')metrics.labs++
       jobs.set(w.id,{started:s.turn,key:cmd.key,replaced:cmd.replace,expected:s.turn+bp.turns,slots:slots(s,w)})
     }
     step(s,cmd)
     metrics.commands++
   }
   if(s.victory)break
   const y=forecast(s),before=f.credits+y.net,prior=s.turn
   if(f.credits+y.credits<0){metrics.poor++;note('poor',{before,capacity:capacityUsed(s,0)})}
   advance(s)
   if(s.turn===prior)break
   if(s.history.some(e=>e.turn===s.turn&&e.text.startsWith('Unpaid crew.'))){metrics.retire++;note('retire')}
   if(f.credits!==Math.max(0,before))metrics.forecastMiss++
   if(forecast(s).partners<y.partners)metrics.tradeDrop++
   for(const [id,j] of jobs){
     const w=s.worlds[id]
     if(w.owner!==0){jobs.delete(id);continue}
     if(w.project)continue
     metrics.done++
     if(s.turn<j.expected){metrics.earlier++;note('earlier',{job:j,world:w.name})}
     if(j.replaced&&!w.buildings.includes(j.replaced)&&w.buildings.length<slots(s,w)){
       metrics.freeSlot++;note('freeSlot',{job:j,world:w.name})
     }
     jobs.delete(id)
   }
 }
 assert(s.victory)
 reload(s)
 metrics.turn=s.turn
 metrics.wins=Number(s.victory.winner===0)
 metrics.science=f.science
 metrics.credits=f.credits
 return metrics
}
const summary={}
for(const style of ['invest','voyage','push','auto'])for(const charter of [null,'industry','learning']){
 const rows=Array.from({length:count},(_,i)=>trial(i?'FREIGHT-'+i:'ASTERION',style,charter))
 const profile=summary[style+'/'+(charter||'default')]={}
 for(const k of Object.keys(rows[0])){
   const total=rows.reduce((v,r)=>v+r[k],0)
   profile[k]=['turn','peak','science','credits'].includes(k)?+(total/count).toFixed(2):total
 }
 console.error(style,charter,profile.wins,profile.turn,profile.capped,profile.retire,profile.freeSlot,profile.earlier)
}
console.log(JSON.stringify({source,count,summary,examples},null,2))
