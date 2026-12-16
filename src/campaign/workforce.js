import { hasMinister } from './council.js';

// Population is fixed point. Whole workers take jobs, while the entire
// population contributes to orders and Legacy. Old saves use the same units.
export const hundredths=w=>w.pop*100+w.growth;
export const population=w=>hundredths(w)/100;
export const JOBS={
  clerk:{name:'Clerks',resource:'credits',rate:2,icon:'credits',source:'Every colony'},
  grower:{name:'Growers',resource:'growth',rate:18,icon:'sprout',source:'Every colony'},
  engineer:{name:'Engineers',resource:'work',rate:3,icon:'industry',source:'Shipyard, Foundry or bastion'},
  miner:{name:'Miners',resource:'ore',rate:4,icon:'ore',source:'Extractor or Foundry'},
  researcher:{name:'Researchers',resource:'science',rate:3,icon:'science',source:'More with a lab, Academy or beacon'},
  broker:{name:'Brokers',resource:'credits',rate:5,icon:'credits',source:'Exchange'},
  dispatcher:{name:'Dispatchers',resource:'administration',rate:6,icon:'orders',source:'Relay office'},
  fabricator:{name:'Fabricators',resource:'work',rate:5,icon:'industry',source:'Ring habitat'},
  metallurgist:{name:'Metallurgists',resource:'ore',rate:6,icon:'ore',source:'Refinery'},
  astronomer:{name:'Astronomers',resource:'science',rate:5,icon:'science',source:'Observatory'},
};
export const SPECIALISTS=Object.keys(JOBS).slice(1);
const original=['grower','engineer','miner','researcher','broker'];
const experts=['dispatcher','fabricator','metallurgist','astronomer'];
export const FOCUS={balanced:'Balanced',growth:'Growth',work:'Construction',ore:'Alloy',science:'Research',credits:'Credits',administration:'Orders',manual:'Manual'};

export const jobCapacity=w=>({
  clerk:w.pop,
  grower:2,
  engineer:Number(w.charter==='industry')+2*w.buildings.includes('yard')+Number(w.buildings.includes('bastion')),
  miner:Number(w.charter==='industry')+2*w.buildings.includes('mine'),
  researcher:1+Number(w.charter==='learning')+2*w.buildings.includes('lab')+Number(w.buildings.includes('beacon')),
  broker:2*w.buildings.includes('market'),
  dispatcher:2*w.buildings.includes('relay'),
  fabricator:2*w.buildings.includes('habitat'),
  metallurgist:2*w.buildings.includes('refinery'),
  astronomer:2*w.buildings.includes('observatory'),
});

export function jobsFor(w,plan=w.staff) {
  const jobs={clerk:0,grower:0,engineer:0,miner:0,researcher:0,broker:0,dispatcher:0,fabricator:0,metallurgist:0,astronomer:0};
  if(!w.pop) return jobs;
  const cap=jobCapacity(w);
  let free=w.pop;
  function give(role,n=1) {
    const assigned=Math.min(free,n,cap[role]-jobs[role]);
    jobs[role]+=assigned;
    free-=assigned;
  }
  if(plan?.focus==='manual') {
    for(const key of SPECIALISTS) give(key,plan.jobs[key]??0);
  } else {
    const focus=plan?.focus;
    if(focus && focus!=='balanced') {
      for(const key of [...experts,...original]) if(JOBS[key].resource===focus) give(key,free);
      if(focus==='credits') give('clerk',free);
    }
    // Reserve income, staff advanced buildings and respect the charter.
    const income=()=>give(jobs.broker<cap.broker?'broker':'clerk');
    income();
    for(const key of experts) give(key);
    if(w.charter==='learning') give('researcher');
    else give('miner');
    give('researcher');
    income();
    for(const key of experts) give(key);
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
  return {focus:'manual',jobs:Object.fromEntries(SPECIALISTS.map(key=>[key,jobs[key]??0]))};
}

export function validStaff(w,plan) {
  if(!w.pop || !plan || typeof plan!=='object' || Array.isArray(plan) ||
     typeof plan.focus!=='string' || !Object.hasOwn(FOCUS,plan.focus)) return false;
  if(plan.focus!=='manual') return Object.keys(plan).length===1;
  const {jobs}=plan,cap=jobCapacity(w);
  if(!jobs || typeof jobs!=='object' || Array.isArray(jobs)) return false;
  // Version 1 manual saves predate the four advanced professions.
  const roles=Object.keys(jobs).length===original.length?original:SPECIALISTS;
  return Object.keys(jobs).length===roles.length &&
    roles.every(k=>Number.isInteger(jobs[k]) && jobs[k]>=0 && jobs[k]<=cap[k]) &&
    roles.reduce((sum,k)=>sum+jobs[k],0)<=w.pop;
}

export function reassign(w) {
  if(w.staff?.focus==='manual') w.staff=manualPlan(jobsFor(w));
}

export const crowding=w=>Math.max(0,w.pop-5-(w.buildings.includes('habitat')?3:0));

export function colonyOutput(w,tech,plan=w.staff,f={}) {
  const jobs=jobsFor(w,plan);
  const built=k=>w.buildings.includes(k);
  const academy=w.charter==='learning',foundry=w.charter==='industry';
  const gate=w.gate || w.personalGate===w.owner;
  const grants=f.policy==='homestead',industry=f.policy==='industry',inquiry=f.policy==='inquiry';
  const steward=hasMinister(f,'steward') && w.pop>=6, surveyor=hasMinister(f,'surveyor') && w.harsh;
  const city=tech.includes('arcology') && w.pop>=8, frontier=tech.includes('frontier') && w.pop<8;
  const resonance=tech.includes('resonators') && built('beacon');
  const harmonics=tech.includes('harmonics') && gate;
  const rock=f.species==='cindren';
  const coastal=f.species==='pelagic'?(w.type===0 || w.type===2?3:-2):0;
  const traders=f.species==='vesper'?jobs.broker:0;
  const base=rock?(w.harsh?24:19):w.harsh?14:24;
  const raw=base*(tech.includes('bios')?2:1)+jobs.grower*JOBS.grower.rate+
    (frontier?24:0)+(grants && w.pop<8?14:0);
  return {
    credits:4+w.pop+jobs.clerk*JOBS.clerk.rate+jobs.broker*JOBS.broker.rate-traders*2+(built('market')?(tech.includes('guilds')?7:3):0)+(academy?3:0)
      +(steward?3:0)+(resonance?12:0)+(harmonics?5:0)+(tech.includes('archives') && built('lab')?6:0)-(grants?2:0),
    ore:w.ore+(rock && (w.type===1 || w.type===4)?5:0)+jobs.miner*JOBS.miner.rate+(built('mine')?2:0)+(foundry?2:0)+jobs.metallurgist*JOBS.metallurgist.rate+
      (built('refinery')?(w.type===4?7:3):0)+(surveyor?4:0)+(frontier?4:0)+(industry?2:0),
    science:Math.max(0,w.science+coastal+traders*3+jobs.researcher*JOBS.researcher.rate+(built('lab')?(tech.includes('physics')?6:2):0)+
      (academy?3:0)+w.insight+jobs.astronomer*JOBS.astronomer.rate+(built('observatory')?(gate?7:3):0)+
      (surveyor?4:0)+(city?6:0)+(tech.includes('archives') && built('market')?6:0)+(inquiry?4:industry?-3:0)),
    work:4+w.pop+jobs.engineer*JOBS.engineer.rate+(foundry?3:0)+(tech.includes('forge')?3:0)+w.works+jobs.fabricator*JOBS.fabricator.rate+
      (steward?3:0)+(city?5:0)+(resonance?8:0)+(harmonics?5:0)+(industry?3:inquiry?-2:0),
    growth:Math.max(1,Math.floor(raw*4/(4+crowding(w)))),
    administration:jobs.dispatcher*JOBS.dispatcher.rate,
  };
}
