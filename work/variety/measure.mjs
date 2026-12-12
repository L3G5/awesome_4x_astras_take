import assert from 'node:assert/strict'
import {privateBuild} from './private.mjs'
import {policies,run,save} from './lab.mjs'

const rule=process.argv[4]||'passage'
const g=await privateBuild('trial-'+rule,rule)
const prefix=process.argv[2]||'ECHO', n=Number(process.argv[3]||24)
const key=rule+'-'+prefix
const rows=[]
let use=[]
g.observe((s,f,next)=>{
  const a=s.worlds.find(w=>w.heritage?.link!=null)
  if(!a) return
  const b=s.worlds[a.heritage.link]
  if((f.at===a.id&&next===b.id)||(f.at===b.id&&next===a.id)) {
    use.push({turn:s.turn,fleet:f.name,owner:f.owner,armed:g.isArmed(f),at:f.at,next,defender:s.worlds[next].owner,
      battle:g.dangerous(s,f.owner,s.worlds[next]),relation:f.owner?g.relation(s,0,f.owner).status:'ours'})
  }
})
const end=r=>({turn:r.turn,winner:r.winner,reason:r.reason,battles:r.battles.length})
function branch(snapshot,style,p) {
  const s=structuredClone(snapshot)
  use=[]
  const result=g.perform(s,p?{type:'passage',...p}:{type:'spend'})
  assert(result.ok,result.message)
  g.victoryCheck(s)
  g.assertCampaign(s)
  const game=run(g,s,style)
  return {result:end(game),use}
}
function study(style,seed) {
  let snapshot
  const s=g.createCampaign({leader:policies[style][0],seed,level:'standard'})
  const baseline=run(g,s,style,{onTurn(s){
    if(!snapshot && g.offers(s).length) snapshot=JSON.parse(JSON.stringify(s))
  }})
  const row={style,seed,baseline:end(baseline),choices:[]}
  if(snapshot) {
    row.offered=snapshot.turn
    row.cost=branch(snapshot,style,null).result
    g.assertCampaign(snapshot)
    for(const p of g.offers(snapshot)) {
      const a=snapshot.worlds[p.from],b=snapshot.worlds[p.to]
      const opening=branch(snapshot,style,p)
      const info={...p,a:a.name,b:b.name,key:a.heritage.key,choice:a.heritage.choice,
        distance:g.path(snapshot,a.id,b.id,0,n=>g.known(snapshot,n))?.length}
      row.choices.push({...info,...opening})
    }
    save(key+'-'+style+'-'+seed.slice(prefix.length+1),snapshot)
  }
  return row
}
for(const style of Object.keys(policies)) {
  for(let i=1;i<=n;i++) rows.push(study(style,prefix+'-'+i))
  const subset=rows.filter(r=>r.style===style)
  const plans=subset.flatMap(r=>r.choices)
  console.log(style,subset.length,'games, offered',subset.filter(r=>r.offered).length,'plans',plans.length,'crossed',plans.filter(c=>c.use.length).length)
}
const report={build:g.digest,prefix,n,rule,rows}
save(key,report)
