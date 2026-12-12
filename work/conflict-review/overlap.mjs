// Look for opposing ships sent to a shared fallback after a partial retreat.
import {load,campaign,copy,fingerprints} from './core.mjs'
import assert from 'node:assert/strict'
const a=await load()
const results={source:fingerprints(),examined:0,contested:0,withdrawals:0}
const n=Number(process.argv[2]||24)
for(let i=1;i<=n&&!results.example;i++)for(const level of ['calm','standard','fierce'])for(const style of ['push','march','auto']) {
  if(results.example)break
  const params={seed:'SWELL-'+i,style,level}
  campaign(a,params,s=>{
    const p=s.pending
    if(p.attacker||!p.defend.length)return
    const cfg=a.encounter(s),ours=cfg.ships.map((u,i)=>({...u,i})).filter(u=>!u.side)
    if(ours.length<2)return
    results.examined++
    const from=a.refuge(s,0,p.from)
    if(from==null||!p.defend.some(id=>a.refuge(s,a.fleetOf(s,id).owner)===from))return
    results.contested++
    for(const u of ours)for(const point of [null,...cfg.points]) {
      const copyState=copy(s),sim=a.recordBattle(cfg)
      const others=ours.map(v=>v.i).filter(i=>i!==u.i)
      assert(sim.order([u.i],'retreat'))
      if(point){
        assert(sim.order(others,'move',{x:point.x,y:point.y}))
        sim.step(cfg.duration+1)
        while(sim.winner===null)sim.step(5)
      }else sim.resolve()
      results.withdrawals++
      const r=a.settleConflict(copyState,cfg,sim)
      const present=a.at(copyState,from)
      if(present.some(f=>present.some(g=>a.hostile(s,f.owner,g.owner)))){
        const ids=present.map(f=>[f.id,f.owner])
        a.assertCampaign(copyState)
        a.dismissReport(copyState)
        results.example={...params,turn:s.turn,site:p.world,from,uid:u.uid,point,captured:r.captured,phase:s.phase,atReport:ids,
          after:a.at(copyState,from).map(f=>[f.id,f.owner])}
        console.error(results.example)
        return true
      }
    }
  })
}
console.log(JSON.stringify(results,null,2))
