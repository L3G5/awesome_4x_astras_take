import test from 'node:test'
import assert from 'node:assert/strict'
import { createBattleSync, initHelm } from '../helm/helm.js'
import { FINAL_TURN } from '../../src/campaign/catalog.js'
import { createCampaign, relation, survey } from '../../src/campaign/state.js'
import { nextOrder } from '../../src/campaign/rivals.js'
import { perform } from '../../src/campaign/actions.js'
import { autoConflict, encounter, settleConflict } from '../../src/campaign/conflict.js'
import { dismissReport, endTurn, victoryCheck } from '../../src/campaign/turns.js'
import { assertCampaign, validateCampaign } from './check.js'

await initHelm()

function reload(s) {
  const json = JSON.stringify(s)
  const copy = JSON.parse(json)
  assert.equal(assertCampaign(copy), copy)
  assert.equal(JSON.stringify(copy), json, 'Loading changed the save')
  return copy
}

function act(s, action) {
  const result = perform(s, action)
  assert.ok(result.ok, result.message)
}

function firstEncounter() {
  const s = createCampaign()
  act(s, {type:'jump', fleet:s.fleets[0].id, world:3})
  assert.ok(s.pending?.manual)
  return s
}

test('renames, queued construction, discovery and optional data survive JSON', () => {
  const s = createCampaign({seed:'Étoile 星', leader:2})
  const {id:fleet, ships} = s.fleets[0]
  act(s, {type:'rename', fleet, name:'3rd · Blue & Gold'})
  act(s, {type:'rename', fleet, uid:ships[0].uid, name:'<Dawn> Σ “泪” & ☼'})
  act(s, {type:'research', key:'drive'})
  act(s, {type:'build', world:0, key:'lab'})
  const scout = s.fleets[2].id
  for (const world of [1, 6]) act(s, {type:'jump', fleet:scout, world})
  act(s, {type:'discover', world:6, choice:1})
  s.extra = {schema:2}
  ships[0].motto = 'Into the dark'
  const copy = reload(s)
  assert.equal(copy.fleets[0].ships[0].name, '<Dawn> Σ “泪” & ☼')
  assert.equal(copy.worlds[6].heritage.choice, 1)
  assert.ok(validateCampaign(copy))
})

test('a colony can defend itself with only its garrison', () => {
  const s = createCampaign()
  const invader = s.fleets.find(f => f.owner === 1)
  for (const f of s.fleets.filter(f => !f.owner)) f.at = 2
  invader.at = 1
  survey(s, 1, 1)
  relation(s, 0, 1).status = 'war'
  s.phase = 'rivals'
  s.acting = 1
  assert.ok(perform(s, {type:'jump', fleet:invader.id, world:0}, 1).ok)
  const pending = reload(s)
  assert.deepEqual(pending.pending.defend, [])
  assert.equal(pending.pending.invasion, true)
  autoConflict(pending)
  const report = reload(pending)
  assert.ok(report.report.ships.some(ship => ship.fleet === null && ship.uid < 0))
  dismissReport(report)
  reload(report)
})

test('a pending encounter restarts at the same board and reports withdrawals once', () => {
  const original = firstEncounter()
  const s = reload(original)
  const config = encounter(s)
  assert.deepEqual(config, encounter(original))
  const sim = createBattleSync(config)
  const player = sim.ships.filter(ship => !ship.side).map(ship => ship.id)
  assert.equal(sim.order(player, 'retreat'), player.length)
  sim.step(sim.duration)
  settleConflict(s, config, sim)
  const resolved = reload(s)
  assert.equal(resolved.pending, null)
  assert.ok(resolved.report.ships.some(u => u.escaped))
  assert.deepEqual(resolved.report, resolved.battles[0])
  assert.throws(() => settleConflict(resolved, config, sim))
  dismissReport(resolved)
  assert.equal(reload(resolved).battles.length, 1)
  assert.equal(resolved.report, null)
})

function step(s) {
  if (s.pending) autoConflict(s)
  else if (s.report) dismissReport(s)
  else {
    const action = nextOrder(s, 0)
    if (action) act(s, action)
    else assert.ok(endTurn(s))
  }
}

test('continuous play matches reload after every command, defense and report', () => {
  let defenses = 0, guards = 0, reports = 0
  for (const options of [
    {seed:'ASTERION'}, {seed:'FARSHORE', level:'calm', leader:2}, {seed:'POLAR', level:'fierce', leader:1}
  ]) {
    const original = createCampaign(options)
    let loaded = reload(original)
    for (let i = 0; !original.victory && i < 1000; i++) {
      if (loaded.pending) {
        assert.deepEqual(encounter(loaded), encounter(original))
        if (loaded.phase === 'rivals') defenses++
      }
      if (loaded.report) {
        reports++
        if (loaded.report.ships.some(ship => ship.uid < 0)) guards++
      }
      step(original)
      step(loaded)
      loaded = reload(loaded)
      assert.equal(JSON.stringify(loaded), JSON.stringify(original))
    }
    assert.equal(loaded.phase, 'over')
    assert.deepEqual(loaded.victory, original.victory)
  }
  assert.ok(defenses > 0 && reports > 0 && guards > 0)
})

test('final-turn and empty-galaxy outcomes survive JSON', () => {
  const s = createCampaign()
  s.turn = FINAL_TURN
  victoryCheck(s, true)
  assert.equal(reload(s).victory.reason, 'Legacy')
  const empty = createCampaign()
  empty.fleets = []
  for (const w of empty.worlds) { w.owner = -1; w.pop = 0 }
  victoryCheck(empty)
  assert.equal(reload(empty).victory.winner, -1)
})

function reject(s, mutations) {
  for (const change of mutations) {
    const broken = structuredClone(s)
    change(broken)
    assert.equal(validateCampaign(broken), false, String(change))
    assert.throws(() => assertCampaign(broken), /^Error: Cannot load this campaign\. /)
  }
}

test('diagnose broken map, economy, IDs, ranks and phase before hydration', () => {
  for (const bad of [null, [], {}, false, 0, 'campaign']) assert.equal(validateCampaign(bad), false)
  reject(createCampaign(), [
    s => s.version++, s => s.turn = 0, s => s.acting = 1, s => s.phase = 'over',
    s => s.level = 'constructor', s => s.worlds[0].type = 100, s => s.worlds[0].x = Infinity,
    s => s.lanes.push([2, 2]), s => s.lanes.push([1, -1]), s => s.lanes.length = 0,
    s => s.worlds[0].project = {key:'missing'}, s => s.worlds[0].buildings.push('unknown'),
    s => s.relations[1] = null, s => s.factions[0].ore = -1, s => s.factions[1].research = 'bad',
    s => s.factions[0].surveyed.push(-10),
    s => s.fleets[0].id = s.fleets[1].id, s => s.fleets[1].ships[0].uid = s.fleets[0].ships[0].uid,
    s => s.serial = 1, s => s.fleets[0].ships[0].hp = 0, s => s.fleets[0].ships[0].type = 'missing',
    s => s.admiral.perks.push('pilot'), s => s.history.push({}), s => s.battles.push([])
  ])
})

test('reject stale encounter references and malformed reports', () => {
  const s = firstEncounter()
  reject(s, [
    s => s.pending.attack.push(s.pending.lead), s => s.pending.defend = [],
    s => s.pending.lead = -3, s => s.pending.world = 0, s => s.pending.invasion = true,
    s => s.pending.attacker = 1, s => s.pending.seed = 'x', s => s.fleets[0].at = 0
  ])
  autoConflict(s)
  reject(reload(s), [
    s => s.report.ships[0].type = 'unknown', s => s.report.ships[0].before = 0,
    s => s.report.falls.push({id:999, count:1}), s => s.report.score = null,
    s => s.battles[0].ships = [], s => s.battles[0].winner = 2
  ])
})
