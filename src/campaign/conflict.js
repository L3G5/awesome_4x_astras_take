import { TYPES, createBattleSync } from '../../work/helm/helm.js';
import { DESIGNS, hasMinister } from './council.js';
import { service } from './voyages.js';
import { recordBattle, tapeOf } from '../battle/recording.js';
import { setupBattle } from '../battle/scenarios.js';
import { FACTIONS, PLAYER, WARDENS } from './catalog.js';
import { hash, path, pathsFrom, foldPrice } from './atlas.js';
import { at, fleetOf, garrison, owned, hostile, relation, known, has, isLeader, perk, stars, makeFleet, log, gainXP, survey, chart, contact } from './state.js';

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

// Only an attacking admiral can request a simultaneous jump. A scout or ark
// can join an invasion led by a warship but cannot initiate it on its own.
export function supportOptions(s) {
  const p=s.pending, f=s.factions[PLAYER];
  if(!p?.manual || p.attacker!==PLAYER || p.support || s.acting!==PLAYER ||
    s.phase!=='player' || s.victory || s.report || p.attack.length!==1) return null;
  const fee=foldPrice(s,p.from,p.world,PLAYER);
  const teams=at(s,p.from).filter(t=>t.owner===PLAYER && t.moves>0);
  const capacity=Math.min(teams.length,f.orders,fee?Math.floor(f.credits/fee):Infinity);
  return teams.length && Number.isFinite(fee)?{teams,capacity,fee}:null;
}

// Revalidate the entire selection before spending a single order. The same
// command runs on a disposable copy for the preview and once on deployment.
export function sendSupport(s,ids) {
  const pool=supportOptions(s);
  if(!pool || !Array.isArray(ids) || !ids.length || ids.length>pool.capacity ||
    new Set(ids).size!==ids.length || !ids.every(id=>pool.teams.some(team=>team.id===id))) return false;
  const p=s.pending,f=s.factions[PLAYER],teams=pool.teams.filter(t=>ids.includes(t.id));
  f.orders-=teams.length;f.credits-=pool.fee*teams.length;
  p.support=teams.map(t=>t.id);
  for(const team of teams) {
    team.moves--;team.at=p.world;team.destination=null;delete team.recent;
    p.attack.push(team.id);
  }
  log(s,teams.map(t=>t.name).join(', ')+' joined '+fleetOf(s,p.lead).name+' at '+s.worlds[p.world].name+'.','fleet',p.world);
  return true;
}

export function canWithdraw(s) {
  const p=s.pending;
  return p?.attacker===PLAYER && p.from!==p.world && p.attack.length===1+(p.support?.length||0) &&
    refuge(s,PLAYER,p.from)===p.from;
}

export function withdraw(s) {
  if(!canWithdraw(s)) return false;
  const p=s.pending, teams=p.attack.map(id=>fleetOf(s,id));
  for(const team of teams) {
    team.at=p.from;team.destination=null;delete team.recent;
  }
  log(s,teams.map(t=>t.name).join(', ')+' withdrew from '+s.worlds[p.world].name+'.','battle',p.world);
  s.pending=null;return true;
}

export function vessel(s,owner,ship,fleet = null,squad = 0) {
  const type = ship.type, base = TYPES[type], rank = stars(ship);
  const design=DESIGNS[ship.design??'standard'];
  const light=has(s,owner,'wings') && (type==='scout' || type==='frigate');
  const heavy=has(s,owner,'citadels') && (type==='carrier' || type==='cruiser');
  const armor = 1 + Number(isLeader(s,owner,0))*.15 + Number(has(s,owner,'shield'))*.2;
  const engines = 1 + Number(isLeader(s,owner,2) && type === 'scout')*.2 + Number(perk(s,owner,'pilot'))*.15+(light ? .15 : 0);
  const damage = 1 + Number(owner === 2)*.08 + Number(has(s,owner,'lances'))*.2 + rank*.06+(light ? .25 : heavy ? .15 : 0);
  const bonus = (ship.post==='keeper'?45:ship.post==='echo'?25:0)+(heavy?55:0)
    +(perk(s,owner,'resolute')?35:0)+(rank && hasMinister(s.factions[owner],'commodore')?25:0);
  return {
    post:ship.post,owner,type,uid:ship.uid,name:ship.name,fleet,hp:ship.hp,rank,squad,
    fleetName:fleet==null?'Local guard':fleetOf(s,fleet)?.name,
    maxShield:Math.round(base.maxShield*armor*design.shield)+bonus,speed:base.speed*engines*design.speed*(ship.post==='echo'?1.3:1),damage:base.damage*damage*design.damage,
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
      p.invasion && reverse && p.defender !== PLAYER ? 'Defend the ' + FACTIONS[p.defender].short + ' colony. You command the joint defense.' :
      p.invasion ? (reverse ? 'Hold orbit to keep your colony.' : 'Win control of the orbit to capture this colony.') :
      'The losing fleet falls back. Surviving ships carry their damage home.' });
}

export function refuge(s,owner,from) {
  const p = s.pending;
  if (owner === WARDENS) return null;
  const canLand = host=>host === -1 || host === owner || relation(s,owner,host)?.status === 'trade';
  const safe = id=>id !== p.world && canLand(s.worlds[id].owner) && !at(s,id).some(f=>hostile(s,owner,f.owner));
  if (from !== undefined && safe(from)) return from;
  const closest = owned(s,owner).filter(w=>safe(w.id))
    .sort((a,b)=>path(s,p.world,a.id,owner).length - path(s,p.world,b.id,owner).length)[0];
  return closest?.id ?? pathsFrom(s,p.world).find(safe) ?? null;
}

// A change of flag can end a visitor's right of passage. Recall only
// peaceful bystanders. No navy loses ships for a change it did not make.
function recallVisitors(s,w) {
  for (const team of at(s,w.id)) {
    if (relation(s,team.owner,w.owner)?.status !== 'peace') continue;
    const dest = refuge(s,team.owner);
    if (dest === null) continue;
    team.at = dest;
    team.destination = null;
    delete team.recent;
    team.moves = 0;
    if (team.owner === PLAYER) log(s,team.name+' recalled to '+s.worlds[dest].name+' after a border change.','diplomacy',dest);
  }
}

export function autoConflict(s) {
  const config = encounter(s);
  const sim = s.pending.manual ? recordBattle(config) : createBattleSync(config);
  sim.resolve();
  return settleConflict(s,config,sim,true);
}

// The defenders' temporary guards identify the former owner even in old reports.
export function captureText(result) {
  if (!result.captured) return '';
  if (result.winner === 0) return 'Colony captured';
  const owner = result.ships.find(u=>u.fleet === null)?.owner;
  return owner ? FACTIONS[owner].short + ' lost the colony' : 'Colony lost';
}

// Older saves may lack recordings. Guard those without changing the outcome
// format or treating a replay of delegated orders as a new manual battle.
export function commandLabel(result) {
  if(result.unattended) return 'Delegated in Settings';
  if(result.delegated) return 'Delegated';
  const inputs=result.replay?.inputs;
  if(Array.isArray(inputs)) {
    if(!inputs.length) return 'Captains on Auto';
    if(inputs.some(i=>i?.command==='delegate')) return 'Shared command';
  }
  return 'Manual';
}
export function describeBattle(config,simulation) {
  const ships = simulation.ships.map(unit=>({
    uid:unit.uid, fleet:unit.fleet, ...(unit.fleetName?{fleetName:unit.fleetName}:{}), name:unit.name, type:unit.type, side:unit.side,...(unit.post?{post:unit.post}:{}),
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
  // A draw leaves the defender in place. Only a blue win earns campaign XP.
  const ourVictory = p.manual && result.winner === 0;
  const outcome = { ...result, world:w.id, turn:s.turn, ourVictory, delegated,defense:config.attackSide===1,falls:[],prize:null, captured:false };
  const fallback = new Map();
  for (const id of [...p.attack,...p.defend]) {
    const f = fleetOf(s,id);
    fallback.set(id,refuge(s,f.owner,id===p.lead || p.support?.includes(id)?p.from:undefined));
  }
  for (const id of [...p.attack,...p.defend]) {
    const f = fleetOf(s,id), lost = p.attack.includes(id) !== attackWins;
    const away = [], stay = [];
    for (const ship of f.ships) {
      const end = result.ships.find(r=>r.uid === ship.uid);
      if (!end.hp) {
        if(ship.post) service(s,'lost',w.id);
        continue;
      }
      const grade=stars(ship);
      ship.hp = end.hp;
      ship.kills += end.kills;
      if (!end.escaped && end.damage > 0) ship.veterancy += 1;
      if (lost || end.escaped) {
        if (fallback.get(id) !== null) away.push(ship);
        else { end.hp = 0; end.stranded = true; }
      } else stay.push(ship);
      if(ship.post) {
        if(end.stranded) service(s,'stranded',w.id);
        else if(stars(ship)>grade) service(s,grade?'elite':'veteran',w.id);
      }
    }
    f.destination = null;
    delete f.recent;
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
    delete w.staff;
    outcome.captured = true;
    if(w.post && (winner===PLAYER || before===PLAYER)) service(s,winner===PLAYER?'liberated':'occupied',w.id);
    recallVisitors(s,w);
    for (const other of s.factions) if (known(s,w.id,other.id)) contact(s,winner,other.id);
    survey(s,w.id,winner);
    if (p.manual || known(s,w.id)) log(s,`${FACTIONS[winner].short} took ${w.name} from ${FACTIONS[before].short}.`,'battle',w.id);
  }
  if (result.winner === -1 && w.vault && p.defender === WARDENS && !at(s,w.id).some(f=>f.owner === WARDENS)) {
    w.vault = false;
    if (p.manual || known(s,w.id)) log(s,'The gate cache at '+w.name+' was lost with the Warden watch.','battle',w.id);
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
    const n = result.ships.filter(u=>u.owner === PLAYER && !u.hp && u.fleet).length;
    log(s,`${result.winner === -1 ? 'Draw' : ourVictory ? 'Victory' : 'Defeat'} at ${w.name}. ${n} ${n === 1 ? 'ship' : 'ships'} lost.`,'battle',w.id);
    s.report = outcome;
    s.battles.unshift(outcome);
    s.battles.length = Math.min(s.battles.length,12);
  }
  s.pending = null;
  return outcome;
}
