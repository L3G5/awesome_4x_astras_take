import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import {
  createBattle, createBattleSync, initHelm, FORMATIONS, TYPES, HZ, LIMITS, DEPLOY_ZONE, WIDTH, HEIGHT,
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

const view = b => structuredClone({
  ships:b.ships, score:b.score, points:b.points, reason:b.reason, winner:b.winner, time:b.time,
});

test('movement previews are pure and exactly match assigned slots, including around rocks', () => {
  const b = createBattleSync({ ships:mirrored, rocks, points });
  b.ability(0);
  const mixed = new Set([3,1,0,2,6,88]);
  for (const order of ['move','attackMove','regroup']) {
    for (const formation of FORMATIONS) {
      const options = { x:800, y:500, heading:Math.PI*.4, formation };
      const before = view(b);
      const ghosts = b.preview(mixed,order,options);
      assert.deepEqual(ghosts.map(v=>v.id), [3,1,0,2]);
      assert.deepEqual(b.preview(mixed,order,options), ghosts);
      assert.deepEqual(view(b),before);
      assert.equal(b.order(mixed,order,options),4);
      for (const v of ghosts) {
        const u = b.ships[v.id];
        assert.equal(v.x,u.tx);
        assert.equal(v.y,u.ty);
        assert.ok(Math.abs(v.heading-options.heading)<.002);
        assert.ok(Math.hypot(v.x-800,v.y-500)>=90+u.r-.001);
      }
    }
  }
  b.step(0);
  assert.equal(b.events[0].type,'ability');
  b.step(1);
  const keep = b.events;
  const centered = b.preview(ids,'regroup');
  assert.equal(keep,b.events);
  assert.equal(b.order(ids,'regroup'),4);
  assert.deepEqual(centered.map(v=>[v.x,v.y]),ids.map(i=>[b.ships[i].tx,b.ships[i].ty]));
  assert.deepEqual(b.preview(ids,'move',{x:0}),[]);
  assert.deepEqual(b.preview(ids,'focus',{target:4}),[]);
});

test('deployment clamps to either rear zone and uses the exact previewed facing', () => {
  const b = createBattleSync({ ships:mirrored, ai:manual });
  for (const side of [0,1]) {
    const team = ids.map(i=>i+4*side);
    const options = { x:side ? -20 : 1800, y:side ? HEIGHT+1 : -1 };
    const before = view(b);
    const proposed = b.preview(team,'deploy',options);
    assert.equal(proposed.length,4);
    assert.deepEqual(view(b),before);
    assert.equal(b.deploy(team,options),4);
    for (const ghost of proposed) {
      const u = b.ships[ghost.id];
      assert.deepEqual(ghost,{id:u.id,x:u.x,y:u.y,heading:u.heading});
      assert.equal(u.x,side ? WIDTH-DEPLOY_ZONE : DEPLOY_ZONE);
      assert.ok(u.y>=u.r && u.y<=HEIGHT-u.r);
      assert.ok(Math.abs(u.heading-(side ? Math.PI : 0))<1e-6);
      assert.equal(u.order,'auto');
      assert.equal(u.tx,u.x);
      assert.equal(u.ty,u.y);
    }
    const opts = { x:side ? 1250 : 350, y:300, heading:-1.2, formation:'loose' };
    const next = b.preview(team,'deploy',opts);
    assert.equal(next.length,4);
    assert.equal(b.deploy(team,opts),4);
    for (const u of next) {
      assert.equal(u.heading,b.ships[u.id].heading);
      assert.ok(Math.abs(u.heading-opts.heading)<.002);
    }
  }
  b.step(.5/HZ);
  assert.equal(b.deploy(0,{x:150,y:800}),1);
  b.step(.5/HZ);
  const before = view(b);
  assert.deepEqual(b.preview(0,'deploy',{x:250,y:850}),[]);
  assert.equal(b.deploy(0,{x:250,y:850}),0);
  assert.deepEqual(view(b),before);
});

test('deployment avoids stationary neighbors and rocks, preserving selection state on failure', () => {
  const b = createBattleSync({
    ships:[ship(0,'cruiser',260,200),ship(0,'scout',130,120),ship(1)],
    ai:manual, rocks:[{x:260,y:330,r:35},{x:180,y:740,r:155}],
  });
  b.order(1,'focus',{target:2});
  b.ability(1);
  const initial = view(b);
  for (const options of [{x:180,y:740},{x:100,y:NaN},{}]) {
    assert.deepEqual(b.preview(1,'deploy',options),[]);
    assert.equal(b.deploy(1,options),0);
    assert.deepEqual(view(b),initial);
  }
  assert.equal(b.deploy([0,2],{x:300,y:420}),0);
  assert.deepEqual(view(b),initial);
  for (const options of [{x:260,y:200},{x:260,y:330}]) {
    const preview = b.preview([1,1],'deploy',options);
    assert.equal(preview.length,1);
    const ghost = preview[0];
    assert.equal(b.deploy([1,1],options),1);
    const [guard,u,foe] = b.ships;
    assert.deepEqual(guard,initial.ships[0]);
    assert.deepEqual(foe,initial.ships[2]);
    assert.equal(ghost.x,u.x);
    assert.equal(ghost.y,u.y);
    assert.ok(Math.hypot(guard.x-u.x,guard.y-u.y)>=guard.r+u.r+3);
    assert.ok(Math.hypot(260-u.x,330-u.y)>=35+u.r);
    assert.equal(u.order,'auto');
    assert.equal(u.focus,-1);
    assert.equal(u.target,-1);
    assert.equal(u.abilityDuration,TYPES.scout.duration);
  }
  b.step(0);
  assert.equal(b.events.length,1);
  assert.equal(b.events[0].type,'ability');
});

test('after deployment every manual handoff replays the same outcome as immediate resolution', () => {
  for (let seed=1;seed<=16;++seed) {
    const make = () => {
      const b = createBattleSync({ships:mirrored,rocks,points,seed});
      assert.equal(b.deploy(ids,{x:310,y:445,formation:FORMATIONS[seed%4]}),4);
      b.order(ids,'attackMove',{x:880,y:340});
      b.step(1.125);
      b.order(0,'retreat');
      b.ability(1);
      return b;
    };
    const a = make(), b = make();
    a.resolve();
    const before = view(b);
    assert.equal(b.delegate(),3);
    assert.equal(b.delegate(),0);
    assert.equal(b.winner,null);
    assert.equal(b.time,before.time);
    assert.equal(b.ships[0].order,'retreat');
    assert.ok(b.ships.slice(1).every(u=>u.order==='auto'));
    for (const u of b.ships) {
      const prev = before.ships[u.id];
      for (const key of ['x','y','heading','hp','shield','abilityDuration','cooldown'])
        assert.equal(u[key],prev[key]);
    }
    b.step(0);
    assert.ok(b.events.some(e=>e.type==='ability' && e.source===1));
    while (b.winner===null) b.step(.137);
    assert.deepEqual(view(b),view(a));
    assert.equal(b.delegate(),0);
    assert.deepEqual(b.preview(ids,'move',{x:280,y:500}),[]);
  }
});
