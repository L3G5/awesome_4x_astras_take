import {load,copy,fingerprints} from './core.mjs'
import assert from 'node:assert/strict'
const a=await load()
const sample={}
function attempt(s,params,world,who,visitor) {
  const c=copy(s),moves=[]
  function act(cmd){
    if(!a.perform(c,cmd).ok)return false
    moves.push(cmd)
    return true
  }
  const deal=(other,option)=>act({type:'diplomacy',option,other})
  const ally=world.owner
  if(a.relation(c,0,ally).status!=='trade'){
    if(a.relation(c,0,ally).trust<15&&!deal(ally,'aid'))return
    if(!deal(ally,'trade'))return
  }
  if(!a.hostile(c,0,who)&&!deal(who,'war'))return
  const team=a.fleetOf(c,visitor.id)
  while(team.at!==world.id){
    if(!act({type:'jump',fleet:team.id,world:world.id})||c.pending)return
  }
  assert(a.endTurn(c))
  while(c.pending) {
    a.assertCampaign(c)
    const p=c.pending
    const cfg=a.encounter(c), mixed=p.invasion&&p.attacker!==0&&p.defender!==0
    const r=a.autoConflict(c)
    if(mixed) {
      const deaths=r.ships.filter(u=>u.fleet&&!u.side&&!u.hp)
      const foreign=deaths.filter(u=>u.owner!==0)
      const value={...params,turn:s.turn,world:p.world,name:world.name,owner:p.defender,attacker:p.attacker,commands:moves,
        groups:[0,1].map(side=>r.ships.filter(u=>u.side===side).map(u=>u.owner)),captured:r.captured,ours:deaths.length-foreign.length,foreign:foreign.length,
        desc:cfg.desc,log:c.history[0].text}
      for(const key of ['visitor',r.captured?'lost':'held',...(foreign.length?['foreignDeaths']:[])]){
        if(sample[key])continue
        sample[key]=value
        console.error(key,JSON.stringify(value))
      }
      return
    }
    a.dismissReport(c)
  }
}
for(let i=1;i<=24&&(!sample.foreignDeaths||!sample.lost||!sample.held);i++)for(const style of ['voyage','invest','quiet','march']) {
  const params={style,seed:'STAND-'+i,level:'standard'}
  const s=a.createCampaign({seed:params.seed,leader:a.styles[style],level:params.level})
  let last=0
  while(!s.victory){
    if(s.pending){a.autoConflict(s);continue}
    if(s.report){a.dismissReport(s);continue}
    if(s.turn!==last&&s.turn>=6) {
      last=s.turn
      for(const w of s.worlds.filter(w=>w.owner>0&&a.known(s,w.id)&&a.relation(s,0,w.owner).status!=='war')){
        for(const who of s.factions.slice(1).filter(f=>a.hostile(s,w.owner,f.id)).map(f=>f.id)){
          const near=a.pathsFrom(s,w.id).some(n=>a.at(s,n).some(t=>t.owner===who&&a.isArmed(t)))
          if(!near)continue
          for(const team of a.navy(s).filter(t=>t.moves&&!t.ships.some(u=>u.type==='colony')))attempt(s,params,w,who,team)
        }
      }
    }
    const cmd=a.decide(a,s,style,a)
    if(cmd)assert(a.perform(s,cmd).ok)
    else assert(a.endTurn(s))
  }
}
console.log(JSON.stringify({source:fingerprints(),sample},null,2))
