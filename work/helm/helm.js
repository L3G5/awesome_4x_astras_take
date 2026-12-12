// Browser and Node adapter. A compiled module is shared. Every encounter gets
// its own instance and fixed-size memory, so resolving one cannot mutate another.
export const HZ = 30;
export const WIDTH = 1600, HEIGHT = 1000, DEPLOY_ZONE = 420;
export const LIMITS = Object.freeze({ ships: 108, rocks: 16, points: 8 });

export const TYPES = {
  scout: {
    r: 12, maxHp: 82, maxShield: 36, speed: 154, damage: 5, range: 185,
    turn: 3.4, interval: 0.85, cooldown: 19, duration: 5,
    ability: 'Slipstream',
    description: 'Move 85% faster, turn 50% faster and take half damage for 5s.',
  },
  frigate: {
    r: 16, maxHp: 150, maxShield: 65, speed: 106, damage: 12, range: 235,
    turn: 2.1, interval: 1.25, cooldown: 22, duration: 5,
    ability: 'Overcharge',
    description: 'Recharge pulses twice as fast for 5s.',
  },
  cruiser: {
    r: 23, maxHp: 330, maxShield: 125, speed: 68, damage: 29, range: 310,
    turn: 1.28, interval: 2.7, cooldown: 25, duration: 6,
    ability: 'Bulwark',
    description: 'Reduce incoming damage by 70% for 6s.',
  },
  carrier: {
    r: 21, maxHp: 220, maxShield: 90, speed: 76, damage: 15, range: 335,
    turn: 1.6, interval: 2, cooldown: 25, duration: 5,
    ability: 'Renewal',
    description: 'Restore 10 shields per second to allies within 200, including self, for 5s.',
  },
  colony: {
    r: 19, maxHp: 155, maxShield: 70, speed: 82, damage: 4, range: 165,
    turn: 1.35, interval: 2, cooldown: 30, duration: 6,
    ability: 'Menders',
    description: 'Repair 5 hull per second on allies within 200, including self, for 6s.',
  },
};
for (const stats of Object.values(TYPES)) Object.freeze(stats);
Object.freeze(TYPES);

const classes = Object.keys(TYPES);
export const ORDERS = Object.freeze(['hold', 'move', 'focus', 'escort', 'regroup', 'retreat', 'attackMove', 'auto']);
export const FORMATIONS = Object.freeze(['line', 'wedge', 'column', 'loose']);
const events = ['shot', 'hit', 'destroy', 'ability', 'escape', 'capture'];
const reasons = [null, 'elimination', 'withdrawal', 'control', 'timeout'];

// Only watching or practicing an archived fight loads that engine. Keep
// its module separate so current battles always get current rules.
export const HELM_VERSION = 3;
const builds = new Map([[1,{}],[2,{}],[HELM_VERSION,{}]]);
export const knownHelm = version=>builds.has(version);
async function load(bytes, version) {
  // The portable PC file carries all generations for offline replays.
  const local=globalThis.document?.getElementById('embedded-helm-'+version)?.textContent;
  if(!bytes && local) bytes=Uint8Array.from(atob(local),ch=>ch.charCodeAt(0));
  if (!bytes) {
    const url = version === 1 ? new URL('./legacy-v1.wasm', import.meta.url)
      : version === 2 ? new URL('./legacy-v2.wasm', import.meta.url)
      : new URL('./helm.wasm', import.meta.url);
    if (url.protocol === 'file:' && globalThis.process?.versions?.node) {
      const nodeFS = 'node:fs/promises';
      const fs = await import(/* @vite-ignore */ nodeFS);
      bytes = await fs.readFile(url);
    } else {
      const response = await fetch(url);
      if (!response.ok) throw new Error(`Could not load Helm (${response.status})`);
      bytes = await response.arrayBuffer();
    }
  }
  return WebAssembly.compile(bytes);
}

export async function initHelm(bytes, version = HELM_VERSION) {
  const build = builds.get(version);
  if (!build) throw new Error('Unknown battle rules');
  try {
    build.loading ??= load(bytes, version);
    build.module = await build.loading;
    return build.module;
  } catch (error) {
    build.loading = null;
    throw error;
  }
}

export async function createBattle(config) {
  await initHelm();
  return createBattleSync(config);
}

function number(value, field, min = -1e6, max = 1e6) {
  if (!Number.isFinite(value) || value < min || value > max)
    throw new RangeError(`Invalid ${field}: ${value}`);
  return value;
}

function spawn(input, id, core, ai) {
  if (!input || typeof input !== 'object') throw new TypeError(`Invalid ship ${id}`);
  const { type, side } = input;
  const code = classes.indexOf(type);
  if (code < 0 || (side !== 0 && side !== 1)) throw new TypeError(`Invalid type or side for ship ${id}`);
  const stats = TYPES[type];
  const heading = number(input.heading ?? (side ? Math.PI : 0), 'heading');
  const u = { ...input, id, squad: number(input.squad ?? 0, 'squad') };
  if (!Number.isInteger(u.squad)) throw new RangeError('Squad IDs must be integers');
  for (const key of Object.keys(stats)) u[key] = input[key] ?? stats[key];
  u.maxHp = number(input.maxHp ?? Math.max(stats.maxHp, input.hp ?? 0), 'maxHp', 0.01);
  u.maxShield = number(input.maxShield ?? Math.max(stats.maxShield, input.shield ?? 0), 'maxShield', 0);
  u.hp = number(input.hp ?? u.maxHp, 'hp', 0, u.maxHp);
  u.shield = number(input.shield ?? u.maxShield, 'shield', 0, u.maxShield);
  // Weapon cooldown in snapshots counts down. Keep the ability's base
  // recharge time separate so UI can also show progress after activation.
  u.recharge = number(u.cooldown, 'cooldown', 1/HZ);
  core.spawn(side, code, +!!ai[side], number(u.x, 'x'), number(u.y, 'y'),
    Math.cos(heading), Math.sin(heading), number(u.r, 'r', 1, 100),
    u.hp, u.maxHp, u.shield, u.maxShield, number(u.speed, 'speed', 0, 2000),
    number(u.damage, 'damage', 0), number(u.range, 'range', 0),
    number(u.turn, 'turn', 0, 10), number(u.interval, 'interval', 1/HZ),
    u.recharge, number(u.duration, 'duration', 1/HZ));
  return u;
}

function circle(c, defaultRadius) {
  return { ...c, x: number(c.x, 'x'), y: number(c.y, 'y'), r: number(c.r ?? defaultRadius, 'r', 1, 2000) };
}

export function createBattleSync({
  ships, rocks = [], points = [], duration = 150, goal = 60, seed = 1, ai = [false, true],
}, version = HELM_VERSION) {
  const module = builds.get(version)?.module;
  if (!module) throw new Error('Call await initHelm() before createBattleSync()');
  for (const [key, items] of Object.entries({ ships, rocks, points })) {
    if (!Array.isArray(items) || items.length > LIMITS[key])
      throw new RangeError(`Expected up to ${LIMITS[key]} ${key}`);
  }
  if (!Number.isSafeInteger(seed)) throw new RangeError('Seed must be an integer');
  if (!Array.isArray(ai) || ai.length !== 2 || typeof ai[0] !== 'boolean' || typeof ai[1] !== 'boolean')
    throw new TypeError('AI settings must specify a boolean for each side');

  const core = new WebAssembly.Instance(module).exports;
  const ticks = Math.round(number(duration, 'duration', 1/HZ, 3600) * HZ);
  const goalTicks = Math.round(number(goal, 'goal', 0) * HZ);
  core.reset(ticks, goalTicks, seed);
  rocks = Array.from(rocks, rock => circle(rock, 45));
  for (const rock of rocks) core.addRock(rock.x, rock.y, rock.r);
  points = Array.from(points, point => {
    const p = circle(point, 110);
    if (![-1, 0, 1].includes(p.owner ?? -1)) throw new RangeError('Invalid owner');
    core.addPoint(p.x, p.y, p.r, p.owner ?? -1);
    return p;
  });
  ships = Array.from(ships, (input, i) => spawn(input, i, core, ai));
  core.begin();

  const buffer = core.memory.buffer;
  const units = new Float32Array(buffer, core.shipData(), ships.length * 19);
  const control = new Float32Array(buffer, core.pointData(), points.length * 2);
  const fx = new Float32Array(buffer, core.eventData(), 1024 * 10);
  const selected = new Int32Array(buffer, core.selection(), LIMITS.ships);
  const placements = new Float32Array(buffer, core.previewData(), LIMITS.ships * 4);
  let remainder = 0;

  function refresh() {
    for (let i = 0, j = 0; i < ships.length; ++i, j += 19) {
      const u = ships[i];
      u.x = units[j];
      u.y = units[j+1];
      u.vx = units[j+2];
      u.vy = units[j+3];
      u.heading = units[j+4];
      u.hp = units[j+5];
      u.shield = units[j+6];
      u.order = ORDERS[units[j+7]];
      u.tx = units[j+8];
      u.ty = units[j+9];
      u.target = units[j+10];
      u.focus = units[j+11];
      u.alive = !!units[j+12];
      u.escaped = !!units[j+13];
      u.cooldown = units[j+14];
      u.abilityCooldown = units[j+15];
      u.abilityDuration = units[j+16];
      u.kills = units[j+17];
      u.dealt = units[j+18];
    }
    for (let i = 0; i < points.length; ++i) {
      points[i].owner = control[i*2];
      points[i].progress = control[i*2+1];
    }
    battle.score[0] = core.getScore(0)/HZ;
    battle.score[1] = core.getScore(1)/HZ;
    battle.time = core.getTime()/HZ;
    battle.reason = reasons[core.getReason()];
    battle.winner = battle.reason ? core.getWinner() : null;
  }

  function selection(ids) {
    let n = 0;
    for (const id of new Set(typeof ids === 'number' ? [ids] : ids)) {
      if (Number.isInteger(id) && ships[id]?.alive) selected[n++] = id;
    }
    return n;
  }

  function arrange(ids, name, options, peek) {
    const { x, y, heading, target = -1, formation = 'line' } = options;
    const deploying = name === 'deploy';
    const kind = deploying ? ORDERS.length : ORDERS.indexOf(name);
    const layout = FORMATIONS.indexOf(formation);
    if (kind < 0 || layout < 0) throw new TypeError('Unknown order or formation');
    const move = deploying || name === 'move' || name === 'attackMove' ||
      (name === 'regroup' && (x != null || y != null));
    if (move && !(Number.isFinite(x) && Number.isFinite(y))) return 0;
    if ((name === 'focus' || name === 'escort') &&
        (!Number.isInteger(target) || !ships[target]?.alive)) return 0;
    const oriented = Number.isFinite(heading);
    const dx = oriented ? Math.cos(heading) : 0, dy = oriented ? Math.sin(heading) : 0;
    const px = move ? Math.max(0, Math.min(x, WIDTH)) : -1;
    const py = move ? Math.max(0, Math.min(y, HEIGHT)) : -1;
    const n = selection(ids);
    if (peek) return core.preview(n,kind,px,py,layout,dx,dy);
    const count = deploying ? core.deploy(n,px,py,layout,dx,dy)
      : core.command(n,kind,px,py,target,layout,dx,dy);
    if (count) refresh();
    return count;
  }

  function order(ids, name, options = {}) {
    return arrange(ids,name,options,false);
  }

  function preview(ids, name, options = {}) {
    if (!['move','attackMove','regroup','deploy'].includes(name)) return [];
    const count = arrange(ids,name,options,true);
    const result = [];
    for (let i = 0; i < count*4; i += 4) {
      result.push({
        id: placements[i], x: placements[i+1], y: placements[i+2], heading: placements[i+3],
      });
    }
    return result;
  }

  function deploy(ids, options = {}) {
    return arrange(ids,'deploy',options,false);
  }

  function delegate() {
    const count = core.delegate();
    if (count) refresh();
    return count;
  }

  function ability(ids) {
    const count = core.trigger(selection(ids));
    if (count) refresh();
    return count;
  }

  function step(seconds) {
    battle.events = [];
    if (battle.reason) return 0;
    remainder += number(seconds, 'seconds', 0) * HZ;
    const requested = Math.floor(remainder + 1e-8);
    remainder -= requested;
    const ran = requested ? core.run(requested) : 0;
    if (ran) refresh();
    const count = core.drain();
    for (let i = 0, j = 0; i < count; ++i, j += 10) {
      battle.events.push({
        type: events[fx[j]], source: fx[j+1], target: fx[j+2],
        x: fx[j+3], y: fx[j+4], tx: fx[j+5], ty: fx[j+6],
        value: fx[j+7], side: fx[j+8], time: fx[j+9],
      });
    }
    return ran;
  }

  function resolve() {
    core.resolve();
    battle.events = [];
    refresh();
    return battle.winner;
  }

  const battle = {
    ships, rocks, points, duration: ticks/HZ, goal: goalTicks/HZ, seed,
    score: [0, 0], events: [], step, order, preview, deploy, delegate, ability, resolve,
  };
  refresh();
  return battle;
}
