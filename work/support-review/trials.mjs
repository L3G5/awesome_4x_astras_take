import assert from 'node:assert/strict'
import {engine,jump,settle,study,jobs,build,merge,detach,seeds,write} from './harness.mjs'
export const stock=await engine()
const ark=t=>t.ships.some(u=>u.type==='colony')
const opposed=(g,s,id)=>g.relation(s,0,id).status==='war'
export function play(g,seed,style,level='standard',detail=false){
 const {mode,staff=true,reinforce='none',stack=0,role='push',scout=false,first=false,split=false,delay=0}=style
 const s=g.fresh(seed,role==='invest'?1:role==='voyage'?2:0,level),f=s.factions[0]
 const r={seed,turn:0,win:0,orders:0,battles:0,offense:0,defense:0,joined:0,withArk:0,reinforced:0,big:0,captured:0,capitals:0,lost:0,won:0,recapture:0,retired:0,pairs:0,missed:0,piled:0,marks:0,peak:0,first:null,peakNavy:0}
 const log=[],take={}
 const note=(...args)=>{if(detail)log.push([s.turn,...args])}
 function prepare(state,p){
   const pool=g.supportOptions(state)
   if(!pool?.capacity||reinforce==='first'&&s.turn!==1||reinforce==='none'||reinforce==='late'&&s.turn===1)return
   const candidates=pool.teams.filter(t=>reinforce==='all'||reinforce==='first'||!ark(t)).sort((a,b)=>g.power(b)-g.power(a))
   const ids=candidates.slice(0,pool.capacity).map(t=>t.id)
   if(!ids.length)return
   assert(g.sendSupport(s,ids))
   r.joined+=ids.length
   r.reinforced++
   r.withArk+=Number(ids.some(id=>ark(g.fleetOf(s,id))))
   note('reinforce',...ids)
 }
 function after(state,p,report){
   const w=s.worlds[p.world],sh=report.ships
   r.battles++
   r[p.attacker?'defense':'offense']++
   const n=sh.filter(u=>!u.side&&u.owner===0&&u.fleet).length
   r.peak=Math.max(r.peak,n)
   r.big+=Number(n>12)
   r.won+=Number(report.ourVictory)
   if(report.captured){
    if(p.attacker===0){
     r.captured++;take[w.id]=s.turn
     if(w.home>=0){r.capitals++;r.first??=s.turn}
    }else if(p.defender===0){
     r.lost++
     if((take[w.id]??-99)+1>=s.turn)r.recapture++
    }
   }
   note('battle',w.name,p.attacker,p.defender,n,sh.length-n,report.winner,report.captured)
 }
 function act(cmd){
   const prior=f.orders,res=g.step(s,cmd)
   r.orders+=prior-f.orders
   note(cmd.type,cmd.fleet??cmd.key??cmd.other,cmd.world??cmd.other??cmd.option)
   g.resolve(s,prepare,after)
   return res
 }
 function setup(){
  if(staff)for(const w of g.owned(s)){
   const focus=w.buildings.includes('yard')?'work':w.pop<4?'growth':w.charter==='industry'?'ore':w.charter==='learning'&&f.tech.length<12?'science':'balanced'
   if((w.staff?.focus||'balanced')!==focus)act(jobs(w.id,focus))
  }
 }
 function pressure(){
   const own=g.navy(s)
   r.peakNavy=Math.max(r.peakNavy,g.capacityUsed(s,0))
   for(const w of s.worlds){
    if(w.owner<=0||!opposed(g,s,w.owner))continue
    for(const origin of g.pathsFrom(s,w.id)){
     const armed=own.filter(t=>t.at===origin&&g.isArmed(t))
     if(armed.length<2)continue
     const single=Math.max(...armed.map(g.power)),all=armed.reduce((v,t)=>v+g.power(t),0)
     const defenders=g.at(s,w.id).filter(t=>t.owner===w.owner&&g.isArmed(t)).reduce((v,t)=>v+g.power(t),0)
     r.pairs++
     if(single<=defenders&&defenders<all){r.missed++;note('underestimate',origin,w.id,single,defenders,all)}
    }
   }
 }
 while(!s.victory){
   setup()
   if(s.turn===1&&first){
    act(study('drive'))
    if(first==='gate')act(jump(1,3))
    if(first==='full')act(jump(1,3))
    if(first!=='full'&&f.orders>=2){
      act(jump(2,1));act(settle())
    }
   }
   if(s.turn<=stack){
     if(!f.research){
       const action=g.order(s,role)
       if(action?.type==='research')act(action)
     }
     for(const w of g.owned(s)){
       for(const key of [w.id===0?(scout?'scout':'frigate'):'yard','frigate','market','mine']){
         if(!g.blueprint(s,w,key).reason){act(build(key,w.id));break}
       }
     }
     if(f.orders&&s.turn===2&&first==='gate'&&g.fleetOf(s,1)?.at===3)act(jump(1,0))
     if(f.orders&&s.turn===2&&first==='full'&&g.fleetOf(s,2)?.at===3){
      act(jump(2,1))
      if(f.orders)act(settle())
     }
     for(let i=0;i<3&&f.orders;i++){
       const home=g.navy(s).filter(t=>t.at===0&&!ark(t))
       const lead=home.find(t=>g.isArmed(t))
       const add=home.find(t=>t!==lead&&lead&&t.ships.length+lead.ships.length<=12)
       if(!add||split)break
       act(merge(lead.id,add.id))
     }
   }else{
     for(let i=0;!s.victory;i++){
       assert(i<56)
       const command=g.order(s,role)
       if(!command)break
       if(split&&command.type==='merge'){
         const fleet=g.fleetOf(s,command.fleet)
         const target=legalAttack(g,s,fleet)
         if(target){act(target);continue}
       }
       act(command)
       if(!s.victory&&['jump','settle','build'].includes(command.type))setup()
     }
   }
   if(s.victory)break
   pressure()
   const prior=s.turn
   g.advance(s,prepare,after)
   if(s.turn>prior)r.retired+=s.history.filter(t=>t.turn===s.turn&&t.text.startsWith('Unpaid crew.')).length
 }
 r.turn=s.turn
 r.win=Number(!s.victory.winner)
 r.marks=f.marks
 r.reason=s.victory.reason
 r.winner=s.victory.winner
 r.orders+=r.joined
 if(detail)r.log=log
 g.reload(s)
 return r
}
function legalAttack(g,s,fleet){
 if(!fleet?.moves)return
 const options=g.neighbors(s,fleet.at,0).filter(id=>{
   const w=s.worlds[id]
   return w.owner>0&&opposed(g,s,w.owner)&&!g.flight(s,fleet,id).reason
 })
 if(options.length)return jump(fleet.id,options[0])
}
export const scenarios={
 groupBare:{first:'settle',stack:5,split:true},groupBalanced:{first:'settle',stack:5,split:true,staff:false,reinforce:'safe'},convoyBare:{first:'full',reinforce:'first',stack:2},convoyBalanced:{first:'full',staff:false,reinforce:'all',stack:2},waitAll:{first:'settle',stack:5,reinforce:'safe'},
 plain:{staff:false},industry:{},assist:{reinforce:'safe'},select:{reinforce:'late'},pair:{reinforce:'safe',split:true},
 convoy:{first:'full',reinforce:'all',stack:2},wait:{first:'settle',stack:5},group:{first:'settle',stack:5,reinforce:'safe',split:true},
 voyage:{role:'voyage'},escorted:{role:'voyage',reinforce:'safe'},invest:{role:'invest'}
}
export function summarize(rows){
 const total=k=>rows.reduce((v,r)=>v+r[k],0),avg=k=>+(total(k)/rows.length).toFixed(2)
 return {n:rows.length,w:total('win'),turn:avg('turn'),fights:avg('battles'),captured:avg('captured'),lost:avg('lost'),
    attacks:total('offense'),joint:total('reinforced'),arks:total('withArk'),over12:total('big'),max:Math.max(...rows.map(t=>t.peak)),pairs:total('pairs'),missed:total('missed'),flips:total('recapture'),unpaid:total('retired'),marks:avg('marks')}
}
