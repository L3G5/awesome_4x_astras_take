import {
  ADMIRALS, BIOMES, CATALOG, CHARTERS, DISCOVERIES, FINAL_TURN, FLEET_CAP,
  LEVELS, NAVY_CAP, PLAYER, PROJECTS, RANKS, SHIPS, SPECIES, TECH, WARDENS,
} from '../../src/campaign/catalog.js'
import { POLICIES, MINISTERS, DESIGNS, seats } from '../../src/campaign/council.js'
import { validStaff } from '../../src/campaign/workforce.js'
import { VOYAGES, MILESTONES } from '../../src/campaign/voyages.js'
import { at, garrison, hostile, keyPair } from '../../src/campaign/state.js'
import { LIMITS, TYPES } from '../helm/helm.js'

function check(ok, message) {
  if (!ok) throw new Error('Cannot load this campaign. ' + message)
}
const record = x => x !== null && typeof x === 'object' && !Array.isArray(x)
const text = x => typeof x === 'string' && x.length > 0
const flag = x => typeof x === 'boolean'
const int = (x, min = 0, max = Number.MAX_SAFE_INTEGER) => Number.isSafeInteger(x) && x >= min && x <= max
const key = (table, k) => text(k) && Object.hasOwn(table, k)
const empire = n => int(n, 0, WARDENS - 1)
const owner = n => empire(n) || n === WARDENS
function list(items, test, min = 0, max = Infinity) {
  if (!Array.isArray(items) || items.length < min || items.length > max) return false
  for (const [i, value] of items.entries()) if (!test(value, i)) return false
  return true
}
const unique = (items, test) => list(items, test) && new Set(items).size === items.length
const sameIds = (ids, teams) => unique(ids, id => teams.some(f => f.id === id)) && ids.length === teams.length

function checkMap(s, world) {
  const homes = new Set()
  for (const [i, w] of s.worlds.entries()) {
    check(record(w) && w.id === i && text(w.name) && int(w.type, 0, BIOMES.length - 1)
      && Number.isFinite(w.x) && Number.isFinite(w.y), 'A world has invalid map data.')
    check(int(w.owner, -1, WARDENS - 1) && int(w.home, -1, WARDENS - 1)
      && int(w.pop) && (w.owner === -1) === (w.pop === 0) && int(w.growth,0,99) && int(w.ore)
      && int(w.science) && int(w.works) && int(w.insight), 'A colony has invalid population or resources.')
    if (w.home !== -1) {
      check(!homes.has(w.home), 'An empire has two founding worlds.')
      homes.add(w.home)
    }
    check(flag(w.harsh) && flag(w.gate) && flag(w.vault) && (w.personalGate == null || empire(w.personalGate))
      && (w.event === null || key(DISCOVERIES, w.event)), 'A world has an unknown discovery or gate.')
    const h = w.heritage
    if (h != null) check(record(h) && empire(h.id) && key(DISCOVERIES, h.key)
      && int(h.choice, 0, DISCOVERIES[h.key].choices.length - 1), 'A discovery record is incomplete.')
    check((w.charter === null || key(CHARTERS, w.charter)) && unique(w.buildings, k => key(PROJECTS, k)),
      'A colony has an unknown charter or building.')
    if (w.staff != null) check(validStaff(w,w.staff),'A colony has invalid job assignments.')
    const p = w.project
    if (p !== null) check(record(p) && empire(w.owner) && key(CATALOG, p.key) && int(p.remaining, 1)
      && (p.design==null || (key(SHIPS,p.key) && key(DESIGNS,p.design)))
      && int(p.credits) && int(p.ore) && !w.buildings.includes(p.key)
      && (p.replace == null || (key(PROJECTS, p.key) && w.buildings.includes(p.replace))),
      'A construction project is incomplete.')
  }
  check(homes.size === WARDENS, 'An empire is missing its founding world.')
  const graph = s.worlds.map(() => new Set())
  check(list(s.lanes, edge => {
    if (!list(edge, world, 2, 2)) return false
    const [a,b] = edge
    if (a === b || graph[a].has(b)) return false
    graph[a].add(b)
    graph[b].add(a)
    return true
  }), 'A starlane is duplicated or has invalid endpoints.')
  const links = s.worlds.filter(w => w.heritage?.link != null)
  check(links.length <= 1, 'Only one public lane can be opened.')
  if (links.length) {
    const w = links[0], to = w.heritage.link
    check(s.turn >= 11 && world(to) && graph[w.id].has(to), 'The public lane is missing its connection.')
  }
  const seen = new Set([0])
  for (const n of seen) for (const to of graph[n]) seen.add(to)
  check(seen.size === s.worlds.length, 'The starlane network is incomplete.')
}

function checkEmpires(s, world) {
  check(list(s.factions, record, WARDENS, WARDENS) && record(s.relations), 'The empire list is incomplete.')
  check(Object.values(s.relations).every(record), 'A diplomatic relationship is missing.')
  for (const [i, f] of s.factions.entries()) {
    check(f.id === i && flag(f.eliminated) && int(f.credits) && int(f.ore) && int(f.science)
      && int(f.orders) && int(f.marks) && int(f.alignment), 'An empire has invalid resources.')
    check(unique(f.known, world) && unique(f.surveyed, n => f.known.includes(n)), 'An empire has invalid survey data.')
    check(unique(f.tech, k => key(TECH, k)) && (f.research === null || (key(TECH, f.research)
      && !f.tech.includes(f.research))), 'An empire has an invalid research project.')
    check(f.tech.every(k=>!f.tech.includes(TECH[k].excludes) && TECH[k].excludes!==f.research)
      && (f.species==null || key(SPECIES,f.species)) && (f.issued==null || int(f.issued,1)) && (f.policy==null || key(POLICIES,f.policy))
      && (f.reformTurn==null || int(f.reformTurn)) && (f.ministers==null || unique(f.ministers,k=>key(MINISTERS,k))),
      'An empire has an invalid policy, council or research path.')
    for (let j = 0; j < i; j++) {
      const r = s.relations[keyPair(i,j)]
      check(record(r) && ['peace','trade','war'].includes(r.status) && flag(r.met)
        && int(r.trust, -100, 100) && int(r.since) && int(r.truce) && int(r.gift), 'A diplomatic relationship is incomplete.')
    }
  }
}

function checkFleets(s, world) {
  const ids = new Set(), ships = new Set()
  const sizes = s.factions.map(f => s.worlds.filter(w => w.owner === f.id && key(SHIPS, w.project?.key)).length)
  check(Array.isArray(s.fleets) && int(s.nextFleet, 1) && int(s.serial, 1), 'The fleet registry is incomplete.')
  for (const f of s.fleets) {
    check(record(f) && int(f.id, 1, s.nextFleet - 1) && !ids.has(f.id) && text(f.name) && owner(f.owner)
      && world(f.at) && (f.destination === null || world(f.destination)) && int(f.moves), 'A fleet has an invalid ID, owner or course.')
    if (f.recent!=null) {
      check(f.owner!==WARDENS && f.destination!==null && record(f.recent) && int(f.recent.turn,1,s.turn)
        && unique(f.recent.avoid,n=>world(n) && s.factions[f.owner].known.includes(n)),
        'A plotted course has invalid observations.')
    }
    ids.add(f.id)
    check(list(f.ships, record, 1, FLEET_CAP), 'A fleet has an invalid number of ships.')
    if (f.owner !== WARDENS) sizes[f.owner] += f.ships.length
    for (const u of f.ships) {
      check(int(u.uid, 1, s.serial - 1) && !ships.has(u.uid), 'A ship ID is invalid or duplicated.')
      check(text(u.name) && key(SHIPS, u.type) && int(u.hp, 1, TYPES[u.type].maxHp)
        && (u.design==null || key(DESIGNS,u.design)) && int(u.veterancy) && int(u.kills), 'A ship has invalid hull or service data.')
      ships.add(u.uid)
    }
  }
  check(sizes.every(n => n <= NAVY_CAP), 'A navy exceeds the ship limit.')
}

function checkPending(s, world) {
  const p = s.pending
  check(record(p) && !s.report && !s.victory && world(p.world) && world(p.from) && p.world !== p.from
    && p.attacker === s.acting && owner(p.defender) && p.manual === true
    && int(p.seed, 0, 0xffffffff), 'The pending battle has invalid starting data.')
  const site = s.worlds[p.world], present = at(s, p.world)
  const allies = present.filter(f => f.owner === p.attacker)
  const foes = present.filter(f => hostile(s, p.attacker, f.owner))
  const invasion = hostile(s, p.attacker, site.owner)
  check(p.invasion === invasion && p.defender === (invasion ? site.owner : foes[0]?.owner)
    && (p.attacker === PLAYER || p.defender === PLAYER || foes.some(f => f.owner === PLAYER))
    && sameIds(p.attack, allies) && sameIds(p.defend, foes) && p.attack.includes(p.lead),
    'The pending battle no longer matches the fleets in orbit.')
  if (p.support!=null) {
    check(p.attacker===PLAYER && unique(p.support,id=>id!==p.lead && p.attack.includes(id))
      && p.support.length>0 && p.support.length===p.attack.length-1, 'A supporting fleet is missing.')
  }
  const count = [...allies, ...foes].reduce((n, f) => n + f.ships.length, invasion ? garrison(site).length : 0)
  check(count <= LIMITS.ships, 'The pending battle exceeds the ship limit.')
}

// Guards have negative IDs. Destroyed ships and retired fleets remain in the archive.
function checkReport(r, world, turn) {
  check(record(r) && world(r.world) && int(r.turn, 1, turn) && text(r.name) && owner(r.enemy)
    && int(r.winner, -1, 1) && text(r.reason) && list(r.score, n => int(n), 2, 2) && int(r.seconds)
    && flag(r.ourVictory) && flag(r.delegated) && flag(r.captured) && (r.prize === null || text(r.prize))
    && list(r.falls, f => record(f) && world(f.id) && int(f.count, 1)), 'A battle report is incomplete.')
  check(list(r.ships, u => record(u) && key(SHIPS, u.type) && owner(u.owner) && int(u.side, 0, 1)
    && text(u.name) && (u.fleetName==null || text(u.fleetName)) && (u.fleet === null ? int(u.uid, -LIMITS.ships, -1) : int(u.fleet, 1) && int(u.uid, 1))
    && int(u.maxHp, 1) && int(u.before, 1, u.maxHp) && int(u.hp, 0, u.maxHp) && flag(u.escaped)
    && int(u.kills) && int(u.damage), 2, LIMITS.ships), 'A battle report has invalid ship data.')
  check(new Set(r.ships.map(u => u.uid)).size === r.ships.length && new Set(r.ships.map(u => u.side)).size === 2,
    'A battle report has duplicate ships or a missing side.')
}

// A commissioned ship can be lost. Its name stays in the service record.
// No other hull or colony may claim its post, including during a transfer.
function checkVoyage(s,world) {
  const a=s.admiral, v=a.voyage
  const ships=s.fleets.flatMap(f=>f.ships)
  const posts=[...ships,...s.worlds].filter(t=>t.post!=null)
  if (v==null) {
    check(!posts.length,'A service post is missing its voyage.')
    return
  }
  check(record(v) && int(v.choice,0,1) && int(v.started,1,s.turn),'The admiral’s promise is invalid.')
  if (v.completed===null) {
    check(!posts.length && v.name===null && v.target===null,'An unfinished voyage has a recipient.')
    return
  }
  const route=VOYAGES[a.id].paths[v.choice]
  check(int(v.completed,v.started,s.turn) && text(v.name) &&
    (route.kind==='ship'?int(v.target,1,s.serial-1):world(v.target)), 'The voyage recipient is invalid.')
  check(v.events==null || list(v.events,(event,i)=>record(event) && key(MILESTONES,event.kind)
    && int(event.turn,i?v.events[i-1].turn:v.completed,s.turn) && world(event.world),0,8),
  'The voyage service record is invalid.')
  const target=route.kind==='ship'?ships.find(u=>u.uid===v.target):s.worlds[v.target]
  check(target ? posts.length===1 && target.post===route.key : !posts.length,
    'A voyage reward is assigned to the wrong recipient.')
}

/** Validate a parsed campaign without changing it. Unknown optional fields are preserved. */
export function assertCampaign(s) {
  check(record(s) && s.version === 1, 'Choose a Broken Tide version 1 save.')
  check(text(s.seed) && key(LEVELS, s.level) && int(s.turn, 1, FINAL_TURN), 'The galaxy or turn is invalid.')
  check(['player','rivals','over'].includes(s.phase) && empire(s.acting)
    && (s.phase === 'rivals') === (s.acting !== PLAYER), 'The active turn is invalid.')
  check(Array.isArray(s.worlds) && s.worlds.length > 0, 'The galaxy map is missing.')
  const world = n => int(n, 0, s.worlds.length - 1)
  checkMap(s, world)
  checkEmpires(s, world)
  for (const w of s.worlds) {
    if (w.heritage?.link == null) continue
    check(s.factions[PLAYER].surveyed.includes(w.id) && s.factions[PLAYER].known.includes(w.heritage.link),
      'The public lane has no survey.')
  }
  checkFleets(s, world)
  const a = s.admiral
  const dated = e => record(e) && int(e.turn, 1, s.turn) && (e.world === null || world(e.world))
  check(record(a) && int(a.id, 0, ADMIRALS.length - 1) && int(a.xp)
    && list(a.perks, (k, i) => a.xp >= RANKS[i].xp && RANKS[i].choices.some(c => c.id === k), 0, RANKS.length)
    && list(a.deeds, d => dated(d) && int(d.amount) && text(d.deed)), 'The admiral record is incomplete.')
  check((s.factions[0].ministers?.length??0)<=seats(s),'Too many council members.')
  checkVoyage(s,world)
  check(list(s.history, e => dated(e) && text(e.kind) && text(e.text)
    && (e.project === undefined || (e.kind === 'build' && text(e.project) && Object.hasOwn(CATALOG,e.project)))
    && (e.ship === undefined || (['event','build'].includes(e.kind) && int(e.ship,1,s.serial-1)))), 'The campaign log is incomplete.')
  check(Array.isArray(s.battles), 'The battle archive is missing.')
  for (const battle of s.battles) checkReport(battle, world, s.turn)
  if (s.report !== null) {
    checkReport(s.report, world, s.turn)
    check(s.report.turn === s.turn, 'The active battle report is from an earlier turn.')
  }
  if (s.pending !== null) checkPending(s, world)
  const v = s.victory
  check(s.phase === 'over' ? record(v) && v.turn === s.turn && text(v.reason)
    && (v.winner === -1 ? s.factions.every(f => f.eliminated) : empire(v.winner) && !s.factions[v.winner].eliminated)
    : v === null, 'The campaign ending is inconsistent.')
  return s
}

export function validateCampaign(s) {
  try { assertCampaign(s); return true }
  catch { return false }
}
