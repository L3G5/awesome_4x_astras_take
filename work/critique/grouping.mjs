// Run with Node from this checkout, alongside the earlier awesome_4x checkout.
// Only imports the original engine. No saves are opened or written.
import assert from 'node:assert/strict'
import { command, createGame, estimateCombat, validateSave } from '../../../awesome_4x/src/game.js'
import { SHIPS } from '../../../awesome_4x/src/content.js'

const counts = [4, 2, 1]
const samples = 100
const trials = counts.map(groupSize => ({
  groupSize, forecast: new Set(), attackerOnly: 0, defenderOnly: 0,
  contested: 0, neither: 0, survivingAttackers: 0, survivingDefenders: 0
}))
for (let i = 0; i < samples; i++) {
  const base = createGame('grouping-' + i)
  const attacker = base.fleets.find(f => f.owner === 'player' && f.type === 'frigate')
  const defender = base.fleets.find(f => f.owner === 'veyr' && f.type === 'frigate')
  defender.systemId = attacker.systemId
  for (const fleet of [attacker, defender]) {
    fleet.ships = 4
    fleet.hp = 4 * SHIPS.frigate.hp
    const faction = base.factions.find(f => f.id === fleet.owner)
    const other = fleet === attacker ? defender.owner : attacker.owner
    faction.relations[other].status = 'war'
    if (!faction.contacts.includes(other)) faction.contacts.push(other)
  }
  for (const trial of trials) {
    const state = structuredClone(base)
    for (let n = 4; n > trial.groupSize; n -= trial.groupSize) {
      const action = {type:'split', fleetId:defender.id, factionId:defender.owner, ships:trial.groupSize}
      assert.equal(command(state, action).ok, true)
    }
    assert.equal(state.rng, base.rng)
    assert.equal(validateSave(state), true)
    const estimate = estimateCombat(state, attacker.id, attacker.systemId)
    trial.forecast.add(JSON.stringify(estimate))
    assert.equal(command(state, {type:'attack', fleetId:attacker.id}).ok, true)
    assert.equal(validateSave(state), true)
    const survivors = owner => state.fleets.filter(f =>
      f.owner === owner && f.type === 'frigate' && f.systemId === attacker.systemId
    ).reduce((n, f) => n + f.ships, 0)
    const a = survivors(attacker.owner), d = survivors(defender.owner)
    trial.survivingAttackers += a
    trial.survivingDefenders += d
    trial[a ? (d ? 'contested' : 'attackerOnly') : (d ? 'defenderOnly' : 'neither')]++
  }
}
console.log(JSON.stringify(trials.map(({forecast, ...trial}) => ({
  samples, ...trial, forecast: [...forecast].map(value => JSON.parse(value))
})), null, 2))
