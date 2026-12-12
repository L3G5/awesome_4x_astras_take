import { TYPES } from '../../work/helm/helm.js';
import { CATALOG, TECH, SHIPS, FACTIONS, TIDE_TURNS, FINAL_TURN } from './catalog.js';
import { POP_LIMIT, reassign } from './workforce.js';
import { service } from './voyages.js';
import { captureGoal } from './networks.js';
import { tideOpen } from './atlas.js';
import { owned, navy, relation, log, gainXP, stats, output, slots, unpaidCrew, launch, makeShip, repairAmount, maxMoves, maxOrders, chart } from './state.js';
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

function finishBuilding(s,w) {
  const { key,replace } = w.project;
  const id = w.owner;
  if (SHIPS[key]) {
    launch(s,id,w.id,makeShip(s,key));
  } else {
    if (replace && w.buildings.length >= slots(s,w)) w.buildings = w.buildings.filter(k=>k !== replace);
    w.buildings.push(key);
  }
  if (!id) {
    log(s,`${w.name} completed ${CATALOG[key].name}.`,'build',w.id);
    if (key === 'beacon') gainXP(s,2,`Lit a beacon on ${w.name}`,w.id);
  }
  if (key === 'beacon') {
    for (const f of s.factions) chart(s,w.id,f.id);
    if (id) log(s,`${FACTIONS[id].short} lit a beacon on ${w.name}. Its position is public.`,'warning',w.id);
  }
  w.project = null;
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
        log(s,`Research complete · ${tech.name}. Choose the next project.`,'research');
      }
    }
    for (const w of owned(s,id)) {
      const y = output(s,w);
      if (w.pop < POP_LIMIT) {
        w.growth += y.growth;
        if (w.growth >= 100) {
          w.growth-=100;w.pop++;
          if(!id && (w.pop===6 || w.staff?.focus==='manual')) {
            const arrival=w.staff?.focus==='manual'?' A clerk joined the workforce.':'';
            const slot=w.pop===6?' A building slot opened.':'';
            log(s,w.name+' grew to '+w.pop+'.'+arrival+slot,'colony',w.id);
          }
        }
      }
      if (w.project) {
        w.project.remaining -= y.work;
        if (w.project.remaining <= 0) finishBuilding(s,w);
      }
      reassign(w);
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
    f.orders = maxOrders(s,f.id);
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
