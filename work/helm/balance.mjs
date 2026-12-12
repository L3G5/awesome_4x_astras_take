// Paired scout survivability check. Run from any directory with Node 22.
// Optional first argument is an alternate WASM image to compare locally.
import { readFile } from 'node:fs/promises';
import { initHelm, createBattleSync, TYPES } from './helm.js';
import { setupBattle, skirmish } from '../../src/battle/scenarios.js';

await initHelm(await readFile(process.argv[2] ?? new URL('./helm.wasm', import.meta.url)));
const N = 32;
const roster = ['scout', 'frigate', 'cruiser', 'frigate'];
const mirror = ys => ({
  ships: [0,1].flatMap(side => roster.map((type, i) =>
    ({ side, type, x: side ? 1400 : 200, y: 350 + i*100 }))),
  duration: 90, goal: 45, points: ys.map(y => ({ x: 800, y, r: 105 })),
});

const campaign = perk => setupBattle({
  arena: 'breach',
  blue: ['frigate', 'frigate', 'frigate', 'scout'].map(type => ({
    type,
    maxShield: Math.round(TYPES[type].maxShield * (perk === 'shield' ? 1.15 : 1)),
    speed: TYPES[type].speed * (perk === 'pilot' && type === 'scout' ? 1.2 : 1),
  })),
  red: ['frigate', 'frigate', 'scout'].map(type => ({ type })),
});

const cases = {
  center: mirror([500]),
  split: mirror([500, 145, 855]),
  opening: campaign(),
  shields: campaign('shield'),
  pilot: campaign('pilot'),
  first: skirmish('first'),
  divide: skirmish('divide'),
  siege: skirmish('siege'),
  passage: skirmish('passage'),
};

function probe(config) {
  let wins = 0, draws = 0, timeouts = 0, scouts = 0, saved = 0;
  let hull = 0, survivors = 0, time = 0, score = 0;
  for (let seed = 1; seed <= N; ++seed) {
    const b = createBattleSync({ ...config, seed });
    b.resolve();
    wins += b.winner === 0;
    draws += b.winner === -1;
    timeouts += b.reason === 'timeout';
    time += b.time;
    score += b.score[0];
    for (const u of b.ships) {
      if (u.side !== 0) continue;
      if (u.type === 'scout') {
        ++scouts;
        saved += u.alive;
      }
      hull += u.hp;
      survivors += u.alive;
    }
  }
  const mean = total => +(total/N).toFixed(2);
  return { wins, draws, timeouts, scouts, saved, survivors: mean(survivors),
    hull: mean(hull), score: mean(score), seconds: mean(time) };
}

console.table(Object.fromEntries(Object.entries(cases).map(([id, config]) => [id, probe(config)])));
