// The three human-like scripts see charted systems and current sensor contacts.
// They use their own build priorities, choose a skill and finish one order at a time.
import { availableRank, navy, owned, isArmed, power, has, stats, blueprint, researchOptions,
  relation, settleReason, sensor, at, flight, health } from '../../src/campaign/state.js'
import { discoveryReason, tradeReason } from '../../src/campaign/actions.js'
import { nextOrder } from '../../src/campaign/rivals.js'

const agendas = {
  invest: ['physics','bios','forge','optics','harmonics','beacon','shield','drive','guilds','network','cruiser','lances','carrier','slip'],
  voyage: ['drive','bios','physics','forge','slip','shield','optics','harmonics','beacon','guilds','network','cruiser','lances','carrier'],
  push: ['drive','shield','cruiser','lances','bios','forge','physics','carrier','guilds','network','optics','harmonics','beacon','slip'],
}
const ark = f => f.ships.some(u => u.type === 'colony')
const first = list => list.sort((a,b) => b.merit - a.merit)[0]
const jump = (f,w) => ({type:'jump',fleet:f.id,world:w.id})

export function order(s, style, willing = () => true) {
  const war = style === 'push', invest = style === 'invest'
  const promote = availableRank(s), faction = s.factions[0]
  if (promote) {
    const index = invest ? 0 : style === 'voyage' ? [0,0,1,0,1,0][s.admiral.perks.length] : 1
    return {type:'rank',key:promote.choices[index].id}
  }
  if (style === 'auto') return nextOrder(s,0)
  if (!faction.research) {
    const legal = researchOptions(s).filter(o => o.available)
    const key = agendas[style].find(t => legal.some(o => o.key === t))??legal[0]?.key
    if (key) return {type:'research',key}
  }
  const teams = navy(s), home = owned(s)
  for (const f of teams) {
    const w = s.worlds[f.at]
    if (!w.event) continue
    const favorite = {reef:1,ark:1,archive:0,mutiny:war ? 0 : 1,choir:1,engine:war ? 0 : 1}[w.event]
    for (const choice of [favorite,1-favorite]) {
      if (!discoveryReason(s,w,choice)) return {type:'discover',world:w.id,choice}
    }
  }
  if (!faction.orders) return
  const places = faction.known.map(n => s.worlds[n])
  const surveyed = w => faction.surveyed.includes(w.id)
  const contacts = s.factions.slice(1).map(f => f.id).filter(id => !s.factions[id].eliminated && relation(s,0,id).met)
  const diplomacy = (id,option) => !tradeReason(s,0,id,option) && {type:'diplomacy',other:id,option}
  for (const f of teams.filter(ark)) {
    const here = s.worlds[f.at]
    if (!settleReason(s,here)) return {type:'settle',fleet:f.id,charter:war || (here.ore > here.science && !invest) ? 'industry' : 'learning'}
    if (f.moves && faction.credits >= 15) {
      const targets = []
      for (const w of places) {
        if (w.owner !== -1 || w.vault || !surveyed(w) || (w.harsh && !has(s,0,'bios'))) continue
        const step = flight(s,f,w.id)
        if (step.reason || step.threat) continue
        const merit = (invest ? w.science * 2 + w.ore : w.ore * 2 + w.science) - 12 * step.course.length
        targets.push({w,merit})
      }
      if (targets.length) return jump(f,first(targets).w)
    }
  }
  if (!war) {
    for (const id of contacts) {
      if (diplomacy(id,'peace')) return diplomacy(id,'peace')
    }
  }
  const armed = teams.filter(isArmed).sort((a,b) => power(b) - power(a))
  if (!invest && s.turn === 1 && s.worlds[3].vault && armed[0]?.moves) return jump(armed[0],s.worlds[3])
  const statsNow = stats(s)
  const free = home.filter(w => !w.project)
  const ongoing = key => home.filter(w => w.project?.key === key).length
  const queue = (key, allow = () => true) => {
    for (const w of free.filter(allow)) {
      let replace = null
      if (key === 'beacon' && blueprint(s,w,key).reason === 'Select a building to replace') {
        replace = ['market','lab','mine'].find(b => w.buildings.includes(b))
      }
      if (!blueprint(s,w,key,0,replace).reason) return {type:'build',key,replace,world:w.id}
    }
  }
  const needArk = home.length < (war ? 2 : invest ? 3 : 4) && !teams.some(ark) && !ongoing('colony')
  if (needArk && queue('colony')) return queue('colony')
  const beacons = statsNow.beacons + ongoing('beacon')
  const saveForBeacon = has(s,0,'beacon') && beacons < 3 && home.length >= 3
  if (saveForBeacon && queue('beacon')) return queue('beacon')

  if (war) {
    for (const f of armed) {
      const mate = armed.find(o => o !== f && o.at === f.at && o.ships.length + f.ships.length <= 12)
      if (mate) return {type:'merge',fleet:f.id,other:mate.id}
      if (!f.moves || power(f)<30) continue
      if (s.worlds[f.at].owner === 0 && f.ships.some(u => health(u)<.42) && faction.ore>=15) {
        return {type:'repair',fleet:f.id}
      }
      const goals = []
      for (const w of places) {
        if (w.owner <= 0 || !contacts.includes(w.owner)) continue
        const step = flight(s,f,w.id)
        if (!step.course?.length || (step.reason && step.reason !== 'Closed border')) continue
        if (step.threat && step.next !== w.id) continue
        const opp = sensor(s,w.id) ? at(s,w.id).filter(t => t.owner === w.owner).reduce((v,t) => v+power(t),0) : 0
        const merit = (w.home >= 0 ? 100 : 52) - 13*step.course.length - opp*.6 + Number(f.destination === w.id)*8
        goals.push({w,merit,step})
      }
      if (goals.length) {
        const {w,step} = first(goals)
        if (step.reason === 'Closed border') {
          if (diplomacy(w.owner,'war')) return diplomacy(w.owner,'war')
        } else return jump(f,w)
      }
    }
  }

  if (!war) {
    for (const id of contacts) {
      if (!willing(id)) continue
      if (diplomacy(id,'trade')) return diplomacy(id,'trade')
      if (relation(s,0,id).status === 'peace' && faction.credits > 55 && diplomacy(id,'aid')) return diplomacy(id,'aid')
    }
  }
  const sendScout = () => {
    for (const f of teams.filter(f => f.moves && !isArmed(f) && !ark(f))) {
      const options = []
      for (const w of places.filter(w => !surveyed(w) && !w.vault)) {
        const step = flight(s,f,w.id)
        if (step.reason || step.threat) continue
        options.push({w,merit: -10*step.course.length + (f.destination === w.id ? 4 : 0)})
      }
      if (options.length) return jump(f,first(options).w)
    }
  }
  if (style === 'voyage' && faction.orders >= 3) {
    const scout = sendScout()
    if (scout) return scout
  }
  if (!saveForBeacon) {
    const priorities = war ? ['cruiser','frigate','market','lab','mine'] : ['lab','mine','market']
    for (const key of priorities) {
      if (key === 'market' && statsNow.credits > 21) continue
      const action = queue(key)
      if (action) return action
    }
    if (war && home.length>1 && !home.some(w => w.id !== 0 && w.buildings.includes('yard')) && !ongoing('yard')) {
      if (queue('yard')) return queue('yard')
    }
  }
  const scout = sendScout()
  if (scout) return scout
  if (!saveForBeacon && !war && (beacons >= 3 || !invest)) {
    return queue('bastion') || queue('cruiser') || queue('frigate')
  }
}
