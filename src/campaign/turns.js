import { TYPES } from '../../work/helm/helm.js';
import { CATALOG, TECH, SHIPS, FACTIONS, TIDE_TURNS, FINAL_TURN } from './catalog.js';
import { DESIGNS } from './council.js';
import { produce, nextSlot } from './production.js';
import { service } from './voyages.js';
import { captureGoal } from './networks.js';
import { tideOpen } from './atlas.js';
import { owned, navy, perk, relation, log, gainXP, stats, output, unpaidCrew, launch, makeShip, repairAmount, maxMoves, maxOrders, researchOptions, chart } from './state.js';
import { nextOrder } from './rivals.js';
import { perform } from './actions.js';

export function standings(s) {
  return s.factions.map(f=>({ id:f.id, ...stats(s,f.id), eliminated:f.eliminated,alignment:f.alignment }))
    .sort((a,b)=>Number(a.eliminated)-Number(b.eliminated) || b.score-a.score || b.capitals-a.capitals || a.id-b.id);
}
export const qualifies = r=>!r.eliminated && (r.capitals>=3 || r.alignment>=TIDE_TURNS && r.beacons>=3);
export function victoryCheck(s,end = false) {
  if (s.pending || s.victory) return;
  for (const f of s.factions) {
    if (f.eliminated) continue;
    if (!owned(s,f.id).length && !navy(s,f.id).some(t=>t.ships.some(u=>u.type === 'colony'))) {
      f.eliminated = true;
      if (!f.id) for (const team of navy(s)) if (team.ships.some(u=>u.post)) service(s,'disbanded',team.at);
      s.fleets = s.fleets.filter(t=>t.owner !== f.id);
      if (!f.id || relation(s,0,f.id).met) log(s,FACTIONS[f.id].name+' has fallen.','battle');
    }
  }
  const ranking = standings(s), live = ranking.filter(f=>!f.eliminated);
  const win = live.find(qualifies);
  let reason = '';
  if (win) reason = win.capitals >= 3 ? 'Dominion' : 'Alignment';
  else if (!live.length) reason = 'Stalemate';
  else if (s.factions[0].eliminated) reason = 'Concord defeated';
  else if (live.length === 1) reason = 'Last empire';
  else if (end && s.turn >= FINAL_TURN) reason = 'Legacy';
  if (!reason) return;
  const winner = win?.id ?? live[0]?.id ?? -1;
  s.victory = { reason, winner, turn:s.turn };
  s.phase = 'over'; s.acting = 0;
  log(s,winner === -1 ? 'The last light has gone out.' : `${FACTIONS[winner].name} prevails by ${reason}.`, 'victory');
}

function finishBuilding(s,w,{key,replace,design}) {
  const id = w.owner;
  const ship=SHIPS[key] && makeShip(s,key);
  if(ship && design) ship.design=design;
  if(ship && perk(s,id,'veterans')) ship.veterancy=2;
  const team=ship && launch(s,id,w.id,ship);
  if (!id) {
    const line=ship ? w.name+' launched the '+(design?DESIGNS[design].name+' ':'')+SHIPS[key].name.toLowerCase()+' '+ship.name+
      (team.ships.length>1?' into '+team.name: ' as an independent fleet')+'.' :
      w.name+' completed '+CATALOG[key].name+'.'+(replace?
        (w.buildings.includes(replace)?' A new slot kept ':' Replaced ')+CATALOG[replace].name+'.':'');
    const entry=log(s,line,'build',w.id);
    entry.project=key;
    if(ship) entry.ship=ship.uid;
    if (key === 'beacon') gainXP(s,2,`Lit a beacon on ${w.name}`,w.id);
  }
  if (key === 'beacon') {
    for (const f of s.factions) chart(s,w.id,f.id);
    if (id) log(s,`${FACTIONS[id].short} lit a beacon on ${w.name}. Its position is public.`,'warning',w.id);
  }
}

function economy(s) {
  for (const f of s.factions.filter(f=>!f.eliminated)) {
    const id = f.id, income = stats(s,id);
    f.ore += income.ore;
    f.science += income.science;
    f.credits += income.credits;
    if (f.credits < 0) {
      const crew=unpaidCrew(s,id);
      if (crew) {
        const {team,ship}=crew;
        if(ship.post) service(s,'retired',team.at);
        team.ships = team.ships.filter(u=>u !== ship);
        s.fleets = s.fleets.filter(t=>t.ships.length);
        if (!id) log(s,`Unpaid crew. ${ship.name} left the fleet. Build an Exchange or establish trade.`,'warning',team.at);
      }
      f.credits = 0;
    }
    const tech = TECH[f.research];
    if (tech && f.science >= tech.cost) {
      f.science -= tech.cost; f.tech.push(f.research); f.research = null;
      if (!id) {
        gainXP(s,1,`Discovered ${tech.name}`);
        log(s,`Research complete · ${tech.name}. ${researchOptions(s).some(t=>t.available)?'Choose the next project.':'All research complete.'}`,'research');
      }
    }
    for (const w of owned(s,id)) {
      const manual=w.staff?.focus==='manual', threshold=nextSlot(w),before=w.pop;
      const {grew,completed}=produce(w,f.tech,output(s,w));
      const opened=w.pop>=threshold;
      if(!id && grew && (opened || manual)) {
        const arrival=manual?' New workers joined as clerks.':'';
        if(opened) gainXP(s,1,w.name+' reached '+threshold+' workers',w.id);
        log(s,w.name+' grew from '+before+' to '+w.pop+'.'+arrival+(opened?' A building slot opened.':''),'colony',w.id);
      }
      if(completed) finishBuilding(s,w,completed);
    }
  }
  for (const team of s.fleets) {
    if (!s.factions[team.owner]) continue;
    const id = team.owner, world = s.worlds[team.at];
    team.moves = maxMoves(s,id,team.ships);
    delete team.recent;
    const repair = repairAmount(s,id,world,team);
    for (const u of team.ships) u.hp = Math.min(TYPES[u.type].maxHp,u.hp+repair);
  }
  for (const r of Object.values(s.relations)) if (r.met && r.status !== 'war') r.trust = Math.min(100,r.trust+(r.status === 'trade' ? 3 : 1));
  for (const f of s.factions.filter(f=>!f.eliminated)) {
    f.issued = f.orders = maxOrders(s,f.id);
    const beacons = owned(s,f.id).filter(w=>w.buildings.includes('beacon'));
    if (f.tech.includes('beacon') && beacons.length >= 3 && f.credits >= 25) {
      f.credits -= 25;
      f.alignment++;
      if (f.alignment === 1 || f.alignment === TIDE_TURNS-1) {
        log(s,`${FACTIONS[f.id].short} aligning · ${f.alignment}/${TIDE_TURNS} turns. ${f.id ? captureGoal(beacons.length-2)+'.' : 'Protect three beacons.'}`,'warning',beacons[0].id);
      }
    } else if (f.alignment) {
      f.alignment = Math.max(0,f.alignment-1);
      log(s,`${FACTIONS[f.id].short} alignment receded to ${f.alignment}/${TIDE_TURNS}.`,'warning');
    }
  }
}

export function advanceRivals(s) {
  if (s.phase !== 'rivals' || s.victory || s.pending || s.report) return;
  victoryCheck(s);
  while (s.acting >= 1 && s.acting < 4 && !s.victory) {
    const f = s.factions[s.acting];
    if (!f.eliminated) {
      // All paid orders decrement the acting faction's pool. Free orders
      // consume a discovery or assign one technology. Keep a hard safety cap.
      for (let i=0; i<48; i++) {
        const action = nextOrder(s,s.acting);
        if (!action) break;
        const result = perform(s,action,s.acting);
        if (!result.ok) throw new Error('Rival proposed an illegal order. '+result.message);
        if (s.pending) return;
        if (result.fight) victoryCheck(s);
        if (f.eliminated || s.victory) break;
      }
    }
    if (s.victory) return;
    s.acting++;
  }
  if (s.victory) return;
  s.acting = 0;
  if (s.turn < FINAL_TURN) s.turn++;
  else { victoryCheck(s,true); return; }
  s.phase = 'player';
  economy(s);
  if (tideOpen(s) && (s.turn-1)%6 === 4) log(s,'The tide is high. Jump directly between any two charted gates for two turns.','gate');
  victoryCheck(s);
}

export function endTurn(s) {
  if (s.phase !== 'player' || s.pending || s.report || s.victory) return false;
  s.phase = 'rivals';
  s.acting = 1;
  advanceRivals(s);
  return true;
}

export function dismissReport(s) {
  if (!s.report) return;
  s.report = null;
  victoryCheck(s);
  if (s.phase === 'rivals') advanceRivals(s);
}
