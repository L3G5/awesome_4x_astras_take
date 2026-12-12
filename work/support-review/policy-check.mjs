import assert from 'node:assert/strict'
import {engine,seeds,write} from './harness.mjs'
import {propose} from './proposed.mjs'
const stock=await engine()
const g=await engine({rivals:s=>propose(s).replace('if (escort) return escort;', 'if(escort){globalThis.probe(s,id,escort);return escort;}')})
const results={}
const cases=[...seeds(48,200),...seeds(64,300)]
for(const level of ['calm','standard','fierce']){
 let changed=0,events=0,first=null,most=0
 const by=[0,0,0,0]
 for(const seed of cases){
   const s=g.fresh(seed,0,level),control=stock.fresh(seed,0,level),counts=[0,0,0,0]
   globalThis.probe=(t,id,action)=>{
     const f=t.factions[id],military=g.stats(t,id).military
     assert.equal(level,'fierce')
     assert(id&&t.turn<=3&&f.credits>=60&&f.orders>0&&military<52)
     assert.equal(g.owned(t,id).length,2)
     assert.equal(action.key,'frigate')
     const preview=structuredClone(t)
     assert(g.perform(preview,action,id).ok)
     assert.equal(preview.factions[id].credits,f.credits-24)
     assert.equal(preview.factions[id].ore,f.ore-26)
     assert.equal(preview.factions[id].orders,f.orders-1)
     first??={seed,turn:t.turn,id,world:action.world,credits:f.credits,alloy:f.ore,military,orders:f.orders}
     counts[id]++; by[id]++; events++
   }
   while(s.turn<=3){
     g.advance(s)
     stock.advance(control)
   }
   if(level!=='fierce')assert.deepEqual(s,control)
   if(counts.some(Boolean))changed++
   most=Math.max(most,...counts)
   g.reload(s)
 }
 results[level]={checked:cases.length,changed,events,by,most,first}
}
console.log(results)
write('policy.json',results)
