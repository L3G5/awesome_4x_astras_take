import { SHIPS, WARDENS, FLEET_CAP, TIDE_TURNS } from './catalog.js';
import { hash, pathsFrom } from './atlas.js';
import { at, navy, owned, hostile, relation, surveyed, route, flight, landingFee, settleReason, dangerous, isArmed, power, has, stats, blueprint, researchOptions, garrison, health, output, capacityUsed, sensor } from './state.js';
import { discoveryReason, tradeReason } from './actions.js';

// Each empire has a preferred path, with room to respond to its map.
const plans = [
  ['bios','physics','forge','shield','drive','optics','harmonics','beacon','cruiser','carrier','guilds','network','lances','slip'],
  ['drive','bios','guilds','shield','physics','forge','convoys','dispatch','network','optics','league','harmonics','beacon','cruiser','carrier','lances','slip'],
  ['shield','cruiser','drive','bios','forge','modular','lances','tenders','physics','optics','wings','harmonics','beacon','carrier','guilds','slip','network'],
  ['physics','bios','forge','optics','carrier','harmonics','beacon','shield','resonators','drive','cruiser','citadels','lances','guilds','network','slip'],
];
function study(s,id) {
  const available=researchOptions(s,id).filter(o=>o.available);
  const worlds=owned(s,id);
  const priorities=[];
  if(worlds.length>=4 && !has(s,id,'forge')) priorities.push('forge');
  if(worlds.some(w=>w.type===4) && s.factions[id].tech.length>=4) priorities.push('smelting');
  if(worlds.some(w=>w.pop>=8)) priorities.push('habitat','arcology');
  if(worlds.length>=5) priorities.push('frontier');
  return [...priorities,...plans[id]].find(k=>available.some(o=>o.key===k))??available[0]?.key;
}
const rank = (list,fn) => list.map(item=>[item,fn(item)]).sort((a,b)=>b[1]-a[1])[0]?.[0];
const ownedArk = f=>f.ships.some(ship=>ship.type === 'colony');
const jump = (fleet,world)=>({type:'jump',fleet:fleet.id,world});

// An empire already at war may contest a public beacon race. It has to
// see a viable expedition, account for its treaties and still have time.
function canChallenge(s,id,other,relationToTarget,beacons) {
  if (s.level === 'calm' || relationToTarget.trust >= 60 || beacons < 3 ||
      other.alignment <= s.factions[id].alignment) return false;
  const delay = Math.max(0,relationToTarget.truce-s.turn,Number(relationToTarget.status === 'trade'));
  const turns = TIDE_TURNS - other.alignment - delay;
  if (turns <= 0) return false;
  const jumps = turns * (has(s,id,'drive') ? 2 : 1);
  const sites = owned(s,other.id).filter(w=>w.buildings.includes('beacon'));
  return navy(s,id).some(team=>{
    // A border closure recalls visiting fleets. Do not plan through that territory.
    if (s.worlds[team.at].owner === other.id || !isArmed(team) || power(team) < 21 ||
        team.ships.some(u=>health(u)<.45)) return false;
    return sites.some(w=>{
      const lane = route(s,team,w.id);
      if (!lane?.length || lane.length > jumps || lane.slice(0,-1).some(n=>s.worlds[n].owner === other.id)) return false;
      const guards = garrison(w).reduce((n,type)=>n+SHIPS[type].power,0);
      const ships = sensor(s,w.id,id) ? at(s,w.id).filter(f=>f.owner === other.id).reduce((n,f)=>n+power(f),0) : 0;
      return power(team) >= (guards+ships) * (id === 2 ? .79 : 1.02);
    });
  });
}

function negotiations(s,id,score) {
  const f = s.factions[id];
  const contacts = s.factions.filter(other=>other.id !== id && !other.eliminated && relation(s,id,other.id).met);
  const fighting = contacts.filter(o=>hostile(s,id,o.id));
  for (const other of contacts) {
    const target = other.id, r = relation(s,id,target), status = stats(s,target);
    const threat = status.beacons >= 2 || status.capitals > 1;
    const choose = option=>({type:'diplomacy',other:target,option});
    if (r.status === 'war') {
      if (target && !threat && s.turn-r.since > 8 && score.military < status.military*.65 && !tradeReason(s,id,target,'peace')) return choose('peace');
      continue;
    }
    const threshold = (id === 2 ? 7 : id === 1 ? 17 : 14) + (s.level === 'calm' ? 5 : s.level === 'fierce' ? -2 : 0);
    const border = owned(s,target).some(w=>pathsFrom(s,w.id).some(n=>s.worlds[n].owner === id));
    const challenge = fighting.length === 1 && canChallenge(s,id,other,r,status.beacons);
    const wantsWar = (!fighting.length || challenge) && s.turn >= threshold && (threat || (r.trust < 40 &&
      (score.military > status.military*(id === 2 ? .72 : 1.2) || (border && id === 2))));
    // Keep earning trade income until closing the border can lead to war.
    if (wantsWar && r.truce <= s.turn + 1) {
      const option = r.status === 'trade' ? 'endTrade' : 'war';
      if (!tradeReason(s,id,target,option)) return choose(option);
    }
    if (target && id !== 2 && target !== 2 && !threat && f.credits > 55 && r.status === 'peace') {
      const option = r.trust >= 15 ? 'trade' : 'aid';
      if (!tradeReason(s,id,target,option)) return choose(option);
    }
  }
}

function colonize(s,id,teams) {
  const f = s.factions[id];
  for (const fleet of teams.filter(ownedArk)) {
    const w = s.worlds[fleet.at];
    if (!settleReason(s,w,id)) {
      const charter = w.science > w.ore || id === 3 ? 'learning' : 'industry';
      return { type:'settle',fleet:fleet.id,charter };
    }
    if (!fleet.moves || f.credits < landingFee(s,id)) continue;
    const options = s.worlds.filter(place=>place.owner === -1 && !place.vault && surveyed(s,place.id,id) &&
      (!place.harsh || has(s,id,'bios')) && !dangerous(s,id,place) &&
      !teams.some(o=>o !== fleet && ownedArk(o) && (o.destination === place.id || o.at === place.id)))
      .map(place=>({place,trip:route(s,fleet,place.id),check:flight(s,fleet,place.id)}))
      .filter(opt=>opt.trip?.length && !opt.check.reason && !opt.check.threat);
    const pick = rank(options,({place,trip})=>place.ore*(id === 2 ? 1.7 : 1)+place.science*(id === 3 ? 2 : 1)-trip.length*6);
    if (pick) return jump(fleet,pick.place.id);
  }
}

function construction(s,id,worlds,teams,score) {
  const f = s.factions[id];
  const free = worlds.filter(w=>!w.project).sort((a,b)=>output(s,b).work-output(s,a).work);
  const underway = key=>worlds.some(w=>w.project?.key === key);
  const queue = (key,can = ()=>true)=>{
    for (const w of free) {
      if (!can(w)) continue;
      const replace = key === 'beacon' && !w.buildings.includes(key) && blueprint(s,w,key,id).reason === 'Select a building to replace'
        ? ['market','mine','bastion','lab','habitat','relay','refinery','observatory'].find(k=>w.buildings.includes(k)) : null;
      if (!blueprint(s,w,key,id,replace).reason) {
        const action={type:'build',world:w.id,key,replace};
        if(SHIPS[key] && has(s,id,'modular')) {
          action.design=key==='scout' || key==='colony'?'runner':id===2?'striker':'sentinel';
        }
        return action;
      }
    }
  };
  const needsArk = !teams.some(ownedArk) && !underway('colony') && worlds.length < (id === 1 ? 7 : 5);
  const canGrow = f.surveyed.some(n=>s.worlds[n].owner === -1 && !s.worlds[n].vault && (!s.worlds[n].harsh || f.tech.includes('bios')));
  const wars = s.factions.some(o=>hostile(s,id,o.id) && !o.eliminated);
  const ship = ()=> (score.credits >= 3 || f.credits > 110) && (queue('cruiser') ||
    (has(s,id,'carrier') && !teams.some(team=>team.ships.some(ship=>ship.type === 'carrier')) && queue('carrier')) || queue('frigate'));
  if (has(s,id,'beacon') && score.beacons + worlds.filter(w=>w.project?.key === 'beacon').length < 3 && worlds.length >= 3) {
    const b = queue('beacon');
    if (b) return b;
    if ((f.ore < 85 || f.credits < 75) && score.military > 35 && score.credits > 0) return;
  }
  if (!worlds.some(w=>w.buildings.includes('yard')) && !underway('yard')) return queue('yard');
  if (score.credits < 6 && !underway('market')) {
    const b = queue('market');
    if (b) return b;
  }
  // On Admiral, prioritize an escort before launching another ark.
  // Keep enough credits for both projects. Use the same orders and yards.
  if (id && s.level === 'fierce' && s.turn <= 3 && worlds.length === 2 &&
      score.military < 52 && !underway('frigate') && f.credits >= SHIPS.frigate.credits + SHIPS.colony.credits) {
    const escort = queue('frigate');
    if (escort) return escort;
  }
  if (needsArk && canGrow && worlds.length < 4) {
    const b = queue('colony');
    if (b) return b;
    if (score.military > 25 && f.ore < 42 && !wars) return;
  }
  if (wars && score.military < 95 || id === 2 && score.military < 90 || score.military < 32) {
    const b = ship();
    if (b) return b;
  }
  const build = (has(s,id,'optics') && queue('observatory',w=>w.gate)) ||
    (has(s,id,'dispatch') && !underway('relay') && !worlds.some(w=>w.buildings.includes('relay')) && queue('relay',w=>w.pop>=4)) ||
    (has(s,id,'smelting') && queue('refinery',w=>w.type===4 || w.ore>=5)) ||
    (has(s,id,'habitat') && queue('habitat',w=>w.pop>=8)) ||
    (!underway('lab') && queue('lab')) ||
    (worlds.length >= 3 && !underway('yard') && worlds.filter(w=>w.buildings.includes('yard')).length < 2 && queue('yard',w=>w.home < 0)) ||
    (!underway('mine') && queue('mine')) ||
    (needsArk && canGrow && queue('colony')) ||
    (!underway('bastion') && queue('bastion',w=>w.home >= 0 || w.buildings.includes('beacon'))) ||
    (score.credits < 32 && queue('market'));
  if (build) return build;
  if (capacityUsed(s,id) < (id === 2 ? 20 : 15)) return ship();
}

const guardPriority = w=>w.home >= 0 || w.buildings.includes('beacon') ? 149:129;
function taskFleet(s,id,teams,worlds) {
  const f = s.factions[id];
  // Used only at owned colonies, which can see one jump in every direction.
  const border = w=>Math.max(0,...pathsFrom(s,w.id).flatMap(j=>at(s,j))
    .filter(o=>o.owner !== WARDENS && hostile(s,id,o.owner) && isArmed(o)).map(power));
  for (const team of teams.filter(t=>t.moves && isArmed(t)).sort((a,b)=>power(b)-power(a))) {
    const enough = power(team);
    const here = s.worlds[team.at];
    if (here.owner === id && team.ships.some(u=>health(u)<.45)) continue;
    const join = teams.find(o=>o !== team && o.at === team.at && isArmed(o) && o.ships.length+team.ships.length <= FLEET_CAP);
    if (join) return { type:'merge',fleet:team.id,other:join.id };
    const holding = here.owner === id && border(here);
    // Removing this fleet may leave its current colony exposed. Compare
    // guard assignments on both ends so scarce defenders don't oscillate.
    const rest=holding && teams.filter(o=>o!==team && o.at===team.at && isArmed(o)).reduce((n,o)=>n+power(o),0);
    const duty=holding && rest<holding ? guardPriority(here):0;
    const goals = [];
    for (const n of f.known) {
      if (n === team.at) continue;
      const w = s.worlds[n], defended = w.owner === id;
      const rival = hostile(s,id,w.owner);
      const ships = at(s,n);
      const opposition = ships.filter(fleet=>hostile(s,id,fleet.owner) && (fleet.owner === WARDENS || sensor(s,n,id)));
      const visible = rival || w.vault || opposition.length;
      const weak = team.ships.some(u=>health(u)<.45);
      const ally = teams.find(o=>o.at === n && isArmed(o) && o.ships.length + team.ships.length <= FLEET_CAP && power(o) > enough);
      const threat = defended && border(w);
      const local = defended && ships.filter(o=>o.owner === id && isArmed(o)).reduce((n,o)=>n+power(o),0);
      const guard = defended && (threat > local || !local && (w.buildings.includes('beacon') || w.home === id));
      if (!visible && !ally && !guard && !(weak && defended)) continue;
      const cost = opposition.reduce((v,t)=>v+power(t),0) + (rival ? garrison(w).reduce((v,type)=>v+SHIPS[type].power,0) : 0);
      if (visible && enough < cost*(id === 2 ? .79 : 1.02)) continue;
      if (rival && enough < 21 && !w.buildings.includes('beacon')) continue;
      if (holding && !w.buildings.includes('beacon') && !opposition.some(isArmed) && !threat) continue;
      const move = flight(s,team,n);
      if (move.reason) continue;
      if (move.next !== n && move.threat) continue;
      const merit = visible ? (w.buildings.includes('beacon') ? 180 : w.vault ? 85 : rival ? 115 : 58)
        : guard && threat ? guardPriority(w)
        : weak && defended ? 94 : ally ? 45 : 16;
      if (!visible && !weak && here.owner === id && (here.home === id || here.buildings.includes('beacon')) && !ally && !threat) continue;
      if(guard && merit<=duty) continue;
      goals.push({ n,weight:merit-move.course.length*9+(team.destination === n ? 7 : 0) });
    }
    const pick = rank(goals,o=>o.weight);
    if (pick && pick.weight > 0) return jump(team,pick.n);
  }
}

function explore(s,id,teams) {
  const f = s.factions[id];
  for (const team of teams.filter(t=>t.moves && !ownedArk(t) && !isArmed(t))) {
    const options = f.known.filter(n=>!surveyed(s,n,id) && !s.worlds[n].vault && s.worlds[n].owner === -1)
      .map(n=>({ n,move:flight(s,team,n) })).filter(o=>!o.move.reason && !o.move.threat);
    const pick = rank(options,o=>-o.move.course.length*20 + hash(s.seed+':'+id+':'+o.n)%14 + Number(o.n === team.destination)*15);
    if (pick) return jump(team,pick.n);
  }
}

// Pick one legal command at a time so resolution can stop for human defense
// and resume from a serialized campaign without rerunning a rival turn.
export function nextOrder(s,id) {
  const f = s.factions[id];
  if (!f.research) {
    const key=study(s,id);
    if (key) return {type:'research',key};
  }
  const teams = navy(s,id), worlds = owned(s,id);
  for (const team of teams) {
    const w = s.worlds[team.at];
    if (!w.event) continue;
    for (const choice of [1,0]) if (!discoveryReason(s,w,choice,id)) return { type:'discover',world:w.id,choice };
  }
  if (!f.orders) return null;
  const score = stats(s,id);
  const move = colonize(s,id,teams) || negotiations(s,id,score);
  if (move) return move;
  if (f.orders >= 3 || s.turn % 2) {
    const military = taskFleet(s,id,teams,worlds);
    if (military) return military;
  }
  if (f.orders >= 2) {
    const job = construction(s,id,worlds,teams,score);
    if (job) return job;
  }
  return explore(s,id,teams) || taskFleet(s,id,teams,worlds) || construction(s,id,worlds,teams,score) || null;
}
