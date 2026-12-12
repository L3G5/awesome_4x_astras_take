import assert from 'node:assert/strict';
import {initHelm, HZ} from './scratch/work/helm/helm.js';
import {createOrders} from './scratch/work/orders/waypoints.js';
import {recordBattle} from './scratch/src/battle/recording.js';
import {flightSchool} from './scratch/src/battle/lesson.js';
import {skirmish} from './scratch/src/battle/scenarios.js';
import {createCampaign} from './scratch/src/campaign/state.js';
import {perform} from './scratch/src/campaign/actions.js';
import {describeBattle,encounter,settleConflict} from './scratch/src/campaign/conflict.js';

await initHelm();

export function create(key,{leader=0,seed='ASTERION'}={}) {
  if (key!=='gate') return {cfg:skirmish(key)};
  const save=createCampaign({seed,leader,level:'standard'});
  assert(perform(save,{type:'jump',fleet:1,world:3}).fight);
  return {cfg:encounter(save),save};
}

export const round=n=>Math.round(n*10)/10;
const team=(sim,side)=>sim.ships.filter(u=>u.alive&&u.side===side).map(u=>u.id);
const target=(sim,at)=>typeof at==='number'?sim.points[at]:Array.isArray(at)?{x:at[0],y:at[1]}:at;
export function run(key,script=[],options={}) {
  const {cfg,save}=create(key,options);
  const sim=recordBattle(cfg),orders=createOrders(sim),lesson=key==='first'?flightSchool(sim):null;
  const events=[],activations=[],commands=[],alarms=[],warned=new Set();
  let first=null, trigger=null, called=false;
  const issue=([pick,command,at,extra={}])=>{
    const ids=pick==='fleet'?team(sim,0):pick;
    if (command==='ability') {
      const n=sim.ability(ids);
      commands.push([sim.time,ids,command,n]);
      return;
    }
    const dest=command==='focus'||command==='escort'?{target:at}:target(sim,at);
    const {x,y}=dest??{};
    const n=orders.order(ids,command,{formation:'line',...dest,...extra});
    assert(n>0,command+': '+orders.error);
    commands.push([sim.time,ids,command,dest?.target??(x!=null?[x,y]:null)]);
  };
  const act=commands=>{
    if(typeof commands==='function') commands=commands(sim);
    for(const command of commands??[]) issue(command);
  };
  act(script.open??script);
  while(!sim.reason) {
    orders.step(options.dt??1/HZ);
    for(const evt of sim.events) {
      if(first===null && evt.type==='shot')first=sim.time;
      if(evt.type==='ability'&&!evt.side)activations.push([evt.source,round(evt.time)]);
      if(['destroy','capture','escape'].includes(evt.type))
        events.push([evt.type,evt.target,evt.side,round(evt.time)]);
    }
    // Match the normal once-per-ship critical hull prompt. Resuming with
    // existing orders has no effect unless the plan specifies a response.
    if (!sim.reason && commands.length) {
      const risk=sim.ships.find(u=>!u.side&&u.alive&&u.hp/u.maxHp<.3&&
        !warned.has(u.id)&&u.order!=='retreat');
      if(risk) {
        alarms.push([risk.id,round(sim.time),Math.ceil(risk.hp)]);
        warned.add(risk.id);
        if(script.alert) act(script.alert(risk));
      }
    }
    // A turn can be issued while paused, keyed to the observed first shot.
    if(!sim.reason && !called && script.then) {
      const school=script.lesson&&lesson.pauseAtContact();
      if (trigger===null && (school || (!script.lesson&&first!==null)))
        trigger=sim.time+(script.delay??0);
      if (trigger!==null && sim.time>=trigger-1e-6) {
        called=true;
        act(script.then);
      }
    }
  }
  const outcome=save?settleConflict(save,cfg,sim):describeBattle(cfg,sim);
  const sides=[0,1].map(id=>outcome.ships.filter(u=>u.side===id));
  const hp=sides.map(a=>a.reduce((s,u)=>s+u.hp,0));
  const hull=sides[0].map(u=>u.hp);
  const crew=save?save.fleets.filter(f=>f.owner===0).flatMap(f=>f.ships)
    .filter(s=>s.veterancy>0).map(s=>s.name):undefined;
  return {won:sim.winner===0,reason:sim.reason,time:round(sim.time),remaining:hp,
    score:outcome.score,hull,crew,first:round(first),activations,events,alarms,commands};
}
