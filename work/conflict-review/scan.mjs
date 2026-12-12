import {load,campaign,copy,fingerprints} from './core.mjs'
import assert from 'node:assert/strict'
const a=await load()
const source=fingerprints()
const number=Number(process.argv[2]||36)
const record={games:0,encounters:0,counts:{},examples:{}}
for(let i=1;i<=number;i++)for(const style of ['auto','invest','march','quiet','voyage','push'])for(const level of ['standard','calm','fierce']){
  const params={seed:'SWELL-'+i,level,style}
  record.games++
  const s=campaign(a,params,s=>{
    const p=s.pending,w=s.worlds[p.world], c=a.encounter(s)
    const desc={...params,turn:s.turn,world:w.id,owner:w.owner,attacker:p.attacker,defender:p.defender,inv:p.invasion,groups:[0,1].map(side=>c.ships.filter(u=>u.side===side).map(u=>u.owner))}
    const log=(key,extra={})=>{
      record.counts[key]=(record.counts[key]||0)+1
      if(!record.examples[key]){
        const value={...desc,...extra}
        record.examples[key]=value
        console.error(key,JSON.stringify(value))
        a.assertCampaign(copy(s))
      }
    }
    record.encounters++
    const blue=c.ships.filter(u=>!u.side)
    const captured=a.at(s,w.id).filter(t=>t.owner!==p.attacker&&!p.defend.includes(t.id))
    const mixed=p.invasion&&p.attacker!==0&&p.defender!==0
    if(mixed)log('visitor')
    if(p.attacker && new Set(blue.map(u=>u.owner)).size>1)log('joint')
    if(p.attacker&&p.defender&&!p.invasion) log('bystander')
    if(s.turn===40)log('lastTurn')
    for(const key of [...p.attack,...p.defend]) {
      const f=a.fleetOf(s,key)
      if(f.owner===4)continue
      const safe=a.refuge(s,f.owner,key===p.lead?p.from:undefined)
      if(safe===null){if(!f.owner)log('stranded');continue}
      const dest=s.worlds[safe]
      if(dest.owner!==-1&&dest.owner!==f.owner&&a.relation(s,f.owner,dest.owner).status!=='trade')
        log(!f.owner?'illegalPlayer':'illegalRival',{fleet:key,side:f.owner,safe,border:a.relation(s,f.owner,dest.owner).status})
      if(!a.known(s,safe,f.owner))log('unknown',{key,safe})
    }
    const check=copy(s)
    const xp=check.admiral.xp
    const r=a.autoConflict(check)
    if(r.winner===-1) log(p.attacker?'defenseDraw':'attackDraw',{reason:r.reason,won:r.ourVictory,xp:check.admiral.xp-xp})
    if(mixed&&r.captured) log('visitorLoss',{falls:r.falls,desc:c.desc,log:check.history[0].text})
    if(p.attacker&&blue.some(u=>u.fleet&&u.owner!==0)&&r.ships.some(u=>!u.side&&u.fleet&&u.owner!==0&&!u.hp))
      log('foreignDead',{actual:r.ships.filter(u=>u.owner===0&&u.fleet&&!u.hp).length,log:check.history[0].text})
    if(p.invasion&&r.captured) {
      const guests=captured.filter(t=>a.relation(s,t.owner,p.attacker)?.status==='peace')
      if(guests.length)log('closedAtTransfer',{third:guests.map(t=>t.owner)})
      if(guests.some(t=>a.fleetOf(check,t.id)?.at===p.world))
        log('closedAfterCapture',{third:guests.map(t=>t.owner)})
    }
    if(p.invasion&&r.captured&&w.owner===0&&a.owned(s).length===1&&r.falls.length)
      log('lastFallback',{falls:r.falls,ark:a.navy(check).some(f=>f.ships.some(u=>u.type==='colony'))})
  })
}
console.log(JSON.stringify({source,...record},null,2))
