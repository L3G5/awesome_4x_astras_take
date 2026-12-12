import { createBattleSync, HELM_VERSION, HZ, FORMATIONS, ORDERS, LIMITS } from '../../work/helm/helm.js';
import { ARENAS, setupBattle } from './scenarios.js';
import { BIOMES } from '../campaign/catalog.js';

// Tactical time is integral. Inputs issued while paused share a tick and keep
// insertion order. No render timing, user preferences or campaign references
// enter the recording. Cap storage without limiting orders in a live fight.
const sessions = new WeakMap();
const MAX_INPUTS = 1200;
const MAX_BYTES = 72_000;
const tickOf = sim=>Math.round(sim.time*HZ);
const selection = ids=>Array.from(new Set(typeof ids==='number'?[ids]:ids));

export function recordBattle(config,version=HELM_VERSION) {
  const sim=createBattleSync(config,version);
  const initial=sim.ships.map((ship,i)=>({
    x:config.ships[i].x, y:config.ships[i].y, heading:config.ships[i].heading ?? (ship.side ? Math.PI : 0),
    maxShield:ship.maxShield, speed:ship.speed, damage:ship.damage,
  }));
  const inputs=[];
  sessions.set(sim,{version,arena:config.arena,biome:config.biome,seed:config.seed,initial,inputs});
  let bytes=0;
  function add(command, ids=[], options={}) {
    if(!sessions.has(sim)) return;
    const input={tick:tickOf(sim), command, ids:selection(ids)};
    for (const key of ['x','y','heading','formation','target']) if (options[key] != null) input[key]=options[key];
    bytes+=JSON.stringify(input).length;
    if (inputs.length>=MAX_INPUTS || bytes>MAX_BYTES) sessions.delete(sim);
    else inputs.push(input);
  }
  const {order,ability,deploy,resolve,delegate}=sim;
  sim.order=(ids,command,options)=>{
    const n=order(ids,command,options);
    if(n) add(command,ids,options);
    return n;
  };
  sim.ability=ids=>{
    const n=ability(ids);
    if(n) add('ability',ids);
    return n;
  };
  sim.deploy=(ids,options)=>{
    const n=deploy(ids,options);
    if(n) add('deploy',ids,options);
    return n;
  };
  // A rehearsal can begin after a handoff. Keep that command in its
  // recording even when the player later takes control of a ship.
  sim.delegate=()=>{
    if(!sim.reason) add('delegate');
    return delegate();
  };
  sim.resolve=()=>{
    if (!sim.reason && inputs.length) add('delegate');
    return resolve();
  };
  return sim;
}

export function tapeOf(sim) {
  const tape=sessions.get(sim);
  return tape && sim.reason ? {...tape, ticks:tickOf(sim)} : null;
}

const bounded=(n,max=2000)=>Number.isFinite(n)&&n>=0&&n<=max;
const angle=n=>Number.isFinite(n)&&Math.abs(n)<=10;
export function playableTape(result) {
  const t=result?.replay;
  if (!t || ![1,HELM_VERSION].includes(t.version) || !Object.hasOwn(ARENAS,t.arena) || !BIOMES[t.biome] ||
      !Number.isInteger(t.biome) || !Number.isSafeInteger(t.seed) ||
      !Number.isInteger(t.ticks) || !bounded(t.ticks,ARENAS[t.arena].duration*HZ) || !t.ticks ||
      !Array.isArray(t.initial) || t.initial.length!==result.ships.length || t.initial.length>LIMITS.ships ||
      !Array.isArray(t.inputs) || t.inputs.length>MAX_INPUTS) return false;
  if (!t.initial.every(u=>u && bounded(u.x,1600) && bounded(u.y,1000) && angle(u.heading) &&
      bounded(u.maxShield) && bounded(u.speed) && bounded(u.damage))) return false;
  const validId=id=>Number.isInteger(id) && bounded(id,t.initial.length-1);
  let last=0;
  for (const i of t.inputs) {
    if(!i || !Number.isInteger(i.tick) || i.tick<last || i.tick>t.ticks) return false;
    last=i.tick;
    if(!Array.isArray(i.ids) || i.ids.length>LIMITS.ships || !i.ids.every(id=>validId(id)&&!result.ships[id].side)) return false;
    if(!ORDERS.includes(i.command) && !['ability','deploy','delegate'].includes(i.command)) return false;
    if(i.command==='deploy' && i.tick!==0) return false;
    if(i.formation!=null && !FORMATIONS.includes(i.formation)) return false;
    if(i.heading!=null && !angle(i.heading)) return false;
    if((i.command==='escort'||i.command==='focus') && !validId(i.target)) return false;
    if(['move','deploy','attackMove'].includes(i.command) && (!Number.isFinite(i.x)||!Number.isFinite(i.y))) return false;
  }
  return true;
}

function execute(sim,i) {
  if(i.command==='delegate') { sim.delegate(); return; }
  if(i.command==='ability') { sim.ability(i.ids); return; }
  if(i.command==='deploy') { sim.deploy(i.ids,i); return; }
  sim.order(i.ids,i.command,i);
}

// Rebuild a disposable, deterministic instance to rewind, advancing at most
// the game's time limit. The saved result never receives live ship objects.
function playerFor(result,create) {
  if(!playableTape(result)) throw new Error('Recording unavailable');
  const tape=result.replay;
  const size=[0,0],seen=[0,0];
  for(const ship of result.ships) size[ship.side]++;
  const config=setupBattle({
    name:result.name,enemy:result.enemy,arena:tape.arena,seed:tape.seed,biome:tape.biome,
    blue:[],red:[],
    ships:result.ships.map((u,i)=>{
      const {x,y,heading,maxShield,speed,damage}=tape.initial[i];
      const squad=Math.floor(seen[u.side]++ / (size[u.side]>8?4:3));
      return {type:u.type,owner:u.owner,name:u.name,uid:u.uid,fleet:u.fleet,fleetName:u.fleetName,side:u.side,hp:u.before,maxHp:u.maxHp,squad,post:u.post,
        x,y,heading,maxShield,speed,damage};
    }),
  });
  let sim,index=0,tick=0;
  function seek(to) {
    to=Math.max(0,Math.min(tape.ticks,Math.floor(to)));
    if (!sim || to<tick) {sim=create(config,tape.version);index=0;tick=0;}
    const events=[];
    const step=end=>{
      const n=end-tick;
      if(n>0) {
        sim.step(n/HZ);
        events.push(...sim.events);
        tick=end;
      }
    };
    while(index<tape.inputs.length && tape.inputs[index].tick<=to) {
      const input=tape.inputs[index++];
      step(input.tick);execute(sim,input);
    }
    step(to);
    return events;
  }
  seek(0);
  return { config,seek,ticks:tape.ticks,get tick(){return tick;},get sim(){return sim;},
    get lastOrder(){return tape.inputs[index-1];} };
}
export function playback(result) {
  return playerFor(result,createBattleSync);
}

// Reissue precisely the prefix up to the chosen tick. Current commands
// remain in effect. Later commands and future waypoints belong to the
// original timeline. A practice record can be replayed independently.
export function practiceBattle(result,tick) {
  if(!playableTape(result) || !Number.isInteger(tick) || tick<0 || tick>=result.replay.ticks)
    throw new Error('Choose a moment before the end of the recording.');
  const player=playerFor(result,recordBattle);
  player.seek(tick);
  if(player.sim.reason) throw new Error('The battle is already over.');
  return {config:player.config,sim:player.sim,tick};
}
