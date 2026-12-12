import { PLAYER, TIDE_TURNS } from './catalog.js';
import { forecast, owned, relation } from './state.js';

// Beacon sites and alignment progress are public. Treat rival income,
// pending builds and payment decisions as unknown.
export function networks(s) {
  const active=[];
  for (const f of s.factions) {
    if (f.eliminated) continue;
    const id=f.id, ours=id===PLAYER;
    const sites=owned(s,id).filter(w=>w.buildings.includes('beacon'));
    const projection=ours ? forecast(s) : null;
    if (!f.alignment && sites.length<3 && !projection?.aligning) continue;
    const pact=ours ? null : relation(s,PLAYER,id);
    const progress=f.alignment, turns=Math.max(0,TIDE_TURNS-progress);
    const count=sites.length, ready=ours ? !!projection.payment : count>=3;
    const missing=Math.max(0,3-(projection?.nextBeacons ?? count));
    const captures=Math.max(0,count-2);
    const shortfall=ours && projection.aligning ? Math.max(0,25-f.credits-projection.credits) : 0;
    active.push({id,ours,sites,count,progress,turns,ready,missing,captures,shortfall,projection,pact});
  }
  // First rank viable races, then progress, then redundancy. Stable
  // ordering keeps tied networks in the same place after every command.
  return active.sort((a,b)=>Number(b.ready)-Number(a.ready) || b.progress-a.progress || b.count-a.count || a.id-b.id);
}
export function priorityNetwork(s) {
  const list=networks(s);
  return list.find(a=>!a.ours && a.ready && a.progress)
    || list.find(a=>a.ours)
    || list.find(a=>!a.ours && a.ready);
}
export const captureGoal=count=>'Take '+count+(count===1?' beacon':' beacons')+' to disrupt';
