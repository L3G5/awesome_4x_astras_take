import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {decide,styles} from './players.mjs'

const count = (list,pred) => list.filter(pred).length
const hash=s=>createHash('sha256').update(JSON.stringify(s)).digest('hex').slice(0,12)

export function game(api,baseline,{seed,level,style,trace=false,validate=false}) {
  const leader=styles[style]
  assert(leader!=null,style)
  const s=api.createCampaign({seed,leader,level})
  const p=s.factions[0]
  const result={level,style,seed,leader,orders:0,available:0,peace:0,trade:0,build:0,
    align:null,levelTwo:null,attackNetwork:0,hostileRace:0,falls:0,holds:0,overlap:0,
    minor:0,flip:0,back:0,chains:0,longest:0,battles:0,interactive:0,duel:0,first:null,guarded:0,coloniesLost:0,
    coloniesTaken:0,cities:0,defense:0,peak:0,attempts:0,garrisonWin:0,armedDefense:0,
    activeThreat:0,flagship:null,damage:0,commandable:0}
  const {assertCampaign,at,navy,owned,stats,isArmed,hostile,power,flight,relation}=api
  const lastTake=new Map(), streak=new Map(), interrupted=new Map()
  const log=(...args)=>{if(trace)console.error(s.turn,...args)}
  let steps=0
  try {
    while(!s.victory) {
      assert(++steps<800,'stalled')
      if (validate && (s.pending || s.report || steps%25===0)) assertCampaign(s)
      if (s.pending) {
        const q=s.pending, w=s.worlds[q.world], defend=q.attacker!==0
        const beacon=w.buildings.includes('beacon')
        const verify=validate&&!result.battles?JSON.parse(JSON.stringify(s)):null
        const report=api.autoConflict(s)
        if(verify){api.autoConflict(verify);assert.equal(hash(s),hash(verify))}
        result.battles++
        const sides = [0,1].map(side=>report.ships.filter(u=>u.side===side))
        const defense = sides[defend?0:1]
        const minor=q.invasion && !q.defend.length && defense.length===1
        if (minor) result.minor++
        else {
          result.interactive++
          const n=(interrupted.get(s.turn)||0)+1
          interrupted.set(s.turn,n)
          result.peak=Math.max(result.peak,n)
        }
        if(q.defender!==4) result.first??=s.turn
        if (q.invasion) {
          result.attempts++
          if (!report.captured && !q.defend.length) result.garrisonWin++
          if (q.defend.length && defense.some(u=>u.fleet&&!['colony','scout'].includes(u.type))) result.armedDefense++
          if (defend) {
            result.defense++
            if (p.alignment>0 || result.levelTwo) result.attackNetwork++
            if (beacon) {
              result.activeThreat++
              if(report.captured) result.falls++
              else result.holds++
            }
          }
          if (report.captured) {
            result[defend?'coloniesLost':'coloniesTaken']++
            const age=s.turn-(lastTake.get(w.id)??-10)
            if(age===0) result.flip++
            if(age<=1) result.back++
            const run=age<=1?streak.get(w.id)+1:1
            if(run===3) result.chains++
            streak.set(w.id,run)
            result.longest=Math.max(result.longest,run)
            lastTake.set(w.id,s.turn)
          }
        }
        const value=sides.map(team=>team.reduce((v,u)=>v+api.SHIPS[u.type].power*u.before/u.maxHp,0))
        if (Math.min(...value)>=.5*Math.max(...value)) result.duel++
        const ours=sides[0].filter(u=>u.fleet)
        result.damage+=ours.reduce((n,u)=>n+Math.max(0,u.before-u.hp),0)
        if(ours.length>=2 && sides[1].length>=2)result.commandable++
        log(defend?'defended':'attacked',w.name, 'against',report.enemy,'ships',sides.map(a=>a.length).join('/'),report.ourVictory?'win':'loss',beacon?'BEACON':'',minor?'minor':'')
        continue
      }
      if (s.report) { api.dismissReport(s);continue }
      assert(s.phase==='player'&&s.acting===0)
      const ours=owned(s),sites=ours.filter(w=>w.buildings.includes('beacon'))
      if (sites.length>=2) result.levelTwo??=s.turn
      if (p.alignment>0) result.align??=s.turn
      const action=decide(api,s,style,baseline)
      if(action) {
        const before=p.orders,r=api.perform(s,action)
        assert(r.ok,JSON.stringify({action,r}))
        result.orders+=before-p.orders
        if(action.option==='trade')result.trade++
        if(action.option==='peace')result.peace++
        if(action.type==='build')result.build++
        continue
      }
      result.available+=p.orders
      if (sites.length>=2 && s.factions.some(f=>f.id&&!f.eliminated&&hostile(s,0,f.id))) result.hostileRace++
      if (trace && s.turn>=8) {
        const rivals=s.factions.slice(1).filter(f=>!f.eliminated).map(f=>{
          const r=relation(s,0,f.id)
          const controls=navy(s,f.id).filter(isArmed).map(team=>{
            const routes=sites.map(w=>api.route(s,team,w.id)?.length??Infinity)
            return team.at+'~'+Math.round(power(team))+':'+(Math.min(...routes)<100?Math.min(...routes):'-')
          })
          return [f.id,r.status,r.trust,f.alignment,'vs'+s.factions.slice(1).filter(o=>!o.eliminated&&hostile(s,o.id,f.id)).map(o=>o.id).join(''),controls.join(',')].join('/')
        })
        log('align',p.alignment,'sites',sites.map(w=>w.id).join(','),'|',rivals.join(' | '))
      }
      if(validate) {
        for(const team of s.fleets) {
          if(hostile(s,team.owner,s.worlds[team.at].owner) || at(s,team.at).some(t=>hostile(s,t.owner,team.owner)))result.overlap++
        }
      }
      assert(api.endTurn(s))
    }
    assertCampaign(s)
    const score=stats(s)
    return {...result,...s.victory,won:s.victory.winner===0,cities:score.colonies,score:score.score,
      ordersAvailable:result.orders+result.available,final:hash(s),survey:p.surveyed.length}
  } catch(e) {
    console.error('Failure', {seed,style,level,turn:s.turn,steps})
    throw e
  }
}

const sum=(rows,key)=>rows.reduce((n,r)=>n+Number(r[key]),0)
const avg=(rows,key)=>+(sum(rows,key)/rows.length).toFixed(2)
export function summarize(rows) {
  const races=rows.filter(r=>r.align)
  return {
    n:rows.length,wins:sum(rows,'won'),alignWins:count(rows,r=>r.won&&r.reason==='Alignment'),
    conquestWins:count(rows,r=>r.won&&r.reason==='Dominion'),victoriesOnTime:count(rows,r=>r.reason==='Legacy'),
    turn:avg(rows,'turn'),firstWar:count(rows,r=>r.first),battle:avg(rows,'battles'),prompt:avg(rows,'interactive'),
    paired:avg(rows,'commandable'),near:avg(rows,'duel'),peak:Math.max(...rows.map(r=>r.peak)),minor:sum(rows,'minor'),
    captures:sum(rows,'coloniesTaken')+sum(rows,'coloniesLost'),invasions:sum(rows,'attempts'),
    held:sum(rows,'attempts')-sum(rows,'coloniesLost')-sum(rows,'coloniesTaken'),
    fleetDefense:sum(rows,'armedDefense'),instant:sum(rows,'flip'),repeated:sum(rows,'back'),
    chains:sum(rows,'chains'),longest:Math.max(...rows.map(r=>r.longest)),
    loop:count(rows,r=>r.chains>0),burst:count(rows,r=>r.peak>=4),
    starts:races.length,opposed:count(races,r=>r.hostileRace),attacked:count(rows,r=>r.activeThreat),
    defended:sum(rows,'holds'),lost:sum(rows,'falls'),overlap:sum(rows,'overlap'),
    spent:Math.round(sum(rows,'orders')*100/sum(rows,'ordersAvailable'))
  }
}
