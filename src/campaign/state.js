import { FACTIONS, SHIPS, PLAYER, WARDENS, CATALOG, TECH, SHIP_NAMES, FLEET_CAP, RANKS, NAVY_CAP } from './catalog.js';
import { hasMinister } from './council.js';
import { colonyOutput, hundredths, jobsFor, JOBS } from './workforce.js';
import { buildingSlots, copyColony, projectColony, produce } from './production.js';
import { TYPES } from '../../work/helm/helm.js';
import { galaxy, pathsFrom, path, foldPrice } from './atlas.js';

export const fleetOf = (s, id) => s.fleets.find(f => f.id === id);
export const owned = (s, id = PLAYER) => s.worlds.filter(w => w.owner === id);
export const navy = (s, id = PLAYER) => s.fleets.filter(f => f.owner === id);
export const at = (s, world) => s.fleets.filter(f => f.at === world);
export const has = (s, id, tech) => !!s.factions[id]?.tech.includes(tech);
export const isLeader = (s,id,leader) => id === PLAYER && s.admiral.id === leader;
export const perk = (s,id,key) => id === PLAYER && s.admiral.perks.includes(key);
export const availableRank = s => {
  const rank = RANKS[s.admiral.perks.length];
  return rank && s.admiral.xp >= rank.xp ? rank : null;
};
export const known = (s, world, id = PLAYER) => s.factions[id].known.includes(world);
export const surveyed = (s, world, id = PLAYER) => s.factions[id].surveyed.includes(world);
export const playerNearby = (s,world) => s.worlds[world].owner === PLAYER || at(s,world).some(f=>f.owner === PLAYER);
export const sensor = (s, world, id = PLAYER) => [world,...pathsFrom(s,world)].some(w=>s.worlds[w].owner === id || at(s,w).some(f=>f.owner === id));
export const keyPair = (a,b) => Math.min(a,b) * 10 + Math.max(a,b);
export const relation = (s,a,b) => s.relations[keyPair(a,b)];
export function hostile(s,a,b) {
  if (a === b || a < 0 || b < 0) return false;
  return a === WARDENS || b === WARDENS || relation(s,a,b)?.status === 'war';
}
export const dangerous = (s,id,w) => hostile(s,id,w.owner) || at(s,w.id).some(f=>hostile(s,id,f.owner));
export const isArmed = f => f.ships.some(ship=>!['scout','colony'].includes(ship.type));
export const health = ship => ship.hp / TYPES[ship.type].maxHp;
export const stars = ship => Number(ship.veterancy >= 2) + Number(ship.veterancy >= 5);
export const power = f => f.ships.reduce((sum,ship)=>sum+SHIPS[ship.type].power*(.4+.6*health(ship))*(1+.06*stars(ship)),0);
export const navalSize = (s,id) => navy(s,id).reduce((sum,f)=>sum+f.ships.length,0);
export const capacityUsed = (s,id) => navalSize(s,id) + owned(s,id).filter(w=>SHIPS[w.project?.key]).length;
export const maxMoves = (s,id,ships) => (ships.every(ship=>ship.type === 'scout') ? 2 + Number(perk(s,id,'pilot')) : 1)
  + Number(has(s,id,'drive')) + Number(perk(s,id,'rally')) + Number(has(s,id,'convoys') && ships.some(u=>u.type==='colony'));

// A shared, diminishing population dividend. The thresholds of 12, 27,
// 48, 75 ... keep frontier expansion useful without funding every move.
// A new budget is issued once, after construction, growth and research.
export function orderBudget(s,id=PLAYER,worlds=owned(s,id),tech=s.factions[id].tech) {
  const f=s.factions[id];
  const population=worlds.reduce((sum,w)=>sum+hundredths(w),0)/100;
  const staff=worlds.reduce((sum,w)=>sum+(w.buildings.includes('relay')?jobsFor(w).dispatcher:0),0)*JOBS.dispatcher.rate;
  const people=Math.max(0,Math.floor(Math.sqrt((population+staff)/3))-1);
  const next=3*(people+2)**2;
  const colonies=Math.floor(worlds.length/4);
  const marks=Math.floor(f.marks/2);
  const research=Number(tech.includes('network'))+(tech.includes('atlas')?Math.floor(f.surveyed.length/10):0)
    +(tech.includes('league')?tradeCount(s,id):0);
  const admiral=Number(perk(s,id,'command'))+(perk(s,id,'convocation')?worlds.filter(w=>w.pop>=10).length:0);
  return {population,staff,people,next,colonies,marks,research,admiral,total:4+people+colonies+marks+research+admiral};
}
export const maxOrders=(s,id=PLAYER)=>orderBudget(s,id).total;
export const slots = (s,w) => buildingSlots(w,s.factions[w.owner]?.tech||[]);
export function repairAmount(s,id,w,team=null) {
  const base=w.owner===id ? (w.buildings.includes('yard')?60:24) + (isLeader(s,id,0)?15:0) +
    (w.post==='watch'?20:0) : perk(s,id,'medic')?12:0;
  return base+(has(s,id,'tenders')?10:0)+(team?.ships.some(u=>u.post==='tender')?12:0);
}

export function log(s, text, kind = 'news', world = null) {
  const entry={turn:s.turn,text,kind,world};
  s.history.unshift(entry);
  s.history.length = Math.min(s.history.length, 160);
  return entry;
}

export function gainXP(s, amount, deed, world = null) {
  const before = availableRank(s);
  s.admiral.xp += amount;
  s.admiral.deeds.unshift({ turn:s.turn, amount, deed, world });
  if (!before && availableRank(s)) log(s,'Promotion available. Choose a new command skill.', 'rank',world);
}

export function contact(s,id,other) {
  if (id === other || other === -1 || other === WARDENS) return;
  const r = relation(s,id,other);
  if (r.met) return;
  r.met = true;
  if (!id || !other) log(s,`First contact with ${FACTIONS[id || other].name}. Diplomacy is open.`, 'diplomacy');
}

export function chart(s, world, id) {
  const f = s.factions[id];
  if (!f.known.includes(world)) f.known.push(world);
  const w = s.worlds[world];
  contact(s,id,w.owner);
  if (sensor(s,world,id)) for (const fleet of at(s,world)) contact(s,id,fleet.owner);
}

export function survey(s, world, id, initial = false) {
  const f = s.factions[id], w = s.worlds[world];
  chart(s,world,id);
  for (const n of pathsFrom(s,world)) chart(s,n,id);
  if (f.surveyed.includes(world)) return;
  f.surveyed.push(world);
  if (initial) return;
  if (w.gate) for (const gate of s.worlds.filter(g=>g.gate)) chart(s,gate.id,id);
  if (id !== PLAYER) return;
  const bonus = [];
  if (isLeader(s,id,2)) { f.science += 10; bonus.push('+10 science'); }
  if (perk(s,id,'prospect')) { f.ore += 8; bonus.push('+8 alloy'); }
  if (w.gate) {
    bonus.push('tide gates charted');
  }
  if (w.event) bonus.push('signal found');
  log(s,`Surveyed ${w.name}${bonus.length ? ' · ' + bonus.join(' · ') : ''}.`,'survey',world);
  gainXP(s,1,`Surveyed ${w.name}`,world);
}

export function makeShip(s,type,name = null) {
  const uid = s.serial++;
  return { uid, type, name:name || (SHIP_NAMES[(uid-1)%SHIP_NAMES.length] + (uid > SHIP_NAMES.length ? ' ' + Math.ceil(uid/SHIP_NAMES.length) : '')), hp:TYPES[type].maxHp,veterancy:0,kills:0 };
}
export function makeFleet(s,owner,world,ships,name = null,moves = null) {
  const id = s.nextFleet++;
  const fleet = { id,owner,at:world,ships,name:name || `${FACTIONS[owner].short} ${id}`, moves:moves ?? maxMoves(s,owner,ships), destination:null };
  s.fleets.push(fleet);
  return fleet;
}
export function launch(s,id,world,ship) {
  const escort = at(s,world).find(f=>f.owner === id && f.ships.length < FLEET_CAP && isArmed(f) && !['scout','colony'].includes(ship.type));
  if (escort) { escort.ships.push(ship); return escort; }
  return makeFleet(s,id,world,[ship],ship.name);
}

export function createCampaign({ seed = 'ASTERION', leader = 0, level = 'standard', species = 'terran' } = {}) {
  seed = String(seed).trim().slice(0,32) || 'ASTERION';
  const s = {
    version:1,seed,level,turn:1,phase:'player',acting:0,serial:1,nextFleet:1,
    ...galaxy(seed), factions:[],fleets:[],relations:{},history:[],battles:[],
    admiral:{id:leader,xp:0,perks:[],deeds:[],voyage:null},pending:null,report:null,victory:null,
  };
  for (let id=0; id<4; id++) {
    const bonus = (!id && level === 'calm') ? 55 : 0;
    s.factions.push({ id,credits:110+bonus,ore:90+bonus,science:0,research:null,tech:[],orders:4,issued:4,
      known:[],surveyed:[],alignment:0,eliminated:false,marks:0 });
    for (let other=0;other<id;other++) s.relations[keyPair(id,other)] = {
      status:'peace',trust:[other,id].includes(2)?-10:10, met:false, since:0, truce:0, gift:0,
    };
  }
  s.factions[PLAYER].species=species;
  for (let id=0;id<4;id++) {
    const home = id*7;
    makeFleet(s,id,home,['frigate','frigate','frigate','scout'].map(type=>makeShip(s,type)),['First Light','Gilded Sun','Red Guard','The Hymn'][id]);
    makeFleet(s,id,home,[makeShip(s,'colony')],id ? 'Seedship' : 'Haven');
    makeFleet(s,id,home,[makeShip(s,'scout')],id ? 'Lookout' : 'Wayfarer');
    for (const i of [0,1,2]) survey(s,home+i,id,true);
    chart(s,home+3,id);
    if (id) s.factions[id].research = ['','drive','shield','physics'][id];
  }
  for (const w of s.worlds.filter(w=>w.vault)) {
    const types = w.id === 28 ? ['cruiser','frigate','frigate','carrier','scout','scout'] : ['frigate','frigate','scout'];
    makeFleet(s,WARDENS,w.id,types.map((type,i)=>makeShip(s,type,`Warden ${i+1}`)), 'Gate watch',0);
  }
  log(s,'Two worlds stand ready for an ark. A Warden fleet holds the nearest tide gate.','story',0);
  return s;
}
export function output(s,w,plan=w.staff) {
  return colonyOutput(w,s.factions[w.owner]?.tech||[],plan,s.factions[w.owner]);
}
export const upkeep=(s,id,type)=>Math.max(0,SHIPS[type].upkeep - Number(perk(s,id,'logistics')));

export function unpaidCrew(s,id=PLAYER) {
  const team=navy(s,id).find(t=>t.ships.some(u=>u.type!=='colony'));
  if(!team) return null;
  return {team,ship:team.ships.find(u=>u.type!=='colony')};
}

export function pactYield(s,id = PLAYER) {
  const envoy = perk(s,id,'embassy'),minister=hasMinister(s.factions[id],'envoy');
  return { credits:7 + Number(has(s,id,'guilds'))*6 + Number(envoy)*7+Number(minister)*10, science:(envoy?4:0)+(minister?5:0)+(has(s,id,'league')?8:0) };
}
const tradeCount=(s,id)=>s.factions.filter(other=>other.id!==id && !other.eliminated && relation(s,id,other.id).status==='trade').length;
const incomeMultiplier=(s,id)=>!id ? 1 : s.level==='fierce' ? 1.2 : s.level==='calm' ? .85 : 1;
const scienceIncome=(total,modifier,id,trade)=>Math.floor(total*modifier*(id===3?1.2:1))+trade;
export function stats(s,id = PLAYER) {
  const f = s.factions[id], worlds = owned(s,id), fleets = navy(s,id);
  const colonies = worlds.length, beacons = worlds.filter(w=>w.buildings.includes('beacon')).length;
  const yields = worlds.map(w=>output(s,w));
  const sum = key=>yields.reduce((v,y)=>v+y[key],0);
  const military = Math.round(fleets.reduce((v,team)=>v+power(team),0));
  const costs = fleets.reduce((v,team)=>v+team.ships.reduce((total,ship)=>total+upkeep(s,id,ship.type),0),0);
  const trade = tradeCount(s,id);
  const population = worlds.reduce((v,w)=>v+hundredths(w),0)/100;
  const modifier = incomeMultiplier(s,id);
  const rate = pactYield(s,id), partners = trade * rate.credits;
  const credits = Math.floor(sum('credits')*modifier*(id === 1 ? 1.2 : 1)) + partners - costs;
  const science = scienceIncome(sum('science'),modifier,id,trade*rate.science);
  const capitals = worlds.filter(w=>w.home !== -1).length;
  const score = colonies * 15 + Math.floor(population * 2) + f.tech.length * (perk(s,id,'legacy')?15:9) + f.marks * 9 + beacons * 22 + Math.floor(military / 5) + f.surveyed.length * 2 + trade * 8;
  return { colonies,population,credits,partners,ore:Math.floor(sum('ore')*modifier),science,upkeep:costs,military,beacons,capitals,score };
}

// Economic resolution takes revenue, finishes projects, then funds the network.
// Forecast that sequence without running AI or side effects on the live state.
export function forecast(s,id = PLAYER) {
  const income=stats(s,id),f=s.factions[id];
  const finishing=f.research && f.science+income.science>=TECH[f.research].cost ? f.research : null;
  const tech=finishing?[...f.tech,finishing]:f.tech;
  const projected=owned(s,id).map(source=>{
    const w=copyColony(source);
    produce(w,tech,colonyOutput(w,tech,w.staff,f));
    return w;
  });
  const beacons=projected.filter(w=>w.buildings.includes('beacon')).length;
  const orders=orderBudget(s,id,projected,tech);
  const aligning=(has(s,id,'beacon') || finishing==='beacon') && beacons>=3;
  const payment=aligning && f.credits+income.credits>=25?25:0;
  const shortfall=Math.max(0,-f.credits-income.credits);
  return {...income,orders,nextBeacons:beacons,aligning,payment,net:income.credits-payment,shortfall,
    atRisk:shortfall?(unpaidCrew(s,id)?.ship||null):null,finishing};
}

// Forecast active research that could affect either timing or local yields.
export function colonyForecast(s,w,work=w.project?.remaining??0,includeGrowth=true) {
  const id=w.owner,f=s.factions[id];
  const study=f?.research;
  const trade=study?tradeCount(s,id)*pactYield(s,id).science:0;
  const research=study?{
    key:f.research,bank:f.science,others:owned(s,id).filter(o=>o.id!==w.id),
    income:total=>scienceIncome(total,incomeMultiplier(s,id),id,trade),
  }:null;
  return projectColony(w,f?.tech||[],work,research,includeGrowth,f);
}
export function workTurns(s,w,remaining) {
  return colonyForecast(s,w,remaining,false).project;
}

export function researchOptions(s,id = PLAYER) {
  const f = s.factions[id];
  return Object.entries(TECH).map(([key,tech])=>{
    const missing = (tech.requires || []).filter(x=>!has(s,id,x));
    const blocked=tech.excludes && has(s,id,tech.excludes);
    const done=has(s,id,key),active=f.research===key;
    return { ...tech,key,missing,done,active,blocked,available:!done && !missing.length && !blocked };
  });
}

export function blueprint(s,w,key,id = PLAYER,replace = null) {
  const f = s.factions[id], item = CATALOG[key], ship = Object.hasOwn(SHIPS,key);
  const credits = item.credits, ore = Math.ceil(item.ore * (isLeader(s,id,1) ? .8 : 1));
  const turns = workTurns(s,w,item.work);
  const full = w.buildings.length >= slots(s,w);
  let reason = '';
  if (w.owner !== id) reason = 'Select a friendly colony';
  else if (w.project) reason = 'Construction underway';
  else if (!ship && w.buildings.includes(key)) reason = 'Built';
  else if (item.requires && !has(s,id,item.requires)) reason = 'Requires ' + TECH[item.requires].name;
  else if (ship && !w.buildings.includes('yard')) reason = 'Requires a shipyard';
  else if (ship && capacityUsed(s,id) >= NAVY_CAP) reason = 'Navy at capacity';
  else if (!ship && full && !replace) reason = 'Select a building to replace';
  else if (replace && (ship || !w.buildings.includes(replace) || !full)) reason = 'Invalid replacement';
  else if (credits > f.credits || ore > f.ore) reason = 'Insufficient supplies';
  else if (!f.orders) reason = 'No orders left';
  const effect=key==='lab' && has(s,id,'physics')?'+6 science and 2 researcher jobs.':
    key==='market' && has(s,id,'guilds')?'+7 credits and 2 broker jobs.':item.effect;
  return { ...item,key,effect,credits,ore,turns,ship,reason,upkeep:ship?upkeep(s,id,key):0 };
}

export const landingFee = (s,id = PLAYER) => s.worlds.some(w=>w.owner===id) ? 15 : 0;
export function settleReason(s,w,id = PLAYER) {
  if (w.owner !== -1) return 'Already settled';
  if (w.harsh && !has(s,id,'bios')) return 'Requires Living domes';
  if (dangerous(s,id,w)) return 'Clear hostiles first';
  if (s.factions[id].credits < landingFee(s,id)) return 'Requires 15 credits';
  if (!s.factions[id].orders) return 'No orders left';
  return '';
}
export function route(s,f,to) {
  if (!f || !s.worlds[to] || !known(s,to,f.owner)) return null;
  const id = f.owner;
  return path(s,f.at,to,id,(n,last)=>{
    if (!known(s,n,id)) return false;
    if (last) return true;
    const w = s.worlds[n];
    if (w.owner !== -1 && w.owner !== id && relation(s,id,w.owner).status !== 'trade') return false;
    // A charted Warden watch is public. It can be attacked directly, but
    // never take a shortcut through it on the way to another destination.
    if (w.vault) return false;
    if (sensor(s,n,id)) return !dangerous(s,id,w);
    // If a threat just left sensor range, don't plot straight back toward
    // it. A new destination or a later turn always gets a fresh assessment.
    return !(to===f.destination && f.recent?.turn===s.turn && f.recent.avoid.includes(n));
  });
}

export function flight(s,f,to) {
  if (!f || f.owner === WARDENS) return { reason:'Choose a fleet' };
  const id = f.owner, course = route(s,f,to);
  if (!course?.length) return { reason:to === f.at ? 'Already here' : 'No open route' };
  const next = course[0], w = s.worlds[next];
  const cost = foldPrice(s,f.at,next,id);
  const seen = sensor(s,next,id) || w.vault;
  const threat = hostile(s,id,w.owner) || (seen && dangerous(s,id,w));
  let reason = '';
  if (w.owner !== -1 && w.owner !== id && relation(s,id,w.owner).status === 'peace') reason = 'Closed border';
  else if (hostile(s,id,w.owner) && !isArmed(f)) reason = 'A warship must lead an invasion';
  else if (f.moves < 1) reason = 'No jumps left';
  else if (!s.factions[id].orders) reason = 'No orders left';
  else if (cost > s.factions[id].credits) reason = 'Insufficient credits';
  return { course,next,cost,seen,threat,reason };
}

export function garrison(w) {
  if (w.owner === -1) return [];
  const units = w.home !== -1 ? ['frigate','frigate'] : ['scout'];
  if (w.buildings.includes('beacon')) units.push('frigate','frigate');
  if (w.buildings.includes('bastion')) units.push('frigate','frigate');
  if (w.post==='watch') units.push('frigate');
  return units;
}
