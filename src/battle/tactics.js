import { HZ } from '../../work/helm/helm.js';

export const INTERVAL=10;
const tick=sim=>Math.round(sim.time*HZ);
const fleet=(sim,side)=>sim.ships.filter(u=>u.alive && u.side===side && u.order!=='retreat');

// Resolve the target from the visible board. Replays store the resulting
// ordinary orders, so a later change to targeting cannot change an old battle.
export function tactics(sim,side) {
  const allies=fleet(sim,side);
  const enemy=fleet(sim,1-side).sort((a,b)=>(a.hp+a.shield)-(b.hp+b.shield))[0];
  const anchor=allies.sort((a,b)=>b.maxHp-a.maxHp)[0];
  const choices=sim.points.map(({x,y,owner},i)=>({
    key:'relay'+i,name:'Relay '+String.fromCharCode(65+i),icon:'beacon',
    detail:(owner===side?'Defend':owner<0?'Claim':'Contest')+' the relay in a tight group.',
    command:'move',options:{x,y,formation:'wedge'},
  }));
  if(enemy) choices.push({key:'pursue',name:'Pursuit',icon:'focus',detail:'Focus '+enemy.name+', the enemy with least hull and shield left.',
    command:'focus',options:{target:enemy.id}});
  if(anchor && allies.length>1) choices.push({key:'screen',name:'Screen',icon:'escort',
    detail:'Escort '+anchor.name+', your heaviest hull. Its own orders stay in place.',
    command:'escort',options:{target:anchor.id}});
  choices.push({key:'fallBack',name:'Fall back',icon:'regroup',detail:'Regroup near your edge without leaving the battle.',
    command:'regroup',options:{x:side?1380:220,y:500,formation:'loose'}});
  return choices;
}

// Rate-limit each ship using simulation ticks. Pausing, changing selection
// or reassigning a wing cannot reset a ship's timer. Normal orders stay free.
export function tacticalOrders(sim,orders) {
  const readyAt=new Map();
  function readiness(selected) {
    const ships=fleet(sim,0).filter(u=>selected.has(u.id));
    const now=tick(sim);
    const ready=ships.filter(u=>(readyAt.get(u.id)??0)<=now).map(u=>u.id);
    const wait=ships.length && !ready.length?Math.ceil((Math.min(...ships.map(u=>readyAt.get(u.id)))-now)/HZ):0;
    return {ready,wait};
  }
  function apply(selected,key) {
    const option=tactics(sim,0).find(o=>o.key===key);
    if(!option || sim.reason) return 0;
    const ids=readiness(selected).ready.filter(id=>option.command!=='escort' || id!==option.options.target);
    if(!ids.length) return 0;
    const count=orders.order(ids,option.command,option.options);
    if(count) for(const id of ids) readyAt.set(id,tick(sim)+INTERVAL*HZ);
    return count;
  }
  return {readiness,apply};
}

// Hold the first player's choices outside the simulator until both players
// commit. A player can set only their own living ships' orders.
export function duelRound(sim) {
  let phase=0,plans=[];
  const end=tick(sim)+INTERVAL*HZ;
  function commit(side,choices) {
    if(side!==phase || side>1 || sim.reason) return false;
    const options=[{key:'auto',command:'auto'},...tactics(sim,side)];
    const ships=fleet(sim,side);
    const groups=options.map(option=>({...option,ids:ships.filter(u=>choices.get(u.id)===option.key).map(u=>u.id)}));
    if(!ships.length || choices.size!==ships.length || groups.flatMap(g=>g.ids).length!==ships.length) return false;
    plans.push(...groups.filter(g=>g.ids.length));
    phase++;
    if(phase===2) {
      for(const {ids,command,options} of plans) {
        if(command==='escort' && ids.includes(options.target)) sim.order([options.target],'auto');
        if(!sim.order(ids,command,options)) sim.order(ids,'auto');
      }
      plans=[];
    }
    return true;
  }
  function advance(ticks) {
    if(phase!==2 || !Number.isInteger(ticks) || ticks<1 || sim.reason) return 0;
    return sim.step(Math.min(ticks,end-tick(sim))/HZ);
  }
  return {commit,advance,get phase(){return phase;},get remaining(){return end-tick(sim);}};
}
