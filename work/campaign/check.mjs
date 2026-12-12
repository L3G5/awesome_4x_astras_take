// Run with Node 22 from any directory. Only reads the adjacent 0.23 game.
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { command, createGame, getEmpireStats, getNeighbors, getVisibleSystems,
  getBuildOptions, getResearchOptions, getInfrastructure, validateSave } from '../../../awesome_4x/src/game.js'
import { getDiplomacyForecast } from '../../../awesome_4x/src/diplomacy.js'

const archive = name => JSON.parse(readFileSync(new URL(
  '../../../awesome_4x/docs/mechanics-depth/' + name + '.json', import.meta.url), 'utf8'))
const surveyed = star => star.exploredBy.includes('player')
const own = item => item.owner === 'player'
const prospects = game => game.systems.filter(s => !s.owner && surveyed(s))
const open = star => star.habitability >= 50

function observe(seed) {
  const game = createGame(seed)
  const player = game.factions[0]
  const metrics = { seed, spent: 0, available: 0, idle: 0, contact: null, thirdColony: null,
    battle: null, duel: null, invasion: null, fleetReports: 0, invasionReports: 0,
    maxFleetReportsPerOrder: 0, actions: {} }
  const orders = []
  let capacity = player.orders
  function play(action) {
    const turn = game.turn
    const end = action.type === 'endTurn'
    const unused = player.orders
    const reportId = game.nextCombatReportId
    const response = command(game, action)
    assert(response.ok, JSON.stringify({ seed, turn, action, response }))
    metrics.actions[action.type] = (metrics.actions[action.type] || 0) + 1
    if (end) {
      metrics.available += capacity
      metrics.spent += capacity - unused
      if (unused === capacity) metrics.idle++
      orders.push(capacity - unused)
      capacity = player.orders
    }
    if (player.contacts.length) metrics.contact ??= turn
    if (game.systems.filter(own).length >= 3) metrics.thirdColony ??= turn
    const reports = game.combatReports.filter(r => r.id >= reportId)
    const fights = reports.filter(r => r.kind === 'fleet')
    if (fights.length) metrics.battle ??= turn
    if (fights.some(r => r.participants.every(p => ['frigate', 'cruiser'].includes(p.type)))) metrics.duel ??= turn
    if (reports.length > fights.length) metrics.invasion ??= turn
    metrics.fleetReports += fights.length
    metrics.invasionReports += reports.length - fights.length
    if (!end) metrics.maxFleetReportsPerOrder = Math.max(metrics.maxFleetReportsPerOrder, fights.length)
  }
  function summary() {
    assert(validateSave(game))
    const { colonies, ships, explored } = getEmpireStats(game)
    return { ...metrics, turn: game.turn, winner: game.winner, victory: game.victoryType, colonies, ships, explored }
  }
  return { game, player, play, summary, orders }
}

function replay() {
  const bot = observe('ASTERION')
  const records = [
    ...archive('default-campaign/replay-derived/through-request88/normalized-commands').commands,
    ...archive('final-play/replay-derived/normalized-commands'),
  ]
  for (const {turnBefore, action} of records) {
    assert.equal(bot.game.turn, turnBefore)
    bot.play(action)
  }
  assert.equal(JSON.stringify(bot.game), JSON.stringify(archive('final-play/ui/actual-cycle27')))
  return { ...bot.summary(), commands: records.length, spentByTurn: bot.orders, exactMatch: true }
}

// Breadth-first search through the player's charted systems only.
function step(game, fleet, target) {
  const known = new Map(getVisibleSystems(game).map(star => [star.id, star]))
  const routes = new Map([[fleet.systemId, null]])
  for (const [id, first] of routes) {
    if (target(known.get(id))) return first
    for (const next of getNeighbors(game, id)) {
      if (!known.has(next) || routes.has(next)) continue
      const owner = known.get(next).owner
      const relation = game.factions[0].relations[owner]
      if (relation && !relation.trade && relation.status !== 'war') continue
      routes.set(next, first || next)
    }
  }
}

function campaign(seed, military) {
  const {game, player, play, summary} = observe(seed)
  const colonies = () => game.systems.filter(own)
  const fleets = type => game.fleets.filter(f => own(f) && f.type === type)
  const moves = fleet => player.orders && !game.winner && fleet.hp > 0 && fleet.movesLeft > 0
  const jump = (fleet, targetId) => play({type: 'move', fleetId: fleet.id, targetId})
  const enemy = star => player.relations[star.owner]?.status === 'war'
  const preferences = military
    ? ['weapons', 'physics', 'shields', 'logistics', 'ecology', 'diplomacy', 'command', 'industry']
    : ['physics', 'logistics', 'ecology', 'industry', 'computing', 'singularity']
  while (!game.winner && (!military || game.turn <= 30)) {
    if (!player.research) {
      const techId = preferences.find(id => getResearchOptions(game).some(t => t.id === id && t.enabled))
      if (techId) play({type:'research', techId})
    }
    for (const ark of fleets('colony')) {
      const legal = s => surveyed(s) && !s.owner && s.habitability >= (player.techs.includes('ecology') ? 30 : 50)
      const next = step(game, ark, legal)
      if (moves(ark) && next) jump(ark, next)
      if (player.orders && legal(game.systems.find(s => s.id === ark.systemId))
          && player.credits >= 30 && player.minerals >= 20) play({type:'colonize', fleetId:ark.id})
    }
    for (const scout of fleets('scout')) {
      while (moves(scout)) {
        const next = step(game, scout, s => !surveyed(s))
        if (!next) break
        jump(scout, next)
        const star = game.systems.find(s => s.id === scout.systemId)
        if (!player.orders || !star.anomaly || star.anomaly.resolved) continue
        const choiceId = { archive:'study', pilgrims:'supplies', forge:military ? 'ship' : 'ore', garden:'harvest',
          echo:'listen', wreck:'reactor', observatory:'salvage', reef:'salvage' }[star.anomaly.id]
        play({type:'anomaly', systemId:star.id, choiceId})
      }
    }
    for (const targetId of player.contacts) {
      const f = getDiplomacyForecast(game, 'player', targetId)
      if (military && f.war.enabled && !Object.values(player.relations).some(r => r.status === 'war')) {
        play({type:'diplomacy', stance:'war', targetId})
      } else if (!military && f.acceptTrade.enabled) {
        play({type:'diplomacy', stance:'acceptTrade', targetId, offerId:f.incomingTradeOffer.id})
      } else if (!military && f.trade.enabled) {
        play({type:'diplomacy', stance:'trade', targetId})
      }
    }
    if (military) {
      for (const fleet of fleets('frigate')) {
        if (!game.fleets.includes(fleet) || !moves(fleet)) continue
        for (const mate of fleets('frigate')) {
          if (mate !== fleet && mate.systemId === fleet.systemId && mate.ships + fleet.ships <= 12 && player.orders)
            play({type:'merge', fleetId:fleet.id, targetFleetId:mate.id})
        }
        if (fleet.ships < 3) continue
        while (moves(fleet)) {
          const next = step(game, fleet, enemy)
          if (next === undefined) break
          if (next) jump(fleet, next)
          else play({type:'attack', fleetId:fleet.id})
        }
      }
    }
    if (game.winner) break
    for (const colony of colonies()) {
      if (!player.orders || colony.queue) continue
      const moreArks = colonies().length + fleets('colony').length
        + colonies().filter(c => c.queue?.itemId === 'colony').length < 4
      const choices = military ? ['frigate', 'mine', 'lab', 'market', 'shipyard']
        : ['beacon', moreArks && 'colony', 'lab', 'factory', 'mine']
      if (!military && player.techs.includes('singularity') && !colony.buildings.includes('beacon')) choices.length = 1
      const options = getBuildOptions(game, colony.id)
      const itemId = choices.find(id => options.some(o => o.id === id && o.enabled &&
        (military || o.kind === 'ship' || id === 'beacon' || getInfrastructure(game, colony).available >= 2)))
      if (itemId) play({type:'build', systemId:colony.id, itemId})
    }
    play({type:'endTurn'})
  }
  return summary()
}

const oneLegal = Array.from({length:100}, (_, i) => prospects(createGame(String(i))).filter(open).length)
const seeds = ['ASTERION', 'ODYSSEY', 'WATCH', '0', '1', '2', '3', '4']
console.log(JSON.stringify({
  prospects: prospects(createGame()).map(({name, habitability}) => ({name, habitability})),
  oneLegalOf100: oneLegal.filter(n => n === 1).length,
  replay: replay(),
  expansion: seeds.map(seed => campaign(seed, false)),
  military: seeds.map(seed => campaign(seed, true)),
}, null, 2))
