import { TYPES, createBattleSync } from '../../work/helm/helm.js';
import { recordBattle, tapeOf } from '../battle/recording.js';
import { setupBattle } from '../battle/scenarios.js';
import { FACTIONS, PLAYER, WARDENS } from './catalog.js';
import { hash, path, pathsFrom } from './atlas.js';
import { at, fleetOf, navy, garrison, owned, hostile, known, has, isLeader, perk, stars, makeFleet, log, gainXP, survey, chart, contact } from './state.js';

// A campaign interrupt contains only stable campaign IDs. The tactical instance
// remains disposable. A save can recreate the same starting board at any time.
export function startConflict(s, fleet, from) {
  const world = s.worlds[fleet.at], attacker = fleet.owner;
  const present = at(s,world.id);
  const foes = present.filter(f=>hostile(s,attacker,f.owner));
  const invasion = hostile(s,attacker,world.owner);
  if (!foes.length && !invasion) return false;
  const attack = present.filter(f=>f.owner === attacker);
  const defender = invasion ? world.owner : foes[0].owner;
  const manual = attacker === PLAYER || defender === PLAYER || foes.some(f=>f.owner === PLAYER);
  const seed = hash(`${s.seed}/${s.turn}/${world.id}/${fleet.id}/${s.serial}`);
  s.pending = {
    world:world.id,attacker,defender,from,invasion,seed,lead:fleet.id,
    attack:attack.map(f=>f.id),defend:foes.map(f=>f.id),manual,
  };
  if (!manual) autoConflict(s);
  return true;
}

export function vessel(s,owner,ship,fleet = null,squad = 0) {
  const type = ship.type, base = TYPES[type], rank = stars(ship);
  const armor = 1 + Number(isLeader(s,owner,0))*.15 + Number(has(s,owner,'shield'))*.2;
  const engines = 1 + Number(isLeader(s,owner,2) && type === 'scout')*.2 + Number(perk(s,owner,'pilot'))*.15;
  const damage = 1 + Number(owner === 2)*.08 + Number(has(s,owner,'lances'))*.2 + rank*.06;
  return {
    owner,type,uid:ship.uid,name:ship.name,fleet,hp:ship.hp,rank,squad,
    maxShield:Math.round(base.maxShield*armor),speed:base.speed*engines,damage:base.damage*damage,
  };
}

export function encounter(s) {
  const p = s.pending;
  if (!p) return null;
  const world = s.worlds[p.world];
  // Administrative fleet splits must never determine attack order.
  const team = group => group.flatMap(id=>{
    const f = fleetOf(s,id);
    return f.ships.map(ship=>vessel(s,f.owner,ship,id));
  }).sort((a,b)=>a.uid-b.uid);
  const attack = team(p.attack), defend = team(p.defend);
  if (p.invasion) garrison(world).forEach((type,i)=>{
    defend.push(vessel(s,world.owner,{ type, uid:-1-i, name:`Guard ${i+1}`,hp:TYPES[type].maxHp,veterancy:0 }));
  });
  // Human ships always approach from the left, including in defense.
  const reverse = p.manual && p.attacker !== PLAYER;
  const blue = reverse ? defend : attack, red = reverse ? attack : defend;
  for (const units of [blue,red]) units.forEach((ship,i)=>{ ship.squad = Math.floor(i / (units.length > 8 ? 4 : 3)); });
  const arena = world.vault ? (world.id === 28 ? 'forks' : 'breach') : p.invasion ? 'haven' : ['shadow','forks','breach'][p.world%3];
  return setupBattle({ name:world.name, arena,blue,red, campaign:true,seed:p.seed,biome:world.type,
    enemy:reverse ? p.attacker : p.defender, attackSide:reverse ? 1 : 0,
    desc: world.vault ? 'Break the Warden watch and recover the gate cache.' :
      p.invasion ? (reverse ? 'Hold orbit to keep your colony.' : 'Win control of the orbit to capture this colony.') :
      'The losing fleet falls back. Surviving ships carry their damage home.' });
}

export function refuge(s,owner,from) {
  const p = s.pending;
  if (owner === WARDENS) return null;
  const safe = id=>id !== p.world && !hostile(s,owner,s.worlds[id].owner) && !at(s,id).some(f=>hostile(s,owner,f.owner));
  if (from !== undefined && safe(from)) return from;
  const closest = owned(s,owner).filter(w=>safe(w.id))
    .sort((a,b)=>path(s,p.world,a.id,owner).length - path(s,p.world,b.id,owner).length)[0];
  return closest?.id ?? pathsFrom(s,p.world).find(safe) ?? null;
}

export function autoConflict(s) {
  const config = encounter(s);
  const sim = s.pending.manual ? recordBattle(config) : createBattleSync(config);
  sim.resolve();
  return settleConflict(s,config,sim,true);
}

export function describeBattle(config,simulation) {
  const ships = simulation.ships.map(unit=>({
    uid:unit.uid, fleet:unit.fleet, name:unit.name, type:unit.type, side:unit.side,
    owner:unit.owner, hp:unit.hp > 0 ? Math.ceil(unit.hp) : 0,
    before:config.ships[unit.id].hp ?? unit.maxHp,maxHp:unit.maxHp,
    escaped:unit.escaped,kills:unit.kills,damage:Math.round(unit.dealt),
  }));
  return { ships, winner:simulation.winner,reason:simulation.reason,replay:tapeOf(simulation),
    score:simulation.score.map(Math.floor),seconds:Math.floor(simulation.time),
    name:config.name,enemy:config.enemy };
}
export function settleConflict(s,config,sim,delegated = false) {
  const p = s.pending;
  if (!p || config.seed !== p.seed || sim.winner === null) throw new Error('This encounter is no longer active.');
  const w = s.worlds[p.world], result = describeBattle(config,sim);
  const attackWins = result.winner === config.attackSide;
  const winner = attackWins ? p.attacker : p.defender;
  const ourVictory = p.manual && (attackWins === (p.attacker === PLAYER));
  const outcome = { ...result, world:w.id, turn:s.turn, ourVictory, delegated,falls:[],prize:null, captured:false };
  const fallback = new Map();
  for (const id of [...p.attack,...p.defend]) {
    const f = fleetOf(s,id);
    fallback.set(id,refuge(s,f.owner,id === p.lead ? p.from : undefined));
  }
  for (const id of [...p.attack,...p.defend]) {
    const f = fleetOf(s,id), lost = p.attack.includes(id) !== attackWins;
    const away = [], stay = [];
    for (const ship of f.ships) {
      const end = result.ships.find(r=>r.uid === ship.uid);
      if (!end.hp) continue;
      ship.hp = end.hp;
      ship.kills += end.kills;
      if (!end.escaped && end.damage > 0) ship.veterancy += 1;
      if (lost || end.escaped) {
        if (fallback.get(id) !== null) away.push(ship);
        else { end.hp = 0; end.stranded = true; }
      } else stay.push(ship);
    }
    f.destination = null;
    f.moves = 0;
    f.ships = stay;
    if (away.length) {
      const dest = fallback.get(id);
      if (stay.length) makeFleet(s,f.owner,dest,away,f.name.slice(0,19)+' · B',0);
      else { f.at = dest; f.ships = away; }
      if (f.owner === PLAYER) outcome.falls.push({ id:dest,count:away.length });
    }
  }
  s.fleets = s.fleets.filter(f=>f.ships.length);
  if (attackWins && p.invasion) {
    const before = w.owner;
    w.owner = winner; w.pop = Math.max(1,w.pop-1); w.project = null;
    outcome.captured = true;
    for (const other of s.factions) if (known(s,w.id,other.id)) contact(s,winner,other.id);
    survey(s,w.id,winner);
    if (p.manual || known(s,w.id)) log(s,`${FACTIONS[winner].short} took ${w.name} from ${FACTIONS[before].short}.`,'battle',w.id);
  }
  if (attackWins && w.vault && p.defender === WARDENS) {
    w.vault = false;
    const f = s.factions[winner];
    const gain = w.id === 28 ? 2 : 1;
    f.credits += 30*gain; f.ore += 35*gain; f.marks += gain;
    outcome.prize = `+${30*gain} credits · +${35*gain} alloy · +${9*gain} legacy`;
    for (const gate of s.worlds.filter(g=>g.gate)) chart(s,gate.id,winner);
  }
  if (p.manual) {
    if (ourVictory) gainXP(s,2,`Won at ${w.name}`,w.id);
    const n = result.ships.filter(u=>!u.side && !u.hp && u.fleet).length;
    log(s,`${ourVictory ? 'Victory' : 'Defeat'} at ${w.name}. ${n} ${n === 1 ? 'ship' : 'ships'} lost.`,'battle',w.id);
    s.report = outcome;
    s.battles.unshift(outcome);
    s.battles.length = Math.min(s.battles.length,12);
  }
  s.pending = null;
  return outcome;
}
