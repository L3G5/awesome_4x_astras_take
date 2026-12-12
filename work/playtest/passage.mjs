import {withVariant,source} from './sandbox.mjs'
import {decide,styles} from './players.mjs'
import assert from 'node:assert/strict'

function first(api,baseline,{level,style,seed}) {
  const s=api.createCampaign({seed,leader:styles[style],level})
  let steps=0
  while(!s.victory) {
    assert(++steps<800)
    if(s.pending){api.autoConflict(s);continue}
    if(s.report){api.dismissReport(s);continue}
    for(const team of s.fleets) {
      const w=s.worlds[team.at]
      const visitors=api.at(s,w.id).map(t=>[t.id,t.owner,t.moves])
      if(api.hostile(s,team.owner,w.owner) || visitors.some(([,id])=>api.hostile(s,team.owner,id))) {
        const owners=Array.from(new Set([w.owner,...visitors.map(([,id])=>id)])).filter(i=>i>=0)
        const relations={}
        for(const a of owners)for(const b of owners)if(a<b)relations[a+'-'+b]=api.relation(s,a,b)
        return {level,style,seed,turn:s.turn,world:w.id,name:w.name,owner:w.owner,visitors,relations,log:s.history.filter(e=>e.turn>=s.turn-2).slice(-6)}
      }
    }
    const action=decide(api,s,style,baseline)
    if(action)assert(api.perform(s,action).ok)
    else assert(api.endTurn(s))
  }
}
const examples=[]
await withVariant('control',async baseline=>{
  for(const [name,level,style] of [['control','calm','auto'],['proposal','standard','invest'],['proposal','standard','voyage']]){
    await withVariant(name,async api=>{
      for(let i=1;i<=32;i++){
        const example=first(api,baseline,{seed:'KEEL-'+i,level,style})
        if(example) {console.error(JSON.stringify(example));examples.push({name,...example});break}
      }
    })
  }
})
console.log(JSON.stringify({source,examples},null,2))
