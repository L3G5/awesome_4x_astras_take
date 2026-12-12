// A paired throughput check for the simulation only. Exclude construction,
// rendering, recording, I/O and interactive frame pacing from these timings.
import assert from 'node:assert/strict';
import { engines, hashes, custom } from './variants.mjs';
import { skirmish, SKIRMISHES } from '../../src/battle/scenarios.js';
import { newPatrol, patrolBattle } from '../patrol/patrol.js';

const rounds = 20, warmup = 4, seconds = 20, ticks = seconds * engines[0].HZ;
const fleet = Array.from({ length: 3 }, () => SKIRMISHES.divide.blue).flat();
const tests = [
  ...Object.keys(SKIRMISHES).map(key => skirmish(key)), patrolBattle(newPatrol()), custom(fleet),
];
const rounded = n => Math.round(n * 100) / 100;
const median = a => {
  const s = [...a].sort((a,b) => a - b);
  return (s[(s.length - 1) >> 1] + s[s.length >> 1]) / 2;
};

function sample(config, engine, n) {
  const sims = Array.from({ length: n }, () => engine.createBattleSync(config));
  const start = performance.now();
  for (const battle of sims) battle.step(seconds);
  const elapsed = performance.now() - start;
  for (const battle of sims) assert.equal(battle.time, seconds);
  return elapsed * 1000 / (ticks * n);
}

const data = tests.map(config => {
  const repeats = config.ships.length > 16 ? 2 : 6;
  const samples = [];
  for (let k = -warmup; k < rounds; k++) {
    const pair = [];
    for (const i of k % 2 ? [1, 0] : [0, 1]) {
      pair[i] = sample(config, engines[i], repeats);
    }
    if (k >= 0) samples.push(pair);
  }
  const medianUsPerTick = engines.map((_, i) => rounded(median(samples.map(pair => pair[i]))));
  const pairedDeltaPercent = rounded(median(samples.map(([a,b]) => 100 * (b/a - 1))));
  return { battle: config.name, ships: config.ships.length, repeats, medianUsPerTick, pairedDeltaPercent };
});
console.log(JSON.stringify({ hashes, node: process.version, ticks, warmup, rounds, data }, null, 2));
