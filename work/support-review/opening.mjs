import assert from 'node:assert/strict'
import {engine,jump,merge,detach,seeds,write} from './harness.mjs'
const g=await engine()
const n=Number(process.argv[2]||32)
const variants={
 solo:{},scout:{support:[3]},ark:{support:[2]},all:{support:[2,3]},arkLead:{lead:2,support:[1,3]},scoutLead:{lead:3,support:[1,2]},
 merge:{prepare:[merge(1,2),merge(1,3)]},split:{prepare:[detach(1,1,2)],support:['new']},splitLead:{prepare:[detach(1,1,2)],lead:'new',support:[1]},
 aloneArk:{lead:2},aloneScout:{lead:3},civilians:{lead:3,support:[2]}
}
function probe(seed,leader,variant){
 const s=g.fresh(seed,leader),f=s.factions[0]
 let id
 for(const step of variant.prepare||[])id=g.step(s,step).fleet
 const find=k=>k==='new'?id:k
 g.step(s,jump(find(variant.lead)||1,3))
 if(variant.support)assert(g.sendSupport(s,variant.support.map(find)))
 g.reload(s)
 const r=g.autoConflict(s)
 g.dismissReport(s)
 const units=r.ships.filter(t=>!t.side)
 const suffered=units.reduce((n,t)=>n+(t.before-t.hp),0)
 const lost=units.filter(t=>!t.hp).length
 const arkLost=units.filter(t=>!t.hp&&t.type==='colony').length
 const pos=units.map(t=>t.hp)
 const win=Number(!r.winner)
 assert.equal(f.marks,win)
 assert.equal(s.admiral.xp,1+2*win)
 assert.equal(f.credits,110+30*win)
 assert.equal(f.ore,90+35*win)
 assert.equal(s.worlds[3].vault,!win)
 assert.equal(g.settleReason(s,s.worlds[3]),'Requires Living domes')
 assert.equal(r.ships.filter(t=>t.side===0&&t.hp>0).length,g.navy(s).filter(t=>t.at===3).flatMap(t=>t.ships).length)
 return {win,lost,arkLost,suffered,orders:4-f.orders,seconds:r.seconds,pos}
}
const profile={}
for(const leader of [0,1,2]){
 const all={}
 for(const [variant,spec] of Object.entries(variants)){
   const rows=seeds(n).map(seed=>probe(seed,leader,spec))
   const sum=key=>rows.reduce((a,r)=>a+r[key],0)
   const mean=k=>+(sum(k)/n).toFixed(2)
   all[variant]=rows
   const against=['split','splitLead'].includes(variant)?'solo':['merge','arkLead','scoutLead'].includes(variant)?'all':null
   profile[leader+'/'+variant]={orders:rows[0].orders,wins:sum('win'),lost:sum('lost'),arkLost:sum('arkLost'),hpLost:mean('suffered'),duration:mean('seconds'),
     ...(against?{changed:rows.filter((t,i)=>String(t.pos)!==String(all[against][i].pos)).length}:{})}
 }
}
write('opening.json',{n,profile})
console.table(profile)
