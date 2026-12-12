import {load,campaign,fingerprints} from './core.mjs'
import {isolate} from './isolate.mjs'
import {visitors} from './visitors.mjs'
const n=Number(process.argv[2]||12)
const source=fingerprints()
const samples=[]
for(let i=1;i<=n;i++)for(const level of ['standard','calm','fierce'])for(const style of ['auto','invest','march','quiet','voyage','push'])samples.push({style,level,seed:'SWELL-'+i})
const records={}
function run(a,files,rule) {
  const rows=[]
  const examples={}
  for(const params of samples) {
    const visits=new Set(),ours=new Set(),impossible=new Set()
    let battles=0,closed=0,contested=0
    const check=s=>{
      for(const f of s.fleets.filter(f=>f.owner<4)){
        const w=s.worlds[f.at]
        if(a.hostile(s,f.owner,w.owner)||a.at(s,w.id).some(o=>a.hostile(s,o.owner,f.owner))) {
          if(!s.pending||s.pending.world!==w.id)impossible.add([f.id,w.id].join('/'))
        }
        if(w.owner<0||w.owner===f.owner||a.relation(s,f.owner,w.owner).status!=='peace')continue
        const key=[f.id,w.id,w.owner].join('/')
        visits.add(key)
        if(!f.owner)ours.add(key)
        if(!examples[f.owner?'third':'player'])examples[f.owner?'third':'player']={...params,turn:s.turn,fleet:f.id,guest:f.owner,world:w.id,host:w.owner}
      }
    }
    const s=campaign(a,params,s=>{
      battles++
      a.assertCampaign(s)
      const p=s.pending,used={}
      for(const key of [...p.attack,...p.defend]){
        const f=a.fleetOf(s,key)
        if(f.owner===4)continue
        const dest=a.refuge(s,f.owner,key===p.lead?p.from:undefined)
        if(dest===null)continue
        if(used[dest]!==undefined&&a.hostile(s,f.owner,used[dest])){
          contested++
          if(!examples.contested)examples.contested={...params,turn:s.turn,world:p.world,dest}
        }
        used[dest]=f.owner
        const owner=s.worlds[dest].owner
        if(owner>=0&&owner!==f.owner&&a.relation(s,f.owner,owner).status!=='trade')closed++
      }
    },s=>{check(s)})
    check(s)
    if(impossible.size)console.error('Overlap',rule,params,[...impossible])
    rows.push({turn:s.turn,win:s.victory.winner===0,winner:s.victory.winner,battles,visits:visits.size,ours:ours.size,
      violation:Number(!!visits.size),closed,contested,impossible:impossible.size})
  }
  const summarize=rows=>{
    const total=key=>rows.reduce((n,r)=>n+Number(r[key]),0)
    return Object.fromEntries(Object.keys(rows[0]).filter(k=>k!=='winner').map(k=>[k,total(k)]))
  }
  const core=records.control?.rows??rows
  const result={files,examples,count:rows.length,...summarize(rows),
    switchedWinner:rows.filter((r,i)=>r.winner!==core[i].winner).length,
    switchedWin:rows.filter((r,i)=>r.win!==core[i].win).length}
  records[rule]={rows,result}
  console.error(rule,JSON.stringify({...result,files:undefined,examples:undefined}))
}
const live=await load()
const integrated=live.refuge.toString().includes('canLand')
for(const rule of ['control','safe','conquest','full']){
  if(rule===(integrated?'conquest':'control'))run(live,source,rule)
  else await isolate(edit=>{
    if(integrated){
      // Undo only the reviewed passage changes in the temporary module.
      const changes=[]
      visitors('conquest')((...args)=>changes.push(args))
      for(const [path,from,to] of changes.reverse())edit(path,to,from)
    }
    visitors(rule)(edit)
  },async(a,f)=>run(a,f,rule))
}
console.log(JSON.stringify({source,n,results:Object.fromEntries(Object.entries(records).map(([k,v])=>[k,v.result]))},null,2))
