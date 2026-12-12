// Use the production adapter and existing gameplay imports with the disposable
// binary for this process. Do not persist these test-only rehearsal records.
import {initHelm} from '../helm/helm.js';
import {readFileSync} from 'node:fs';
await initHelm(readFileSync(new URL('./scratch/helm.wasm',import.meta.url)));
