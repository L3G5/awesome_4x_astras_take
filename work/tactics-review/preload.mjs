// Preload one variant in a fresh process. Both patrol and replay otherwise
// use their normal adapter. The trials script's source hash refers to the file
// in the live tree, so patrol.mjs reports hashes from the two actual modules.
import { readFileSync } from 'node:fs';
import { initHelm } from '../helm/helm.js';
const variant = process.env.HELM_BASELINE === '1' ? 'base/' : '';
const bytes = readFileSync(new URL('./scratch/' + variant + 'helm.wasm', import.meta.url));
await initHelm(bytes);
