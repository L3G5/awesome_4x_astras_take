// Compare normal play, one aid order and one defensive move from a shared save.
// Look for examples in development maps. This is a teaching aid, not a sample
// to estimate how often the extra order will pay off.
import {withVariant,source} from './sandbox.mjs'
import {decide} from './players.mjs'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'

function branches(api,seed) {
  const start=api.createCampaign({seed,leader:1,level:'standard'})
  const plan=s=>decide(api,s,'invest',api)
  function run(s,stopEarly=false) {
    const attacks=[], borders=[], before={}
    let steps=0
    while(!s.victory) {
      assert(++steps<800)
      if(s.pending){
        const p=s.pending,w=s.worlds[p.world]
        const r=api.autoConflict(s)
        if(p.attacker&&w.buildings.includes('beacon'))attacks.push({turn:s.turn,enemy:p.attacker,site:w.name,captured:r.captured})
        continue
      }
      if(s.report){api.dismissReport(s);continue}
      if(stopEarly&&s.factions[0].alignment===1)break
      for(const f of s.factions.slice(1)) {
        const {status}=api.relation(s,0,f.id)
        if(before[f.id]&&before[f.id]!==status)borders.push([s.turn,f.id,status])
        before[f.id]=status
      }
      const choice=plan(s)
      if(choice)assert(api.perform(s,choice).ok)
      else assert(api.endTurn(s))
    }
    api.assertCampaign(s)
    return {attacks,borders,...s.victory}
  }
  run(start,true)
  if(start.victory)return
  const save=JSON.stringify(start)
  const normal=run(JSON.parse(save))
  if(!normal.attacks.length)return
  const branches=[]
  const tryCommand=action=>{
    const copy=JSON.parse(save)
    const r=api.perform(copy,action)
    if(!r.ok)return
    const info=action.type==='jump'?{destination:start.worlds[action.world].name,firstStep:copy.worlds[api.fleetOf(copy,action.fleet).at].name}
      :{from:api.relation(start,0,action.other).trust,to:api.relation(copy,0,action.other).trust}
    branches.push({action,...info,...run(copy)})
  }
  for(const id of new Set(normal.attacks.map(a=>a.enemy)))tryCommand({type:'diplomacy',other:id,option:'aid'})
  for(const fleet of api.navy(start).filter(api.isArmed))for(const w of api.owned(start).filter(w=>w.buildings.includes('beacon'))){
    tryCommand({type:'jump',fleet:fleet.id,world:w.id})
  }
  return {seed,turn:start.turn,save:createHash('sha256').update(save).digest('hex').slice(0,16),normal,branches}
}

const dev=['ASTERION','ODYSSEY','WATCH',...Array.from({length:9},(_,i)=>String(i)),...['TALLIS','HARBOR'].flatMap(name=>Array.from({length:18},(_,i)=>name+'-'+(i+1)))]
const results=[]
await withVariant('proposal+recall',async (api,files)=>{
  for(const seed of dev) {
    const result=branches(api,seed)
    if(result)results.push(result)
  }
  const examples={}
  for(const mode of ['diplomacy','jump']) {
    const worth=b=>b.action.type===mode&&b.winner===0&&b.attacks.every(a=>!a.captured)
    const example=results.find(r=>r.normal.winner!==0&&r.branches.some(worth))||results.find(r=>r.normal.attacks.some(a=>a.captured)&&r.branches.some(worth))
    if(example)examples[mode]={...example,branches:example.branches.filter(b=>worth(b)||b.action.type!==mode)}
  }
  console.log(JSON.stringify({source,files,dev,attacked:results.length,examples},null,2))
})
