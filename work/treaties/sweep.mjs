import assert from 'node:assert/strict'
import {source,fresh,reload,rivals,pact,allowed,deal,action,advance} from './game.mjs'
import {stats,relation} from '../../src/campaign/state.js'
import {order} from '../balance/style.mjs'
import {autoConflict} from '../../src/campaign/conflict.js'
import {dismissReport} from '../../src/campaign/turns.js'
const count=Number(process.argv[2]||24),prefix=process.argv[3]||'SOUND'
const modes=['plain','once','natural','none','early','late','known','pilot','loop']
const examples={}
function trial(params,mode){
  const s=fresh(params),f=s.factions[0],prior=new Set()
  const t={wins:0,orders:0,aid:0,peace:0,trade:0,fees:0,repeats:0,interruptions:0,assaults:0,fall:0,instant:0,protected:0,possible:0,clipped:0,capped:0,ready:0,foregone:0,markets:0}
  function note(key,id,extra={}) {
    if(!examples[key])examples[key]={...params,mode,turn:s.turn,id,relation:{...pact(s,id)},...extra}
  }
  const defaultOrder=()=>order(s,params.style,id=>{
    if(mode==='none'||mode==='loop')return false
    if(mode==='once'&&prior.has(id))return false
    if(mode==='natural')return allowed(s,id,'trade')
    return true
  })
  function policy(){
    const next=defaultOrder()
    if(['research','rank','discover','settle'].includes(next?.type)){
      if(mode==='pilot'&&next.key==='embassy')return {...next,key:'pilot'}
      return next
    }
    if(!f.orders)return
    const contacts=rivals(s)
    if(mode==='loop'){
      for(const id of contacts){
        const r=pact(s,id)
        if(allowed(s,id,'endTrade'))return deal(id,'endTrade')
        if(f.orders>=2&&allowed(s,id,'trade'))return deal(id,'trade')
        if(f.orders>=3&&r.trust<15&&!(s.turn<r.tradeAfter)&&f.credits>=40&&allowed(s,id,'aid'))return deal(id,'aid')
      }
    }
    if(['early','late','known'].includes(mode)&&(mode==='early'||f.alignment>=1)&&f.credits>=75){
      const fighting=i=>contacts.some(j=>i!==j&&relation(s,i,j).status==='war')
      const id=contacts.find(i=>pact(s,i).status==='trade'&&pact(s,i).trust<60&&allowed(s,i,'aid')&&(mode!=='known'||fighting(i)))
      if(id)return deal(id,'aid')
    }
    return next
  }
  function battle(p,r){
    t.interruptions++
    if(p.defender===0&&p.invasion){t.assaults++;t.fall+=Number(r.captured)}
  }
  function rank(){
    if(s.admiral.xp>=14)t.seat??=s.turn
    if(s.admiral.xp>=28)t.high??=s.turn
  }
  while(!s.victory){
    rank()
    if(s.turn>=11)for(const id of rivals(s)){
      const r=pact(s,id)
      if(allowed(s,id,'aid')){
        t.possible++
        if(r.trust>75){t.clipped++;if(mode==='plain')note('limited',id)}
        if(r.trust===100){t.capped++;if(mode==='plain')note('full',id)}
      }
      if(allowed(s,id,'endTrade')){
        t.ready++
        if(s.factions[id].alignment>=4&&stats(s,id).beacons>=3){t.foregone++;if(mode==='plain')note('tooLate',id)}
      }
    }
    if(s.turn===14){t.xp14=s.admiral.xp;t.cash14=f.credits;t.paid14=t.fees;t.partners14=stats(s).partners;t.trade14=t.trade}
    const signed=[]
    for(let i=0;;i++){
      assert(i<60)
      const cmd=policy()
      if(!cmd)break
      if(cmd.type==='diplomacy'){
        t.orders++
        const {option,other}=cmd
        if(option in t)t[option]++
        if(option==='trade'){
          if(prior.has(other))t.repeats++
          prior.add(other)
          signed.push([other,pact(s,other).truce])
        }
        const cash=f.credits
        action(s,cmd)
        t.fees+=cash-f.credits
      }else{
        if(cmd.type==='build'&&cmd.key==='market')t.markets++
        action(s,cmd)
        if(s.pending){const p=s.pending;const r=autoConflict(s);battle(p,r);dismissReport(s)}
      }
      rank()
      if(s.victory)break
    }
    const turn=s.turn
    if(!s.victory)advance(s,battle)
    for(const [id,truce] of signed){
      const r=pact(s,id)
      if(r.status!=='trade'&&r.since===turn){
        t.instant++
        t.protected+=Number(truce>turn+1)
        if(mode==='plain')note('immediate',id,{signed:turn})
      }
    }
  }
  reload(s)
  t.wins=Number(s.victory.winner===0);t.turn=s.turn
  t.earnedHigh=Number(!!t.high)
  return t
}
const output={source,count,prefix,summary:{},examples}
for(const style of ['invest','voyage'])for(const mode of modes){
  const rows=Array.from({length:count},(_,i)=>trial({style,seed:prefix+'-'+(i+1)},mode))
  const total=key=>rows.reduce((n,r)=>n+(r[key]||0),0)
  const avg=key=>+(total(key)/rows.filter(x=>x[key]!=null).length).toFixed(2)
  const q={}
  for(const key of ['wins','trade','aid','orders','peace','repeats','instant','protected','interruptions','assaults','fall','possible','clipped','capped','ready','foregone','earnedHigh'])q[key]=total(key)
  for(const key of ['turn','seat','high','xp14','cash14','partners14','paid14','trade14','fees','markets'])q[key]=avg(key)
  output.summary[style+'/'+mode]=q
  console.error(style,mode,q.wins,q.earnedHigh,q.high,q.trade,q.repeats,q.instant,q.assaults,q.possible,q.clipped,q.capped)
}
console.log(JSON.stringify(output,null,2))
