import { TECH, SHIPS } from './catalog.js';
import { colonyOutput, jobsFor, reassign } from './workforce.js';

export const SLOT_STEPS=[6,10,14];
export const nextSlot=w=>SLOT_STEPS.find(n=>n>w.pop);
export const buildingSlots=(w,tech)=>3+SLOT_STEPS.filter(n=>w.pop>=n).length+Number(tech.includes('forge'));

// Work is supplied by the old population. A new person can open a slot
// before the project completes. Only the campaign launches ships and logs
// events. Previews use this exact same tick on disposable colonies.
export function produce(w,tech,rates) {
  w.growth+=rates.growth;
  const arrivals=Math.floor(w.growth/100);
  w.pop+=arrivals;
  w.growth%=100;
  let completed=null;
  if(w.project) w.project.remaining-=rates.work;
  if(w.project && w.project.remaining<=0) {
    completed=w.project;
    const {key,replace}=completed;
    if(!SHIPS[key]) {
      if(replace && w.buildings.length>=buildingSlots(w,tech)) w.buildings=w.buildings.filter(k=>k!==replace);
      w.buildings.push(key);
    }
    w.project=null;
  }
  reassign(w);
  return {grew:arrivals>0,completed};
}
export const copyColony=w=>({...w,buildings:[...w.buildings],project:w.project?{...w.project}:null});

// Project only orders already placed. Science is collected before research
// finishes. Growth and construction benefit from the new technology that turn.
// No extra structures, research or changes to trade are assumed.
export function projectColony(source,tech,remaining,research,includeGrowth=true,f={}) {
  const w=copyColony(source);
  const colonies=research?[w,...research.others.map(copyColony)]:[w];
  const slot=nextSlot(w);
  const target=includeGrowth ? slot??w.pop+1 : w.pop;
  let bank=research?.bank,project=0,turns=0,milestone=0,after=null,nextJobs=null,rates;
  let study=research?.key,completion=null;
  const hadForge=tech.includes('forge');
  for(let t=1;t<=64;t++) {
    const output=colonies.map(world=>colonyOutput(world,tech,world.staff,f));
    if(t===1) rates={...output[0]};
    if(study) {
      bank+=research.income(output.reduce((total,y)=>total+y.science,0));
      if(bank>=TECH[study].cost) {
        tech=[...tech,study];
        study=null;
        colonies.length=1;
        output[0]=colonyOutput(w,tech,w.staff,f);
        if(t===1) { rates.work=output[0].work;rates.growth=output[0].growth; }
      }
    }
    if(remaining>0) {
      remaining-=output[0].work;
      if(remaining<=0) project=t;
    }
    for(const [i,world] of colonies.entries()) {
      const {grew,completed}=produce(world,tech,output[i]);
      if(i) continue;
      // Snapshot the moment the project actually lands. An arriving worker
      // or Orbital works can save a fallback building on this very tick.
      if(completed && !SHIPS[completed.key]) {
        completion={elapsed:t,pop:w.pop,jobs:jobsFor(w),rates:colonyOutput(w,tech,w.staff,f),
          replace:completed.replace || null,kept:!!completed.replace && w.buildings.includes(completed.replace),
          newPopulationSlot:w.pop>=slot,newTechSlot:!hadForge && tech.includes('forge')};
      }
      if(!grew) continue;
      if(!turns) { turns=t;nextJobs=jobsFor(w);after=colonyOutput(w,tech,w.staff,f); }
      if(!milestone && w.pop>=slot) milestone=t;
    }
    if(remaining<=0 && w.pop>=target) break;
    // Beyond the campaign horizon only the next arrival can matter.
    if(t>=40 && turns && remaining<=0) break;
    if(t===64 && remaining>0) project=t+Math.ceil(remaining/output[0].work);
  }
  return {rates,project,turns,after,nextJobs,milestone,slot,completion};
}
