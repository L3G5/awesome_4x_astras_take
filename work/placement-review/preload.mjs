// Inject the disposable binary into this Node process only.
import {readFileSync} from 'node:fs';
import {initHelm} from '../helm/helm.js';
await initHelm(readFileSync(new URL('scratch/local/helm.wasm',import.meta.url)));
