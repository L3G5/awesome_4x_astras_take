import {fresh,step,advance,jump,build,here,source,reload,snapshot} from './core.mjs'
import {owned,navy,stats,blueprint} from '../../src/campaign/state.js'
import {tradeReason} from '../../src/campaign/actions.js'
import {writeFileSync} from 'node:fs'
function tryRun(seed,level,plan){
 const s=fresh(seed,0,level),f=s.factions[0],history=[],collapsed=[]
 let stranded=null
 const play=c=>{history.push([s.turn,c]);step(s,c)}
 play(jump(2,1))
 play(jump(1,2))
 play(jump(3,2))
 play(jump(3,25))
 while(!s.victory){
   const home=owned(s).length!==0
   if(home&&navy(s).some(t=>t.id===1&&t.at===2&&t.moves)&&s.turn===2)play(jump(1,27))
   if(home&&plan)for(const o of s.factions.slice(1)){
     if(!tradeReason(s,0,o.id,'aid'))play({type:'diplomacy',other:o.id,option:'aid'})
   }
   if(home&&plan>1&&s.turn>=5&&f.orders&&!s.worlds[0].project){
     const p=plan===2?'scout':'frigate'
     if(!blueprint(s,s.worlds[0],p).reason)play(build(p))
   }
   if(!home&&f.credits<15){
     stranded??=reload(s)
     collapsed.push({turn:s.turn,cash:f.credits,net:stats(s).credits,orders:f.orders,teams:navy(s).length,ark:navy(s).filter(t=>t.ships.some(u=>u.type==='colony')).map(t=>s.worlds[t.at].name)})
   }
   advance(s)
 }
 return {stranded,collapsed,history,victory:s.victory,any:!owned(s).length}
}
const n=Number(process.argv[2]||16)
let total=0,defeated=0,low=0,best=null
for(const level of ['standard','fierce'])for(const plan of [0,1,2,3])for(let i=0;i<n;i++){
 const seed=i?'TENDER-'+i:'ASTERION'
 const r=tryRun(seed,level,plan)
 total++
 defeated+=Number(r.any)
 if(!r.collapsed.length)continue
 low++
 if(!best||r.collapsed.length>best.collapsed.length)best={seed,level,plan,...r}
}
if(best){
 const {stranded}=best
 best.state=snapshot(stranded)
 best.ships=navy(stranded).map(t=>({at:stranded.worlds[t.at].name,count:t.ships.length,types:t.ships.map(u=>u.type)}))
 if(process.argv.includes('--save'))writeFileSync(new URL('stranded.json',here),JSON.stringify(stranded))
 delete best.stranded
}
console.log(JSON.stringify({source,total,defeated,low,best},null,2))
