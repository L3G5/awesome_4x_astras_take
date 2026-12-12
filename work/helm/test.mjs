import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import {
  createBattle, createBattleSync, initHelm, FORMATIONS, TYPES, HZ, LIMITS,
} from './helm.js';

const module = await initHelm(await readFile(new URL('./helm.wasm', import.meta.url)));
const manual = [false, false];
const ai = [true, true];
const ship = (side, type = 'frigate', x = side ? 1400 : 200, y = 500, extra = {}) =>
  ({ side, type, x, y, ...extra });
const row = side => ['scout', 'frigate', 'cruiser', 'frigate']
  .map((type, i) => ship(side, type, undefined, 350 + i*100));
const mirrored = [...row(0), ...row(1)];
const rocks = [{ x: 800, y: 500, r: 90 }];
const points = [{ x: 800, y: 270 }, { x: 800, y: 730 }];
const ids = [0, 1, 2, 3];

test('WASM has no imports and each encounter gets fresh memory', async () => {
  assert.deepEqual(WebAssembly.Module.imports(module), []);
  const config = { ships: [ship(0), ship(1)] };
  const [a, b] = await Promise.all([createBattle(config), createBattle(config)]);
  assert.equal(a.order(0, 'move', { x: 900, y: 500 }), 1);
  assert.equal(a.step(1), HZ);
  assert.ok(a.ships[0].x > 250);
  assert.equal(b.ships[0].x, 200);
  assert.equal(b.time, 0);
  assert.equal(config.ships[0].order, undefined);
});

test('scaled stats, stable indices and paused activation', () => {
  const original = ship(0, 'scout', 100, 250, {
    squad: 2, name: 'Vela', maxHp: 190, hp: 82, maxShield: 0, damage: 18, range: 301,
  });
  const b = createBattleSync({ ships: [original, ship(1)], ai: manual });
  const u = b.ships[0];
  assert.equal(u.id, 0);
  assert.equal(u.name, 'Vela');
  assert.equal(u.squad, 2);
  assert.equal(u.hp, 82);
  assert.equal(u.maxHp, 190);
  assert.equal(u.shield, 0);
  assert.equal(u.range, 301);
  assert.equal(u.damage, 18);
  assert.equal(b.order([0, 0, 10], 'move', { x: 1200, y: 250 }), 1);
  assert.equal(u.tx, 1200);
  assert.equal(b.ability([0, 0]), 1);
  assert.equal(b.ability(0), 0);
  assert.equal(u.abilityCooldown, TYPES.scout.cooldown);
  assert.equal(b.time, 0);
  assert.equal(b.step(0), 0);
  assert.equal(b.events[0].type, 'ability');
  assert.equal(b.events[0].source, 0);
  b.step(1);
  assert.ok(u.x > 310);
  b.order(0, 'hold');
  b.step(TYPES.scout.cooldown - 1);
  assert.equal(u.abilityDuration, 0);
  assert.equal(b.ability(0), 1);
  assert.equal(u, b.ships[0]);
});

test('line slots preserve order, a single override leaves peers untouched', () => {
  const b = createBattleSync({ ships: mirrored, ai: manual });
  assert.equal(b.order([2, 1, 3, 0], 'attackMove', { x: 800, y: 500, formation: 'line' }), 4);
  assert.deepEqual(ids.map(i => b.ships[i].ty), [407, 469, 531, 593]);
  assert.equal(b.order(0, 'focus', { target: 2 }), 0);
  assert.equal(b.order(0, 'escort', { target: 4 }), 0);
  assert.equal(b.order(0, 'escort', { target: 2 }), 1);
  assert.equal(b.ships[0].focus, 2);
  assert.equal(b.ships[1].order, 'attackMove');
  assert.equal(b.order(0, 'focus', { target: 4 }), 1);
  assert.equal(b.ships[0].target, 4);
  assert.equal(b.order(ids, 'regroup'), 4);
  assert.equal(b.ships[0].tx, 200);
  assert.equal(b.ships[0].focus, -1);
});

test('every formation travels around a central rock without hull penetration', () => {
  for (const formation of FORMATIONS) {
    const b = createBattleSync({
      ai: manual, ships: [...row(0), ship(1, 'colony', 1550, 950)], rocks,
    });
    b.order(ids, 'move', { x: 1280, y: 500, formation });
    for (let n = 0; n < HZ*25; ++n) {
      b.step(1/HZ);
      for (const i of ids) {
        const u = b.ships[i];
        assert.ok(Math.hypot(u.x-800, u.y-500) >= 90 + u.r - 0.01);
      }
    }
    for (const i of ids) {
      const u = b.ships[i];
      assert.equal(u.order, 'hold', formation);
      assert.ok(Math.hypot(u.x-u.tx, u.y-u.ty) <= 8.1, formation);
    }
  }
});

test('attack-move stops in range while a movement order passes through', () => {
  const config = {
    ai: manual, ships: [ship(0), ship(1, 'colony', 750, 600, { damage: 0 })],
  };
  const position = name => {
    const b = createBattleSync(config);
    b.order(0, name, { x: 1200, y: 500 });
    b.step(9);
    assert.ok(b.events.some(e => e.type === 'shot' && e.source === 0 && e.target === 1));
    assert.ok(b.events.some(e => e.type === 'hit' && e.x === 750));
    return b.ships[0].x;
  };
  assert.ok(position('move') > 1000);
  assert.ok(position('attackMove') < 650);
});

test('class abilities change damage, firing rate and repair nearby allies only', () => {
  function duel(activate) {
    const b = createBattleSync({ ai: manual, ships: [ship(0, 'frigate', 720), ship(1, 'cruiser', 880)] });
    if (activate) b.ability([0,1]);
    b.step(4);
    return b;
  }
  const normal = duel(false), active = duel(true);
  const pulses = b => b.events.filter(e => e.type === 'shot' && e.source === 0).length;
  assert.ok(pulses(active) > pulses(normal));
  assert.ok(active.ships[1].shield > normal.ships[1].shield);
  const damaged = { hp: 10, shield: 0 };
  const repair = createBattleSync({ ai: manual, ships: [
    ship(0, 'carrier', 200, 400), ship(0, 'colony', 200, 600),
    ship(0, 'frigate', 200, 500, damaged), ship(0, 'frigate', 600, 500, damaged), ship(1),
  ] });
  repair.ability([0, 1]);
  repair.step(3);
  assert.ok(Math.abs(repair.ships[2].hp - 25) < 0.001);
  assert.ok(Math.abs(repair.ships[2].shield - 30) < 0.001);
  assert.equal(repair.ships[3].hp, 10);
  assert.equal(repair.ships[3].shield, 0);
});

test('a captured beacon scores until the control victory and then freezes', () => {
  const b = createBattleSync({
    ai: manual, goal: 4, points: [{ x: 200, y: 500 }], ships: [ship(0), ship(1)],
  });
  b.step(2);
  assert.equal(b.points[0].progress, 0.5);
  assert.equal(b.points[0].owner, -1);
  b.step(2);
  assert.equal(b.points[0].owner, 0);
  assert.equal(b.events[0].type, 'capture');
  b.step(10);
  assert.equal(b.winner, 0);
  assert.equal(b.reason, 'control');
  assert.deepEqual(b.score, [4, 0]);
  assert.equal(b.step(1), 0);
  assert.equal(b.order(0, 'retreat'), 0);
  assert.equal(b.ability(0), 0);
});

test('withdrawal preserves survivors and timeout can end in a draw', () => {
  const b = createBattleSync({ ai: manual, ships: [ship(0), ship(1)] });
  b.order(0, 'retreat');
  b.step(10);
  assert.equal(b.winner, 1);
  assert.equal(b.reason, 'withdrawal');
  assert.equal(b.events.at(-1).type, 'escape');
  const u = b.ships[0];
  assert.ok(u.escaped && !u.alive && u.hp === u.maxHp);
  const c = createBattleSync({ ai: manual, duration: 3, ships: [ship(0), ship(1)] });
  assert.equal(c.step(100), 90);
  assert.equal(c.winner, -1);
  assert.equal(c.reason, 'timeout');
});

test('live frame partitions are deterministic and match immediate resolution', () => {
  const config = { ships: mirrored, ai, rocks, points, seed: 879 };
  const fast = createBattleSync(config);
  fast.resolve();
  for (const fps of [24, 60, 144]) {
    const b = createBattleSync(config);
    for (let i = 0; i <= fps*b.duration && b.winner === null; ++i) b.step(1/fps);
    assert.equal(b.time, fast.time);
    assert.equal(b.winner, fast.winner);
    assert.deepEqual(b.ships, fast.ships);
    assert.deepEqual(b.points, fast.points);
    assert.deepEqual(b.score, fast.score);
  }
});

test('delegated auto matches default AI across seeded mirrors', () => {
  const winners = new Set();
  for (let seed = 1; seed <= 24; ++seed) {
    const b = createBattleSync({ ships: mirrored, seed, ai });
    const manualStart = createBattleSync({ ships: mirrored, seed });
    manualStart.order(ids, 'auto');
    manualStart.step(b.duration);
    winners.add(b.resolve());
    assert.deepEqual(manualStart.ships, b.ships);
    assert.equal(manualStart.winner, b.winner);
  }
  assert.ok(winners.has(0) && winners.has(1));
});

test('a shield-broken scout takes cover, recovers and rejoins without leaving the field', () => {
  const config = { ai: [true, false], ships: [
    ship(0, 'scout', 675),
    ship(0, 'cruiser', 580, 500, { damage: 0, speed: 0 }),
    ship(1, 'frigate', 850),
  ] };
  const b = createBattleSync(config);
  const [scout, guard, opponent] = b.ships;
  b.step(5);
  assert.equal(scout.shield, 0);
  assert.ok(scout.alive && !scout.escaped && scout.x < guard.x);
  b.step(7);
  assert.ok(scout.shield > 0);
  assert.equal(scout.tx, opponent.x);
  assert.ok(scout.vx > 0);
  const manualOverride = createBattleSync(config);
  manualOverride.step(5);
  assert.equal(manualOverride.order(0, 'focus', { target: 2 }), 1);
  manualOverride.step(1);
  assert.equal(manualOverride.ships[0].tx, opponent.x);
});

test('invalid configuration and target IDs cannot reach simulation memory', () => {
  const ships = [ship(0), ship(1)];
  assert.throws(() => createBattleSync({ ships, ai: [false] }), TypeError);
  assert.throws(() => createBattleSync({ ships, seed: NaN }), RangeError);
  assert.throws(() => createBattleSync({ ships, duration: -1 }), RangeError);
  assert.throws(() => createBattleSync({ ships: Array(2) }), TypeError);
  assert.throws(() => createBattleSync({ ships: [{ ...ship(0), hp: -1 }] }), RangeError);
  assert.throws(() => createBattleSync({ ships, rocks: [{ x: 0, y: 5, r: 0 }] }), RangeError);
  assert.throws(() => createBattleSync({ ships, points: [{ x: 500, y: 500, owner: 2 }] }), RangeError);
  const b = createBattleSync({ ships });
  assert.equal(b.order(0, 'focus', { target: 2**32 + 1 }), 0);
  assert.equal(b.order(0, 'move', { x: NaN, y: 50 }), 0);
  assert.equal(b.ships[0].order, 'hold');
  assert.throws(() => b.step(NaN), RangeError);
  assert.equal(b.time, 0);
});

test('capacity limits and finite snapshots for maximum fleet size', () => {
  const half = LIMITS.ships / 2;
  const ships = Array.from({ length: LIMITS.ships }, (_, i) => {
    const side = +(i >= half);
    const offset = Math.floor((i%half)/8) * 60;
    return ship(side, 'frigate', side ? 1500-offset : 100+offset, 150 + i%8*100);
  });
  const b = createBattleSync({ ships, points, rocks });
  assert.equal(b.order(ships.map((_, i) => i), 'move', { x: 800, y: 500, formation: 'wedge' }), half);
  b.resolve();
  assert.ok(b.winner !== null && b.time <= b.duration);
  for (const u of b.ships) {
    assert.ok(u.hp >= 0 && u.hp <= u.maxHp && u.shield >= 0 && u.shield <= u.maxShield);
    assert.ok(u.x >= u.r && u.x <= 1600-u.r && u.y >= u.r && u.y <= 1000-u.r);
  }
  assert.throws(() => createBattleSync({ ships: [...ships, ship(0)] }), RangeError);
  assert.throws(() => createBattleSync({ ships: [ship(0, 'unknown')] }), TypeError);
  assert.throws(() => createBattleSync({ ships: [ship(0, 'scout', NaN)] }), RangeError);
});

test('large formations keep distinct destinations when ordered into a corner', () => {
  const ships = Array.from({ length: LIMITS.ships }, (_, i) =>
    ship(0, 'cruiser', 100+Math.floor(i/10)*65, 120+(i%10)*65));
  const b = createBattleSync({ ships });
  for (const formation of FORMATIONS) {
    const orders = { x: 5, y: 20, formation, heading: Math.PI / 4 };
    assert.equal(b.order(ships.map((_, i) => i), 'move', orders), ships.length);
    for (const u of b.ships) {
      assert.ok(u.tx >= u.r && u.ty >= u.r && u.tx <= 1600-u.r && u.ty <= 1000-u.r);
      for (const v of b.ships.slice(0,u.id)) {
        assert.ok(Math.hypot(u.tx-v.tx, u.ty-v.ty) > u.r+v.r, formation);
      }
    }
  }
});
