import { CATALOG, SHIPS } from './catalog.js';
import { blueprint, fleetOf, flight, owned, colonyForecast, slots } from './state.js';

// Use the same legality checks as the actual commission. Comparing a full
// world can never replace a structure without a separate player choice.
export function sitesFor(s,project) {
  const compare=Object.hasOwn(CATALOG,project);
  const sites=owned(s).map(w=>{
    const outlook=colonyForecast(s,w),yields=outlook.rates, plan=compare?blueprint(s,w,project):null;
    const needsSpace=compare && !Object.hasOwn(SHIPS,project) && !w.project
      && !w.buildings.includes(project) && w.buildings.length>=slots(s,w);
    const replacement=needsSpace && !blueprint(s,w,project,0,w.buildings[0]).reason;
    const eligible=compare && (!plan.reason || replacement);
    return {w,outlook,yields,plan,replacement,eligible};
  });
  return compare ? sites.sort((a,b)=>Number(b.eligible)-Number(a.eligible) ||
    a.plan.turns-b.plan.turns || Number(a.replacement)-Number(b.replacement) || b.yields.work-a.yields.work || a.w.id-b.w.id) : sites;
}

export function itinerary(s,id) {
  const team=fleetOf(s,id);
  if (!team || team.destination==null) return null;
  const preview=flight(s,team,team.destination);
  const dest=s.worlds[team.destination], next=s.worlds[preview.next];
  return {dest,next,preview,border:preview.reason==='Closed border'?next.owner:null};
}
