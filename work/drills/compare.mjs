import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { initHelm, HELM_VERSION, HZ } from '../helm/helm.js';
import { DRILLS, gradeDrill } from './drills.js';
import { plans, runPlan, summary } from './plans.mjs';

await initHelm();
const bytes=readFileSync(new URL('../helm/helm.wasm',import.meta.url));
const hash=createHash('sha256').update(bytes).digest('hex');
console.log(JSON.stringify({version:HELM_VERSION,hz:HZ,sha256:hash}));
for(const {id,tick} of DRILLS) {
  for(const plan of Object.keys(plans[id])) {
    const result=runPlan(id,plan);
    console.log(JSON.stringify({id,tick,plan,passed:gradeDrill(id,result).passed,...summary(result)}));
  }
}
