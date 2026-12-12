import {fresh,action,reload,pact,advance,deal,finish,allowed,rivals} from './game.mjs'
import {order} from '../balance/style.mjs'
import {stats,owned,blueprint,relation} from '../../src/campaign/state.js'
import {autoConflict} from '../../src/campaign/conflict.js'
import {dismissReport} from '../../src/campaign/turns.js'
const counts={}
function note(kind,...args){
  counts[kind]=(counts[kind]||0)+1
  if(counts[kind]<5)console.log(kind,...args)
}
for(const style of ['invest','voyage'])for(let index=1;index<=24;index++){
 const seed='SOUND-'+index
 const s=fresh({style,seed})
 while(!s.victory) {
   const f=s.factions[0],contacts=rivals(s)
   const early=[]
   if(s.turn>=11)for(const id of contacts){
     const r=pact(s,id),opp=s.factions[id]
     const known=contacts.find(i=>i!==id&&relation(s,id,i).status==='war')
     const sig=[style,seed,s.turn,id,r.trust,r.truce,known]
     if(allowed(s,id,'aid')&&r.trust===100)note('capped',...sig)
     if(r.status!=='trade')continue
     if(r.truce>s.turn+1)note('protected',...sig)
     if(opp.alignment===3&&stats(s,id).beacons>=3&&r.truce<=s.turn+1){
       const b=reload(s)
       advance(b)
       if(!b.victory&&b.factions[id].alignment===4&&allowed(b,id,'endTrade')){
         const c=reload(b)
         action(c,deal(id,'endTrade'))
         advance(b);advance(c)
         if(b.victory?.winner===id&&c.victory?.winner===id)note('closing',...sig)
       }
     }
     if(f.alignment>0&&known&&r.trust<60&&r.trust>=35&&allowed(s,id,'aid')){
       const a=reload(s),b=reload(s)
       action(a,deal(id,'aid'))
       const ai=finish(a,style),bi=finish(b,style)
       if(!ai.winner&&bi.winner)note('pivot',...sig,ai.turn,bi.turn,ai.events.length,bi.events.length)
     }
   }
   while(!s.victory){
     const cmd=order(s,style)
     if(!cmd)break
     if(cmd.option==='trade'&&s.turn>=10){
       const id=cmd.other
       const site=owned(s).find(w=>!blueprint(s,w,'market').reason)
       if(site){
         const no=reload(s),buy=reload(s),yes=reload(s)
         action(yes,cmd)
         action(buy,{type:'build',world:site.id,key:'market'})
         const rate=stats(yes).credits-stats(no).credits
         const sig=[style,seed,s.turn,id,site.id,pact(s,id).truce,JSON.stringify(early)]
         let paid=0
         const diff=[]
         while(diff.length<4&&!yes.victory&&!buy.victory&&!no.victory){
           advance(no);advance(buy);advance(yes)
           if(pact(yes,id).status==='trade')paid++
           const m=which=>which.factions[0].credits-no.factions[0].credits
           diff.push([m(yes),m(buy)])
         }
         if(rate===20&&diff.length===4&&paid===4&&diff.at(-1)[0]===65)note('stable',...sig,JSON.stringify(diff))
         if(rate===20&&diff.length>=3&&paid===0&&pact(s,id).truce>s.turn+1)note('immediate',...sig,JSON.stringify(diff))
       }
     }
     early.push(cmd)
     action(s,cmd)
     if(s.pending){autoConflict(s);dismissReport(s)}
   }
   if(!s.victory)advance(s)
 }
}
console.log(counts)
