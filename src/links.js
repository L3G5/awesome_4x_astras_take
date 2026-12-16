import { ARENAS, SKIRMISHES } from './battle/scenarios.js';
import { ADMIRALS, FACTIONS, LEVELS, SPECIES } from './campaign/catalog.js';
import { scenarioById } from './campaign/scenarios.js';
import { DRILLS } from '../work/drills/drills.js';

// A fleet is an ordered sequence. Counts alone cannot reproduce which
// ships start in each wing, or where a given hull sits in the formation.
const codes={s:'scout',f:'frigate',c:'cruiser',r:'carrier',a:'colony'};
const hulls=new Map(Object.entries(codes).map(([letter,type])=>[type,letter]));
export const FLEET_LIMIT=18;
const pack=team=>team.map(type=>hulls.get(type)).join('');
function unpack(str) {
  if(!str || str.length>FLEET_LIMIT || !/^[sfcra]+$/.test(str)) return null;
  return [...str].map(letter=>codes[letter]);
}

export function battleLink(scenario,trial,lineup) {
  if(scenario==='trials') return '#trial='+trial;
  const params=new URLSearchParams({battle:scenario});
  if(scenario==='custom') {
    params.set('field',lineup.arena);
    params.set('rival',lineup.enemy);
    params.set('blue',pack(lineup.blue));
    params.set('red',pack(lineup.red));
  }
  return '#'+params;
}

export function campaignLink({seed,leader,level,species}) {
  const params=new URLSearchParams({campaign:seed.trim().slice(0,32)||'ASTERION',admiral:leader,level});
  if(species && species!=='terran') params.set('species',species);
  return '#'+params;
}

// Links describe a fresh start only. Decode to known game types, with
// bounded lengths and one value per field, before any setup UI opens.
export function readLink(hash) {
  if(!hash || hash.length>540 || hash[0]!=='#') return null;
  if(hash==='#learn') return {lesson:true};
  const params=new URLSearchParams(hash.slice(1));
  const keys=[...params.keys()];
  if(new Set(keys).size!==keys.length) return null;
  if(params.has('campaign')) {
    const seed=params.get('campaign').trim(), id=params.get('admiral')??'0';
    const level=params.get('level')??'standard';
    const species=params.get('species');
    if(!keys.every(k=>['campaign','admiral','level','species'].includes(k)) ||
      (species!==null && !Object.hasOwn(SPECIES,species)) ||
      !seed || seed.length>32 || /[\p{Cc}\uFFFD]/u.test(seed) ||
      !/^\d$/.test(id) || +id>=ADMIRALS.length || !Object.hasOwn(LEVELS,level)) return null;
    return {campaign:{seed,leader:+id,level,...(species?{species}:{})}};
  }
  const exercise=params.get('scenario');
  if(keys.length===1 && scenarioById(exercise)) return {exercise};
  const trial=params.get('trial');
  if(keys.length===1 && DRILLS.some(d=>d.id===trial)) return {scenario:'trials',trial};
  const scenario=params.get('battle');
  if(keys.length===1 && (Object.hasOwn(SKIRMISHES,scenario) || scenario==='patrol')) return {scenario};
  if(keys.length!==5 || scenario!=='custom') return null;
  const arena=params.get('field'), id=params.get('rival');
  const blue=unpack(params.get('blue')),red=unpack(params.get('red'));
  if(!Object.hasOwn(ARENAS,arena) || !/^[1-9]$/.test(id) || +id>=FACTIONS.length || !blue || !red) return null;
  return {scenario,lineup:{blue,red,enemy:+id,arena}};
}
