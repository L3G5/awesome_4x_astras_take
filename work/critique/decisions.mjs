// Paired tactical tests for fleet openings and individual withdrawals.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { createBattle } from '../helm/helm.js'

const center = { x: 800, y: 500, r: 105 }
const upper = { x: 800, y: 145, r: 105 }
const lower = { x: 800, y: 855, r: 105 }
const roster = ['scout', 'frigate', 'cruiser', 'frigate']
const formation = [0, 1, 2, 3]
const plans = { center: null, sendScout: 0, sendCruiser: 2 }
const seeds = Array.from({length: 32}, (_, index) => 1 + index)
const withdrawals = {
  shieldsGone: scout => scout.shield <= 0,
  halfHull: scout => scout.hp <= scout.maxHp / 2,
  quarterHull: scout => scout.hp <= scout.maxHp / 4
}

async function encounter(seed, points, plan, delegateAt) {
  const ships = [0, 1].flatMap(side => roster.map((type, i) =>
    ({side, type, x: side ? 1400 : 200, y: 350 + i * 100})))
  const battle = await createBattle({
    ships, points, duration: 90, goal: 45, seed, ai: [false, true]
  })
  if (plan === 'immediate') {
    battle.resolve()
    return battle
  }
  if (plan === 'auto' || withdrawals[plan]) {
    assert.equal(battle.order(formation, 'auto'), 4)
    if (withdrawals[plan]) {
      const scout = battle.ships[0]
      while (battle.winner === null && !withdrawals[plan](scout)) battle.step(0.25)
      if (scout.alive && battle.winner === null) {
        assert.equal(battle.order([0], 'retreat'), 1)
        assert.ok(battle.ships.slice(1,4).every(ship => !ship.alive || ship.order === 'auto'))
      }
    }
    battle.step(battle.duration)
    return battle
  }
  const detachment = plans[plan]
  assert.equal(battle.order(formation, 'attackMove', { ...center, formation: 'line' }), 4)
  const assigned = formation.map(id => battle.ships[id].ty)
  assert.deepEqual(assigned, [...assigned].sort((a, b) => a - b), 'Straight movement reverses part of the line')
  if (detachment !== null) {
    assert.equal(battle.order([detachment], 'move', upper), 1)
    for (const id of formation) {
      assert.equal(battle.ships[id].ty, id === detachment ? upper.y : assigned[id])
    }
  }
  assert.equal(battle.time, 0)
  battle.step(delegateAt ?? battle.duration)
  if (delegateAt !== null) battle.resolve()
  return battle
}

function outcome(battle) {
  assert.ok([0, 1, -1].includes(battle.winner))
  const surviving = formation.filter(id => battle.ships[id].alive || battle.ships[id].escaped)
  return {
    winner: battle.winner, reason: battle.reason, survivors: surviving.length, scoutAlive: surviving.includes(0),
    escaped: battle.ships[0].escaped,
    score: Array.from(battle.score), hull: surviving.reduce((sum, id) => sum + battle.ships[id].hp, 0)
  }
}

const results = []
for (const points of [[center], [center, upper, lower]]) {
  for (const delegateAt of [0, 5, 10, 15, null]) {
    const cases = delegateAt === 0 ? ['immediate', ...Object.keys(withdrawals)] : Object.keys(plans)
    for (const plan of cases) {
      const trials = []
      for (const seed of seeds) {
        const battle = await encounter(seed, points, plan, delegateAt)
        if (plan === 'immediate') {
          const manualAuto = await encounter(seed, points, 'auto', 0)
          assert.deepEqual(outcome(battle), outcome(manualAuto))
          assert.deepEqual(battle.ships, manualAuto.ships)
        }
        trials.push(outcome(battle))
      }
      const count = predicate => trials.filter(predicate).length
      const mean = getter => Number((trials.reduce((sum, t) => sum + getter(t), 0) / trials.length).toFixed(2))
      results.push({
        points: points.length, plan, delegateAt, trials: trials.length,
        wins: count(t => t.winner === 0), draws: count(t => t.winner === -1),
        scoutSurvived: count(t => t.scoutAlive), scoutEscaped: count(t => t.escaped),
        meanSurvivors: mean(t => t.survivors), meanHull: mean(t => t.hull),
        meanScore: mean(t => t.score[0]), meanEnemyScore: mean(t => t.score[1])
      })
    }
  }
}
function digest(name) {
  const file = readFileSync(new URL('../helm/' + name, import.meta.url))
  return createHash('sha256').update(file).digest('hex')
}
console.log(JSON.stringify({wasm: digest('helm.wasm'), adapter: digest('helm.js'), results}, null, 2))
