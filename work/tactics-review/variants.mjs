import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import * as original from '../helm/helm.js';
import * as candidate from '../helm/helm.js?candidate';
import { skirmish } from '../../src/battle/scenarios.js';

export const engines = [original, candidate];
export const hashes = [];
const files = ['./scratch/base/helm.wasm', './scratch/helm.wasm'];
for (const [i, engine] of engines.entries()) {
  const bytes = readFileSync(new URL(files[i], import.meta.url));
  hashes.push(createHash('sha256').update(bytes).digest('hex'));
  await engine.initHelm(bytes);
}
export const custom = (blue, red = blue) => skirmish('custom', { blue, red, enemy: 2, arena: 'breach' });
