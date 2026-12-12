// Job decisions are free. Income and production only accrue on turn change.
// Everyone contributes one credit and one construction before their job.
// A new person on a manual plan is a clerk until reassigned.
export const POP_LIMIT=8;
export const JOBS={
  clerk:{name:'Clerks',resource:'credits',rate:2,icon:'credits',source:'Every colony'},
  grower:{name:'Growers',resource:'growth',rate:18,icon:'sprout',source:'Every growing colony'},
  engineer:{name:'Engineers',resource:'work',rate:3,icon:'industry',source:'Shipyard, Foundry or bastion'},
  miner:{name:'Miners',resource:'ore',rate:4,icon:'ore',source:'Extractor or Foundry'},
  researcher:{name:'Researchers',resource:'science',rate:3,icon:'science',source:'More with a lab, Academy or beacon'},
  broker:{name:'Brokers',resource:'credits',rate:5,icon:'credits',source:'Exchange'},
};
export const SPECIALISTS=Object.keys(JOBS).slice(1);
export const FOCUS={balanced:'Balanced',growth:'Growth',work:'Construction',ore:'Alloy',science:'Research',credits:'Credits',manual:'Manual'};

export const jobCapacity=w=>({
  clerk:w.pop,
  grower:w.pop<POP_LIMIT?2:0,
  engineer:Number(w.charter==='industry')+2*w.buildings.includes('yard')+Number(w.buildings.includes('bastion')),
  miner:Number(w.charter==='industry')+2*w.buildings.includes('mine'),
  researcher:1+Number(w.charter==='learning')+2*w.buildings.includes('lab')+Number(w.buildings.includes('beacon')),
  broker:2*w.buildings.includes('market'),
});

export function jobsFor(w,plan=w.staff) {
  const jobs={clerk:0,grower:0,engineer:0,miner:0,researcher:0,broker:0};
  if(!w.pop) return jobs;
  const cap=jobCapacity(w);
  let free=w.pop;
  function give(role,n=1) {
    const assigned=Math.min(free,n,cap[role]-jobs[role]);
    jobs[role]+=assigned;
    free-=assigned;
  }
  if(plan?.focus==='manual') {
    for(const key of SPECIALISTS) give(key,plan.jobs[key]);
  } else {
    const focus=plan?.focus;
    if(focus && focus!=='balanced') {
      for(const key of SPECIALISTS) if(JOBS[key].resource===focus) give(key,free);
      if(focus==='credits') give('clerk',free);
    }
    // Reserve an income and favor the settlement's charter. A new hire
    // fills a specialist opening if possible. Limits apply to every role.
    const income=()=>give(jobs.broker<cap.broker?'broker':'clerk');
    income();
    if(w.charter==='learning') give('researcher');
    else give('miner');
    give('researcher');
    income();
    give('engineer');
    give('miner');
    give('researcher');
    give('engineer');
    give('broker',free);
    give('grower');
    give('researcher',free);
    give('miner',free);
    give('engineer',free);
  }
  give('clerk',free);
  return jobs;
}

export function manualPlan(jobs) {
  return {focus:'manual',jobs:Object.fromEntries(SPECIALISTS.map(key=>[key,jobs[key]]))};
}

export function validStaff(w,plan) {
  if(!w.pop || !plan || typeof plan!=='object' || Array.isArray(plan) ||
     typeof plan.focus!=='string' || !Object.hasOwn(FOCUS,plan.focus)) return false;
  if(plan.focus!=='manual') return Object.keys(plan).length===1;
  const {jobs}=plan,cap=jobCapacity(w);
  if(!jobs || typeof jobs!=='object' || Array.isArray(jobs) || Object.keys(jobs).length!==SPECIALISTS.length) return false;
  return SPECIALISTS.every(k=>Number.isInteger(jobs[k]) && jobs[k]>=0 && jobs[k]<=cap[k]) &&
    SPECIALISTS.reduce((sum,k)=>sum+jobs[k],0)<=w.pop;
}

// Apply once after a structural change. Workers whose positions disappeared
// return to the clerk pool. A recaptured world starts under automatic control.
export function reassign(w) {
  if(w.staff?.focus==='manual') w.staff=manualPlan(jobsFor(w));
  if(w.staff?.focus==='growth' && w.pop>=POP_LIMIT) delete w.staff;
}

export function colonyOutput(w,tech,plan=w.staff) {
  const jobs=jobsFor(w,plan);
  const built=k=>w.buildings.includes(k);
  const academy=w.charter==='learning',foundry=w.charter==='industry';
  return {
    credits:4+w.pop+jobs.clerk*JOBS.clerk.rate+jobs.broker*JOBS.broker.rate+
      (built('market')?(tech.includes('guilds')?7:3):0)+(academy?3:0),
    ore:w.ore+jobs.miner*JOBS.miner.rate+(built('mine')?2:0)+(foundry?2:0),
    science:w.science+jobs.researcher*JOBS.researcher.rate+(built('lab')?(tech.includes('physics')?6:2):0)+
      (academy?3:0)+w.insight,
    work:4+w.pop+jobs.engineer*JOBS.engineer.rate+(foundry?3:0)+(tech.includes('forge')?3:0)+w.works,
    growth:w.pop>=POP_LIMIT?0:(w.harsh?14:24)*(tech.includes('bios')?2:1)+jobs.grower*JOBS.grower.rate,
  };
}
