// Exercise complete patrol routes, with their actual persistent damage and rank.
// trials.mjs hashes the production file even when initHelm has been preloaded.
// Record the loaded bytes explicitly, and compare only the actual trial data.
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';

const run = (version, batch) => JSON.parse(readFileSync(new URL('./scratch/' + version + batch + '.json', import.meta.url)));

function compare(batch) {
  const a = run("old", batch), b = run("new", batch);
  assert.deepEqual(a.seeds, b.seeds);
  const totals = {};
  const stages = Object.keys(a.totals.delegate);
  const played = s => Object.values(s.totals).flatMap(k => Object.values(k)).reduce((v,t) => v + t.n, 0);
  for (const plan of a.plans) {
    const wins = s => stages.map(k => s.totals[plan][k].w);
    const changed = a.seeds.filter(seed => a.records[seed][plan] !== b.records[seed][plan]).length;
    totals[plan] = { original: wins(a), candidate: wins(b), changed };
  }
  return { stages, seeds: a.seeds.length, battles: [played(a), played(b)], totals };
}

const sha256 = path => createHash('sha256').update(readFileSync(new URL(path, import.meta.url))).digest('hex');
const modules = ['./scratch/base/helm.wasm', './scratch/helm.wasm'].map(sha256);
const bell17 = compare("Bell");
assert(Object.values(bell17.totals).every(t => !t.changed));
const breakwater = compare("Breakwater");
console.log(JSON.stringify({ modules, bell17, breakwater }, null, 2));
