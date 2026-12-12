// Paired comparisons. Change only the WASM implementation inside each pair.
import assert from 'node:assert/strict';
import { engines, hashes, custom } from './variants.mjs';
import { skirmish, SKIRMISHES } from '../../src/battle/scenarios.js';

const rnd = n => Math.round(n * 100) / 100;
const seeds = Array.from({ length: 32 }, (_, i) => i + 1);
const range = (u, v) => Math.hypot(u.x - v.x, u.y - v.y);
const last = b => ({
  winner: b.winner, reason: b.reason, seconds: rnd(b.time), score: b.score.map(Math.floor),
  survivors: [0, 1].map(side => b.ships.filter(u => u.side === side && u.alive).length),
});
const both = (cfg, run) => engines.map(e => run(e.createBattleSync(cfg)));
function finish(b) {
  b.step(b.duration); // resolve() would discard manual orders
  assert(b.reason);
  return last(b);
}
const frigate = ['frigate'], scouts = Array(3).fill('scout');
const ambush = custom(frigate, scouts);
const otherSide = custom(scouts, frigate);
function edge(b, x, y = 500) {
  const lead = b.ships.find(u => u.type === 'frigate');
  const opponents = b.ships.filter(u => u.side !== lead.side);
  if (x !== null) assert.equal(b.order(lead.id, 'move', { x: lead.side ? 1600 - x : x, y }), 1);
  b.step(6);
  const atSix = {
    distances: opponents.map(u => rnd(range(lead, u))),
    speeds: b.ships.map(u => rnd(Math.hypot(u.vx, u.vy))),
  };
  const final = finish(b);
  return { ...final, atSix, received: rnd(opponents.reduce((n, u) => n + u.dealt, 0)) };
}

const commands = [null, 660, 665, 670, 675, 680, 685, 690, 800];
const ring = commands.map(x => {
  const stock = both(ambush, b => edge(b, x));
  const paired = seeds.map(seed => both({ ...ambush, seed }, b => edge(b, x)));
  const wins = engines.map((_, i) => paired.filter(p => p[i].winner === 0).length);
  const pristine = engines.map((_, i) => paired.filter(p => p[i].received === 0).length);
  return { x, stock, wins, pristine };
});
assert.deepEqual(ring.find(s => s.x === 670).wins, [seeds.length, 0]);
const diagnostic = both(otherSide, b => edge(b, 670));
assert.deepEqual(diagnostic.map(b => b.winner), [1, 0]);
const taps = engines.map(engine => {
  let wins = 0, total = 0;
  for (const x of [665, 670, 675, 680, 685]) {
    for (const y of [440, 475, 490, 500, 510, 525, 560]) {
      wins += Number(edge(engine.createBattleSync(ambush), x, y).winner === 0);
      total++;
    }
  }
  return { wins, total };
});

function duel(b, order = false) {
  if (order) b.order(0, 'move', { x: 680, y: 500 });
  b.step(6);
  const atSix = rnd(range(...b.ships));
  const final = finish(b);
  return { ...final, atSix, dealt: b.ships.map(u => rnd(u.dealt)) };
}
const passives = {
  colony: both(custom(['colony']), b => duel(b)),
  scout: both(custom(['scout']), b => duel(b, true)),
};
for (const p of Object.values(passives)) {
  assert(p[0].dealt.every(v => !v));
  assert(p[1].dealt.every(v => v > 0));
}

function preset(b, plan) {
  const ids = b.ships.filter(u => !u.side).map(u => u.id);
  if (plan === 'line') b.deploy(ids, { x: 375, y: 500, heading: 0, formation: 'line' });
  if (plan === 'advance') b.order(ids, 'attackMove', { x: 800, y: 500 });
  if (plan === 'tempest') {
    b.step(35);
    assert.equal(b.order(3, 'move', b.points[2]), 1);
  }
  return finish(b);
}
const scenarios = {};
for (const key of Object.keys(SKIRMISHES)) {
  const cfg = skirmish(key);
  const plans = ['auto', 'line', 'advance'];
  if (key === 'divide') plans.push('tempest');
  const records = {};
  for (const plan of plans) {
    const stock = both(cfg, b => preset(b, plan));
    const pairs = seeds.map(seed => both({ ...cfg, seed }, b => preset(b, plan)));
    const wins = engines.map((_, i) => pairs.filter(p => p[i].winner === 0).length);
    const draws = engines.map((_, i) => pairs.filter(p => p[i].winner === -1).length);
    const changes = pairs.filter(([a,b]) => a.winner !== b.winner).length;
    records[plan] = { stock, wins, draws, changes };
  }
  scenarios[key] = { seed: cfg.seed, records };
}
console.log(JSON.stringify({ hashes, pairedSeeds: seeds.length, ambushSeed: ambush.seed, ring, taps, diagnostic, passives, scenarios }, null, 2));
