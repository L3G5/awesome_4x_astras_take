// Only real UI orders. Fleet, Alpha, Bravo and Folio can be selected by name.
// Move / Advance destinations are the relay rows in Targets.
import { HZ } from '../helm/helm.js';
import { createOrders } from '../orders/waypoints.js';
import { describeBattle } from '../../src/campaign/conflict.js';
import { startDrill } from './drills.js';

const carrier = ['fleet','focus',5], cruiser = ['fleet','focus',4];
const mend = [0,'ability'], withdraw = [0,'retreat'];
const abilities = ['fleet','ability'];
const moveA = ['alpha','move',0], moveB = ['bravo','move',1];
const controls = { inherited:[], auto:[['fleet','auto']], delegate:[['fleet','delegate']] };

export const plans = {
  window:{
    ...controls, abilities:[abilities], near:[cruiser], nearOvercharge:[cruiser,abilities],
    carrier:[carrier], carrierOvercharge:[carrier,abilities],
  },
  folio:{
    ...controls, withdraw:[withdraw], onlyMend:[mend], leaveTogether:[['fleet','retreat']],
    rescue:[mend,withdraw], reverse:[withdraw,mend], handoff:[mend,withdraw,['fleet','delegate']],
  },
  signal:{
    ...controls, oneLane:[abilities,['fleet','move',0]], unboosted:[moveA,moveB],
    advance:[abilities,['alpha','attackMove',0],['bravo','attackMove',1]],
    scouts:[abilities,[0,'move',0],[5,'move',1]],
    sprintOnly:[[0,'ability'],[5,'ability'],moveA,moveB],
    covered:[[0,'ability'],[5,'ability'],[1,'ability'],[4,'ability'],moveA,moveB],
    armored:[[0,'ability'],[5,'ability'],[2,'ability'],[3,'ability'],moveA,moveB],
    crossed:[abilities,['alpha','move',1],['bravo','move',0]],
    broadcast:[abilities,moveA,moveB], reverse:[moveB,moveA,abilities],
  },
};
export const solutions = {window:'carrier',folio:'rescue',signal:'broadcast'};

export function runPlan(id,plan,dt=0) {
  const {config,sim}=startDrill(id);
  const orders=createOrders(sim);
  const friends=sim.ships.filter(u=>!u.side);
  const roster=squad=>friends.filter(u=>squad==null||u.squad===squad).map(u=>u.id);
  const groups={fleet:roster(),alpha:roster(0),bravo:roster(1)};
  for(const [who,command,idOrRelay] of plans[id][plan]) {
    const ids=typeof who==='number'?[who]:groups[who];
    if (command==='delegate') {orders.resolve();continue;}
    const target=command==='focus'?{target:idOrRelay}:sim.points[idOrRelay];
    const count=command==='ability'?sim.ability(ids):orders.order(ids,command,{...target,formation:'line'});
    if(count!==ids.length) throw new Error('Rejected command in '+id+' / '+plan);
  }
  if(!dt)orders.step(sim.duration);
  else for(let i=0;!sim.reason && i<=sim.duration/dt+1;i++)orders.step(dt);
  if(!sim.reason) throw new Error('Incomplete simulation');
  return describeBattle(config,sim);
}

export function summary(result) {
  const {winner,reason,replay,score,ships}=result;
  const blue=ships.filter(u=>!u.side);
  return {winner,reason,ticks:replay.ticks,seconds:+(replay.ticks/HZ).toFixed(2),score,
    blueHull:blue.map(u=>u.hp),escaped:blue.filter(u=>u.escaped).map(u=>u.name)};
}
