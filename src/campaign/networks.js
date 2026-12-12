import { FINAL_TURN, PLAYER, TIDE_TURNS } from './catalog.js';
import { forecast, owned, relation, known } from './state.js';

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
    const inTime=s.turn+turns<=FINAL_TURN;
    active.push({id,ours,sites,count,progress,turns,inTime,ready,missing,captures,shortfall,projection,pact});
  }
  // First rank viable races, then progress, then redundancy. Stable
  // ordering keeps tied networks in the same place after every command.
  return active.sort((a,b)=>Number(b.ready)-Number(a.ready) || b.progress-a.progress || b.count-a.count || a.id-b.id);
}
// A funding forecast for the Concord is available. Other empires reveal
// only their active sites and progress. A shared finish is conditional.
export function tiedLeaders(active) {
  const ours=active.find(n=>n.ours && n.inTime && n.ready && n.turns>0);
  if(!ours || active.some(n=>n.ready && n.progress>ours.progress)) return [];
  const leaders=active.filter(n=>n.ready && n.progress===ours.progress);
  return leaders.length>1?leaders:[];
}

export function priorityNetwork(s) {
  const list=networks(s).filter(a=>a.inTime);
  const tie=tiedLeaders(list);
  if(tie.length) return {...tie.find(n=>!n.ours),tied:true};
  return list.find(a=>!a.ours && a.ready && a.progress)
    || list.find(a=>a.ours)
    || list.find(a=>!a.ours && a.ready);
}
export const captureGoal=count=>'Take '+count+(count===1?' beacon':' beacons')+' to disrupt';
// Standings disclose totals on first contact. Links to individual capitals
// require a charted system, even when two rivals split all four between them.
export function capitalAlerts(s) {
  return s.factions.flatMap(({id,eliminated})=>{
    if(id===PLAYER || eliminated || !relation(s,PLAYER,id).met) return [];
    const capitals=owned(s,id).filter(w=>w.home>=0);
    if(capitals.length<2) return [];
    return [{id,count:capitals.length,sites:capitals.filter(w=>known(s,w.id))}];
  });
}

// Earliest legal declaration, assuming the player spends the required orders.
// A visible network can still lose funding or be disrupted by a third party.
export function intervention(s,id) {
  if(id<=PLAYER || !s.factions[id] || s.factions[id].eliminated) return null;
  const pact=relation(s,PLAYER,id);
  if(!pact?.met || pact.status==='war') return null;
  const trade=pact.status==='trade', busy=!s.factions[PLAYER].orders;
  const turn=Math.max(s.turn+Number(trade)+Number(busy),pact.truce);
  const count=owned(s,id).filter(w=>w.buildings.includes('beacon')).length;
  const steps=TIDE_TURNS-s.factions[id].alignment;
  const finish=count>=3 ? s.turn+steps-1 : null;
  const late=finish!=null && finish<FINAL_TURN && turn>finish;
  const when=turn===s.turn?'this turn':'on turn '+turn;
  const terms=trade?'End trade '+(busy?'next turn':'now')+' to declare war '+when+'.':'War possible '+when+'.';
  return {trade,turn,finish,late,terms:turn>FINAL_TURN?'The campaign ends before you can declare war.':terms};
}

export function siteAccess(s,w) {
  if(w.home<0 && !w.buildings.includes('beacon')) return null;
  return intervention(s,w.owner);
}
