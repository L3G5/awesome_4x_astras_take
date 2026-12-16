import { forecast, output, owned, colonyForecast, slots } from './state.js';
import { JOBS, jobsFor, jobCapacity, manualPlan, SPECIALISTS } from './workforce.js';

// A draft moves a worker to or from the unallocated clerk pool. This leaves
// every other specialist in place and lets the user cancel the entire draft.
export function transfer(w,plan,role,change) {
  if(!SPECIALISTS.includes(role) || ![1,-1].includes(change)) return null;
  const jobs=jobsFor(w,plan);
  if(change>0 && (!jobs.clerk || jobs[role]>=jobCapacity(w)[role])) return null;
  if(change<0 && !jobs[role]) return null;
  jobs[role]+=change;
  return manualPlan(jobs);
}

export function staffPreview(s,w,plan=w.staff) {
  const draft={...w,staff:plan};
  const empire=forecast({...s,worlds:s.worlds.map(o=>o===w?draft:o)},w.owner);
  return { jobs:jobsFor(draft),empire,...colonyForecast(s,draft) };
}

// Show the actual change after giving the colony the proposed building at
// its current population. An automatic governor may change other jobs too.
export function buildingImpact(s,w,plan,replace) {
  if(plan.ship || w.buildings.includes(plan.key)) return null;
  const buildings=w.buildings.filter(k=>k!==replace || w.buildings.length<slots(s,w));
  if(buildings.length>=slots(s,w)) return null;
  const proposed={...w,buildings:[...buildings,plan.key]};
  return compare(output(s,w),output(s,proposed),jobsFor(w),jobsFor(proposed),s.factions[w.owner].species);
}

// On a full colony the chosen replacement is conditional. Compare today's
// workforce with the projected workforce on the actual completion turn.
export function replacementForecast(s,w,plan,replace) {
  if(plan.ship || !replace || !w.buildings.includes(replace) || w.buildings.includes(plan.key)) return null;
  const project=w.project?.key===plan.key?w.project:{key:plan.key,replace,remaining:plan.work};
  const {completion}=colonyForecast(s,{...w,project},project.remaining,false);
  if(!completion) return null;
  return {...completion,...compare(output(s,w),completion.rates,jobsFor(w),completion.jobs,s.factions[w.owner].species)};
}

function compare(before,after,from,to,species) {
  const moves={},workers={};
  for(const [role,{rate,resource}] of Object.entries(JOBS)) {
    if(from[role]===to[role]) continue;
    moves[role]=to[role]-from[role];
    workers[resource]=(workers[resource]||0)+rate*moves[role];
  }
  if(species==='vesper' && moves.broker) {
    workers.credits-=2*moves.broker;
    workers.science=(workers.science||0)+3*moves.broker;
  }
  const delta=only=>Object.fromEntries(Object.keys(before).map(k=>[k,after[k]-before[k]-(only?(workers[k]||0):0)]).filter(([,v])=>v));
  return {total:delta(false),structure:delta(true),workers,moves};
}
export function gains(s,w,plan,replace) {
  return buildingImpact(s,w,plan,replace)?.total??null;
}

export function bestIncomeColony(s) {
  return owned(s).map(w=>({w,gain:output(s,w,{focus:'credits'}).credits-output(s,w).credits}))
    .sort((a,b)=>b.gain-a.gain)[0];
}
