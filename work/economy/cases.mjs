// Reproduce the historical cases under the original income and population model.
import assert from 'node:assert/strict'
import {readFileSync,writeFileSync} from 'node:fs'
import {fresh,advance,step,run,build,jump,research,settle,reload,snapshot,here,source} from './core.mjs'
import {owned,navy,blueprint,output,forecast} from '../../src/campaign/state.js'
function short(s){
 const {turn,credits,net,upkeep,ore,ships,worlds,pop,buildings,slots,capacity}=snapshot(s)
 return {turn,credits,net,upkeep,ore,ships,capacity,worlds,...(s.worlds[0].owner===0?{pop,slots,buildings}:{})}
}
function payroll(){
 const s=fresh()
 step(s,jump(1,3))
 step(s,{type:'promise',choice:0})
 step(s,{type:'appoint',target:1})
 for(let i=1;i<13;i++){
   if(i===2)step(s,jump(1,0))
   if(i<=11&&i%2===1)step(s,build(i===11?'scout':'frigate'))
   advance(s)
 }
 const gap=-(s.factions[0].credits+forecast(s).credits)
 assert.equal(gap,3)
 if(process.argv.includes('--save'))writeFileSync(new URL('crew.json',here),JSON.stringify(reload(s)))
 const message=split=>{
   const t=reload(s)
   if(split)step(t,{type:'detach',fleet:1,uids:[1]})
   advance(t)
   return t.history.find(e=>e.text.startsWith('Unpaid crew.'))?.text
 }
 const unchanged=message(false),detached=message(true)
 assert.match(unchanged,/Peregrine/)
 assert.match(detached,/Daybreak/)
 return {before:short(s),gap,unchanged,detached}
}
function capacity(){
 const s=run(fresh('ASTERION',1),[[research('bios'),jump(2,2),settle(2,'industry'),jump(1,3),build('market')],[build('yard',2)]])
 let queued
 while(s.turn<=13){
   for(const w of owned(s))if(!blueprint(s,w,'scout').reason)step(s,build('scout',w.id))
   if(s.turn===13)queued=short(s)
   advance(s)
 }
 const ark=blueprint(s,s.worlds[0],'colony')
 assert.equal(ark.reason,'Navy at capacity')
 assert(ark.credits<=s.factions[0].credits&&ark.ore<=s.factions[0].ore)
 assert(!navy(s).some(t=>t.ships.some(u=>u.type==='colony')))
 reload(s)
 return {queued,after:short(s),ark:ark.reason}
}
function upgrades(){
 const s=fresh(),f=s.factions[0],w=s.worlds[1]
 const finish=()=>{while((f.research||w.project)&&s.turn<18)advance(s)}
 step(s,research('physics'))
 step(s,jump(2,1))
 step(s,settle())
 step(s,build('lab',1))
 step(s,jump(1,1))
 finish()
 const lab={turn:s.turn,shown:blueprint(s,s.worlds[0],'lab').effect,actual:output(s,w).science-w.science-Math.floor(w.pop/2)-3-w.insight}
 assert.equal(lab.actual,9)
 step(s,research('drive'))
 finish()
 step(s,research('guilds'))
 step(s,build('market',1))
 finish()
 const market={turn:s.turn,shown:blueprint(s,s.worlds[0],'market').effect,actual:output(s,w).credits-4-2*w.pop-3}
 assert.equal(market.actual,12)
 reload(s)
 return {lab,market}
}
function replace(){
 const s=run(fresh(),[[research('bios'),build('lab')],[],[],[],[]])
 const before=short(s),w=s.worlds[0]
 step(s,build('market',0,'yard'))
 const cancel=reload(s)
 step(cancel,{type:'cancelBuild',world:0})
 assert.equal(cancel.factions[0].credits,before.credits-4)
 assert.equal(cancel.factions[0].ore,before.ore-4)
 assert.equal(cancel.factions[0].orders,s.factions[0].orders)
 advance(s)
 advance(s)
 return {before,after:short(s),frigate:blueprint(s,w,'frigate').reason,cancelled:short(cancel)}
}
console.log(JSON.stringify({source,payroll:payroll(),capacity:capacity(),upgrades:upgrades(),replace:replace()},null,2))
