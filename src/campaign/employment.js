import { forecast, output, owned, workTurns, slots } from './state.js';
import { colonyOutput, jobsFor, jobCapacity, manualPlan, POP_LIMIT, SPECIALISTS } from './workforce.js';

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
  const tech=s.factions[w.owner].tech;
  const rates=output(s,draft);
  if(empire.finishing) {
    // Credits, alloy and science are collected before the current technology
    // completes. Its growth and work effects already apply to this turn.
    const next=colonyOutput(draft,[...tech,empire.finishing]);
    rates.growth=next.growth;
    rates.work=next.work;
  }
  const turns=w.pop>=POP_LIMIT?0:Math.max(1,Math.ceil((100-w.growth)/rates.growth));
  return { jobs:jobsFor(draft), rates, turns, empire,
    project:w.project?workTurns(s,draft,w.project.remaining,empire.finishing):0 };
}

// Show the actual change after giving the colony the proposed building at
// its current population. An automatic governor may change other jobs too.
export function gains(s,w,plan,replace) {
  if(plan.ship || w.buildings.includes(plan.key)) return null;
  const buildings=w.buildings.filter(k=>k!==replace || w.buildings.length<slots(s,w));
  if(buildings.length>=slots(s,w)) return null;
  const before=output(s,w);
  const after=output(s,{...w,buildings:[...buildings,plan.key]});
  return Object.fromEntries(Object.keys(before).map(k=>[k,after[k]-before[k]]).filter(([,v])=>v));
}

export function bestIncomeColony(s) {
  return owned(s).map(w=>({w,gain:output(s,w,{focus:'credits'}).credits-output(s,w).credits}))
    .sort((a,b)=>b.gain-a.gain)[0];
}
