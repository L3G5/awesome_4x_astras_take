import { TYPES } from '../../work/helm/helm.js';
import { FACTIONS, DISCOVERIES, CHARTERS, CATALOG, PLAYER, FLEET_CAP, NAVY_CAP } from './catalog.js';
import { DESIGNS, MINISTERS, POLICIES, HIRE_COST, TERM, councilReason } from './council.js';
import { validStaff, reassign } from './workforce.js';
import { passage } from './passage.js';
import { pathsFrom } from './atlas.js';
import { promise, appoint } from './voyages.js';
import { startConflict } from './conflict.js';
import { sensor, dangerous, owned, at, navy, fleetOf, launch, isLeader, availableRank, perk, survey, chart, gainXP, log, contact, relation, known, maxMoves, makeFleet, makeShip, capacityUsed, blueprint, landingFee, settleReason, flight, researchOptions, stats } from './state.js';

const success = (message,extra = {}) => ({ ok:true, message,...extra });
const fail = message => ({ ok:false,message });
const clean = input => typeof input === 'string' ? input.trim().replace(/[\u0000-\u001f\u007f]/g,'').slice(0,24) : '';
export function tradeReason(s,id,other,option) {
  if (id === other || !s.factions[other] || s.factions[other].eliminated) return 'Unavailable';
  const r = relation(s,id,other), f = s.factions[id];
  if (!r.met) return 'No contact';
  if (!f.orders) return 'No orders left';
  switch (option) {
    case 'aid':
      if (r.status === 'war') return 'At war';
      if (s.turn < r.gift) return 'Send aid again on turn ' + r.gift;
      return f.credits < 25 ? 'Requires 25 credits' : '';
    case 'trade':
      if (r.status !== 'peace') return 'Requires peace';
      if (s.turn < r.tradeAfter) return 'New pact available on turn ' + r.tradeAfter;
      if (r.trust < 15) return 'Requires 15 trust';
      return f.credits < 15 ? 'Requires 15 credits' : '';
    case 'endTrade':
      return r.status !== 'trade' ? 'No trade pact' : '';
    case 'war':
      if (r.status === 'war') return 'Already at war';
      if (r.status === 'trade') return 'End trade first';
      return s.turn < r.truce ? 'Truce until turn ' + r.truce : '';
    case 'peace':
      if (r.status !== 'war') return 'Already at peace';
      if (s.turn < r.since + 3) return 'Negotiations open on turn ' + (r.since+3);
      if (f.credits < 40 && stats(s,id).military < stats(s,other).military) return 'Requires 40 credits';
      return '';
    default:return 'Unknown proposal';
  }
}

// Expiring passage must never strand two powers on one colony at war.
function depart(s,id,other,shared = false) {
  for (const fleet of navy(s,id)) {
    const w = s.worlds[fleet.at];
    if (w.owner !== other && !(shared && w.owner !== id && at(s,w.id).some(f=>f.owner === other))) continue;
    const home = owned(s,id).sort((a,b)=>Math.hypot(a.x-w.x,a.y-w.y) - Math.hypot(b.x-w.x,b.y-w.y))[0];
    const safe = pathsFrom(s,w.id).find(to=>s.worlds[to].owner === -1 && !at(s,to).some(f=>f.owner !== id));
    if (home || safe !== undefined) {
      fleet.at = home?.id ?? safe;
      fleet.moves = 0;
      fleet.destination = null;
      delete fleet.recent;
      survey(s,fleet.at,id);
      if (!id) log(s,`${fleet.name} recalled to ${s.worlds[fleet.at].name} after a border change.`,'diplomacy',fleet.at);
    }
  }
}

function diplomacy(s,id,other,option) {
  const reason = tradeReason(s,id,other,option);
  if (reason) return fail(reason);
  const r = relation(s,id,other), f = s.factions[id], partner = s.factions[other];
  f.orders--;
  let msg;
  const pair = `${FACTIONS[id].short} and ${FACTIONS[other].short}`;
  switch (option) {
    case 'aid':
      f.credits -= 25; partner.credits += 25; r.gift = s.turn+2;
      r.trust = Math.min(100,r.trust+25);
      msg = `${FACTIONS[id].short} sent 25 credits to ${FACTIONS[other].short}. Trust is now ${r.trust}.`;
      break;
    case 'trade':
      f.credits -= 15; r.status = 'trade'; r.since = s.turn;
      if (!id || !other) gainXP(s,1,`Signed a pact with ${FACTIONS[id || other].short}`);
      msg = pair + ' opened trade and mutual passage.';
      break;
    case 'endTrade':
      r.tradeAfter = s.turn + 3;
      r.status = 'peace'; r.since = s.turn; r.truce = Math.max(r.truce,s.turn + 1); r.trust = Math.max(-100,r.trust-20);
      depart(s,id,other); depart(s,other,id);
      msg = pair + ' ended their trade pact. Truce until turn ' + r.truce + '.';
      break;
    case 'war':
      depart(s,id,other,true);
      depart(s,other,id,true);
      r.status = 'war'; r.since = s.turn; r.trust = -50;
      msg = `${FACTIONS[id].short} declared war on ${FACTIONS[other].short}.`;
      break;
    case 'peace': {
      const cost = stats(s,id).military < stats(s,other).military ? 40 : 0;
      f.credits -= cost; partner.credits += cost;
      r.status = 'peace'; r.truce = s.turn+6; r.since = s.turn; r.trust = 0;
      msg = pair + ' agreed to peace and six turns of protected borders.';
      break;
    }
  }
  if (id && !other && (option === 'war' || option === 'endTrade') &&
      partner.alignment && stats(s,other).beacons >= 3) msg += ' ' + FACTIONS[id].short + ' contests your alignment.';
  if (!id || !other || (relation(s,0,id)?.met && relation(s,0,other)?.met)) log(s,msg,'diplomacy');
  return success(msg);
}

export function discoveryReason(s,w,choice,id = 0) {
  const f = s.factions[id], event = DISCOVERIES[w?.event], effect = event?.choices[choice]?.[2];
  if (!effect || !at(s,w.id).some(f=>f.owner === id) || (w.owner !== -1 && w.owner !== id)) return 'Requires a fleet at the signal';
  if (effect.ship && capacityUsed(s,id) >= NAVY_CAP) return 'Navy at capacity';
  if (effect.people && !owned(s,id).length) return 'Requires a settlement';
  if (effect.trust && !s.factions.some(o=>o.id !== id && !o.eliminated && relation(s,id,o.id).met)) return 'Requires first contact';
  if (f.credits + (effect.credits || 0) < 0 || f.ore + (effect.ore || 0) < 0) return 'Insufficient supplies';
  return '';
}

function discovery(s,w,choice,id) {
  const reason = discoveryReason(s,w,choice,id);
  if (reason) return fail(reason);
  const f = s.factions[id], event = DISCOVERIES[w.event], [label,,effect] = event.choices[choice];
  for (const key of ['credits','ore','science']) f[key] += effect[key] || 0;
  let arrival='', newCrew=null;
  if (effect.ship) {
    const ship = makeShip(s,effect.ship);
    if (effect.veteran) ship.veterancy = 2;
    const team=launch(s,id,w.id,ship);
    arrival=ship.name+(team.ships.length>1?' joined '+team.name+'.':' formed a new fleet.');
    newCrew=ship.uid;
  }
  if (effect.people) {
    const home=owned(s,id).sort((a,b)=>b.pop-a.pop)[0];
    home.pop+=effect.people;reassign(home);
  }
  if (effect.chart) for (const n of pathsFrom(s,w.id)) for (const to of pathsFrom(s,n)) chart(s,to,id);
  if (effect.works) w.works += effect.works;
  if (effect.insight) w.insight += effect.insight;
  if (effect.trust) for (const other of s.factions) {
    const r = relation(s,id,other.id);
    if (id !== other.id && r.met) r.trust = Math.min(100,r.trust+effect.trust);
  }
  if (effect.gate) {
    w.personalGate = id;
    for (const gate of s.worlds.filter(g=>g.gate)) chart(s,gate.id,id);
  }
  w.heritage = { key:w.event,choice,id };
  w.event = null;
  if (id === PLAYER) {
    gainXP(s,2,`${event.name} · ${label}`,w.id);
    const entry=log(s,`${w.name} · ${event.name} · ${label}`+(arrival?'. '+arrival:''),'event',w.id);
    if(newCrew) entry.ship=newCrew;
  }
  return success(label+'. '+(arrival||'Signal resolved.'));
}

export function perform(s,action,id = 0) {
  if (s.pending || s.report || s.victory || s.acting !== id || s.factions[id]?.eliminated) return fail('Finish the current phase first.');
  const c = s.factions[id], w = s.worlds[action.world], fleet = fleetOf(s,action.fleet);
  if (action.fleet !== undefined && fleet?.owner !== id) return fail('Choose one of your fleets');
  switch (action.type) {
    case 'jobs': {
      if (w?.owner!==id || !validStaff(w,action.plan)) return fail('Check the available jobs and workers.');
      if(action.plan.focus==='balanced') delete w.staff;
      else w.staff=structuredClone(action.plan);
      return success(w.name+' · Jobs updated.');
    }
    case 'passage': return id===PLAYER ? passage(s,action.from,action.to) : fail('Unavailable');
    case 'promise': return id===PLAYER ? promise(s,action.choice) : fail('Admiral unavailable');
    case 'appoint': return id===PLAYER ? appoint(s,action.target) : fail('Admiral unavailable');
    case 'policy':
    case 'hire': {
      if(id!==PLAYER || typeof action.key!=='string') return fail('Unavailable');
      const reason=councilReason(s,action.type,action.key);
      if(reason) return fail(reason);
      let message;
      if(action.type==='policy') {
        c.policy=action.key;
        c.reformTurn=s.turn+TERM;
        message=POLICIES[c.policy].name+' adopted. The council meets again on turn '+c.reformTurn+'.';
      } else {
        (c.ministers??=[]).push(action.key);
        c.credits-=HIRE_COST;
        message=MINISTERS[action.key].name+' joined the council.';
      }
      log(s,message,'rank');
      return success(message);
    }
    case 'research': {
      const tech = researchOptions(s,id).find(t=>t.key === action.key);
      if (!tech?.available || tech.active) return fail('This research is unavailable');
      c.research = action.key;
      return success('Researching ' + tech.name);
    }
    case 'rank': {
      const rank = id === PLAYER && availableRank(s);
      const skill = rank && rank.choices.find(option=>option.id === action.key);
      if (!skill) return fail('Promotion unavailable');
      s.admiral.perks.push(skill.id);
      log(s,`Gained ${skill.name}. ${skill.description}`,'rank');
      return success('Learned ' + skill.name);
    }
    case 'rename': {
      const name = clean(action.name), target = action.uid ? fleet?.ships.find(u=>u.uid === action.uid) : fleet;
      if (!name || !target) return fail('Choose a name first');
      target.name = name;
      if (target.post && s.admiral.voyage?.target===target.uid) s.admiral.voyage.name=name;
      return success('Renamed to ' + name);
    }
    case 'cancelRoute':
      if (!fleet?.destination && fleet?.destination !== 0) return fail('No route planned');
      fleet.destination = null;
      delete fleet.recent;
      return success('Course cleared');
    case 'diplomacy': return diplomacy(s,id,action.other,action.option);
    case 'discover': return discovery(s,w,action.choice,id);
    case 'build': {
      if (!w || !Object.hasOwn(CATALOG,action.key)) return fail('Choose a project');
      const plan = blueprint(s,w,action.key,id,action.replace);
      if (plan.reason) return fail(plan.reason);
      const design=action.design??'standard';
      if(typeof design!=='string' || !Object.hasOwn(DESIGNS,design) ||
        (design!=='standard' && (!plan.ship || !c.tech.includes('modular')))) return fail('Design unavailable');
      c.orders--; c.credits -= plan.credits; c.ore -= plan.ore;
      w.project = { key:plan.key,remaining:plan.work,credits:plan.credits,ore:plan.ore,replace:action.replace || null };
      if(design!=='standard') w.project.design=design;
      return success(`${w.name} started ${plan.name}.`);
    }
    case 'cancelBuild': {
      if (w?.owner !== id || !w.project) return fail('No project here');
      c.credits += Math.floor(w.project.credits*.8); c.ore += Math.floor(w.project.ore*.8);
      w.project = null;
      return success('Project canceled. Recovered 80% of its cost.');
    }
  }
  if (c.orders < 1) return fail('No orders left this turn');
  if (!fleet) return fail('Choose a fleet first');
  const location = s.worlds[fleet.at];
  switch (action.type) {
    case 'jump': {
      const preview = flight(s,fleet,action.world);
      if (preview.reason) return fail(preview.reason);
      const { next,cost } = preview;
      if(next===action.world) delete fleet.recent;
      else {
        // Record only contacts already visible to the acting empire. Do this
        // before moving, while the old sensor coverage still exists.
        const prior=fleet.destination===action.world && fleet.recent?.turn===s.turn ? fleet.recent.avoid : [];
        const avoid=c.known.filter(n=>sensor(s,n,id) ? dangerous(s,id,s.worlds[n]) : prior.includes(n));
        if(avoid.length) fleet.recent={turn:s.turn,avoid};
        else delete fleet.recent;
      }
      c.orders--; fleet.moves--; c.credits -= cost;
      fleet.at = next; fleet.destination = action.world === next ? null : action.world;
      survey(s,next,id);
      for (const other of at(s,next)) contact(s,id,other.owner);
      const fight = startConflict(s,fleet,location.id);
      return success(`${fleet.name} reached ${s.worlds[next].name}.`,{ fight, next });
    }
    case 'settle': {
      const ark = fleet.ships.find(ship=>ship.type === 'colony');
      if (!ark || !Object.hasOwn(CHARTERS,action.charter)) return fail('Choose an ark and charter');
      const reason = settleReason(s,location,id);
      if (reason) return fail(reason);
      c.orders--; c.credits -= landingFee(s,id);
      fleet.ships = fleet.ships.filter(ship=>ship !== ark);
      if (!fleet.ships.length) s.fleets = s.fleets.filter(f=>f !== fleet);
      else fleet.moves = Math.min(fleet.moves,maxMoves(s,id,fleet.ships));
      location.owner = id; location.pop = (isLeader(s,id,1) ? 3 : 2)+(perk(s,id,'pioneers')?2:0); location.charter = action.charter;
      for (const other of s.factions) if (known(s,location.id,other.id)) contact(s,id,other.id);
      if (!id) {
        gainXP(s,2,`Founded ${location.name}`,location.id);
        log(s,`Founded ${location.name} under a ${CHARTERS[action.charter].name} charter.`,'colony',location.id);
      }
      return success(`${location.name} joined ${FACTIONS[id].name}.`);
    }
    case 'detach': {
      const group = fleet.ships.filter(u=>action.uids?.includes(u.uid));
      if (!group.length || group.length >= fleet.ships.length) return fail('Leave at least one ship in each fleet');
      fleet.ships = fleet.ships.filter(u=>!group.includes(u));
      const detached = makeFleet(s,id,fleet.at,group,group[0].name,Math.min(fleet.moves,maxMoves(s,id,group)));
      fleet.moves = Math.min(fleet.moves,maxMoves(s,id,fleet.ships));
      c.orders--;
      return success('Detached ' + detached.name,{ fleet:detached.id });
    }
    case 'merge': {
      const other = fleetOf(s,action.other);
      if (other?.owner !== id || other === fleet || other.at !== fleet.at) return fail('Bring both fleets to the same system');
      if (other.ships.length + fleet.ships.length > FLEET_CAP) return fail('Limit of 12 ships per fleet');
      fleet.ships.push(...other.ships);
      fleet.moves = Math.min(fleet.moves,other.moves,maxMoves(s,id,fleet.ships));
      s.fleets = s.fleets.filter(f=>f !== other); c.orders--;
      return success(`Combined as ${fleet.name}.`);
    }
    case 'repair': {
      if (location.owner !== id) return fail('Return to a friendly port first');
      if (c.ore < 15) return fail('Requires 15 alloy');
      if (!fleet.ships.some(u=>u.hp < TYPES[u.type].maxHp)) return fail('Already repaired');
      c.ore -= 15; c.orders--;
      for (const u of fleet.ships) u.hp = Math.min(u.hp+70,TYPES[u.type].maxHp);
      return success('Emergency refit completed');
    }
    default: return fail('Unknown order');
  }
}
