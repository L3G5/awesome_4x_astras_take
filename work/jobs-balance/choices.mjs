import assert from 'node:assert/strict'
const keys=['credits','science','ore','work','growth']
export function inspect(payload,g,w,f){
 const group=w.charter||'capital',base=g.colonyOutput(w,f.tech)
 const cap=g.jobCapacity(w)
 for(const key of keys){
   const alt=g.colonyOutput(w,f.tech,{focus:key})
   const role=Object.keys(g.JOBS).find(k=>g.JOBS[k].resource===key)
   const available=cap[role]>0,delta=alt[key]-base[key]
   assert(delta>=0)
   const same=keys.every(k=>base[k]===alt[k])
   for(const label of ['all',group]){
     const n=payload[label+'/'+key]??={count:0,blocked:0,identical:0,increase:0,improved:0,sidegrade:0,working:0}
     n.count++
     n.blocked+=Number(!available)
     n.identical+=Number(same&&available)
     n.sidegrade+=Number(!same&&!delta&&available)
     n.increase+=delta
     n.improved+=Number(delta>0)
     if(key==='work'&&w.project&&delta)n.working++
   }
 }
 for(const [item,resource] of [['market','credits'],['lab','science'],['mine','ore'],['yard','work']]){
   if(w.buildings.includes(item))continue
   const other=g.colonyOutput({...w,buildings:[...w.buildings,item]},f.tech)
   const delta=other[resource]-base[resource]
   const n=payload['site/'+item]??={count:0,deltas:{},loss:0,bonus:0}
   n.count++
   n.deltas[delta]=(n.deltas[delta]||0)+1
   n.loss+=Number(keys.some(k=>k!==resource&&other[k]<base[k]))
   n.bonus+=Number(keys.some(k=>k!==resource&&other[k]>base[k]))
 }
}
