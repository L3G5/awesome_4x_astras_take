import { FORMATIONS, HEIGHT, HZ, ORDERS, WIDTH } from '../helm/helm.js';

export const MAX_WAYPOINTS = 6;
const MAX_EVENTS = 1024; // Helm's per-step visual and audio buffer
const travel = command => ['move','attackMove','regroup'].includes(command);
const queueable = command => ['move','attackMove','focus'].includes(command);
const distance = u => Math.hypot(u.tx-u.x,u.ty-u.y);

// A group waypoint is shared by reference across the routes of its members.
// Insertion order breaks ties on the same tick. A later shared waypoint can
// join groups with different histories without rewriting earlier orders.
export function createOrders(sim) {
  const routes = sim.ships.map(()=>[]);
  const groups = new Map();
  const progress = new Map();
  const tick = () => Math.round(sim.time*HZ);
  let error = '';

  function fail(message) {
    error = message;
    return 0;
  }
  function selection(ids) {
    if (typeof ids!=='number' && typeof ids?.[Symbol.iterator]!=='function') return [];
    const unique = new Set(typeof ids==='number' ? [ids] : ids);
    return [...unique].filter(id => Number.isInteger(id) && sim.ships[id]?.alive && !sim.ships[id].side);
  }
  function candidates(ids) {
    return selection(ids).filter(id => {
      const u = sim.ships[id];
      return u.speed>0 && u.order!=='retreat';
    });
  }
  function restriction(ids,command) {
    if (sim.reason || !ids.length) return 'Select a mobile ship that is staying in battle.';
    if (!queueable(command)) return 'Queue Move, Advance or a final Focus.';
    for (const id of ids) {
      const u = sim.ships[id];
      if (u.order==='focus' || u.order==='escort' || routes[id].at(-1)?.command==='focus')
        return 'Focus or Escort ends a route. Give a new order first.';
      if (routes[id].length>=MAX_WAYPOINTS) return 'Route full. Replace the route or wait for a waypoint.';
    }
    return '';
  }
  function canAppend(ids,command='move') {
    return !restriction(candidates(ids),command);
  }

  function remove(id,leg) {
    const path = routes[id], members = groups.get(leg);
    path.splice(path.indexOf(leg),1);
    members.delete(id);
    if (!members.size) groups.delete(leg);
    if (!path.length) progress.delete(id);
  }
  function clear(ids) {
    let count = 0;
    for (const id of selection(ids)) {
      if (routes[id].length) ++count;
      discard(id);
    }
    return count;
  }
  function discard(id) {
    for (const leg of routes[id].slice()) remove(id,leg);
  }
  function clearAll() {
    for (const id of progress.keys()) discard(id);
  }

  // Store only serializable, validated options. The recorder sees ordinary
  // movement and focus commands only when the corresponding legs begin.
  function request(command,options) {
    if ((!ORDERS.includes(command) && command!=='deploy') || !options) return null;
    const { x,y,heading,formation,target } = options;
    const leg = { command };
    if (formation!=null) {
      if (!FORMATIONS.includes(formation)) return null;
      leg.formation = formation;
    }
    if (heading!=null) {
      if (!Number.isFinite(heading)) return null;
      leg.heading = Math.abs(heading)<=Math.PI ? heading : Math.atan2(Math.sin(heading),Math.cos(heading));
    }
    if (command==='focus' || command==='escort') {
      const u = sim.ships[target];
      if (!Number.isInteger(target) || !u?.alive || u.side!==Number(command==='focus')) return null;
      leg.target = target;
    } else if (command==='deploy' || command==='move' || command==='attackMove' ||
               (command==='regroup' && (x!=null || y!=null))) {
      if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
      leg.x = Math.max(0,Math.min(WIDTH,x));
      leg.y = Math.max(0,Math.min(HEIGHT,y));
    }
    return Object.freeze(leg);
  }
  function order(ids,command,options={}) {
    error = '';
    const leg = request(command,options);
    if (!leg || sim.reason) return fail('Choose a valid destination or target.');
    const team = selection(ids).filter(id=>command!=='escort' || id!==leg.target);
    if (!team.length) return fail('Select a ship that can take this order.');
    const n = command==='deploy' ? sim.deploy(team,leg) : sim.order(team,command,leg);
    if (!n) return fail(command==='deploy' ? 'Choose another deployment position.' : 'Choose another target.');
    clear(team);
    return n;
  }

  function watch(id) {
    const u = sim.ships[id], now = tick();
    progress.set(id,{ x:u.x,y:u.y,best:distance(u),moved:now,closer:now,dealt:u.dealt,ready:false });
  }
  function append(ids,command,options={}) {
    const team = candidates(ids);
    error = restriction(team,command);
    if (error) return 0;
    const leg = request(command,options);
    if (!leg) return fail('Choose a valid destination or enemy.');
    if (!team.some(id=>routes[id].length || travel(sim.ships[id].order)))
      return order(team,command,leg);

    // Newly selected idle ships wait for their moving companions.
    const idle = team.filter(id=>sim.ships[id].order==='auto');
    if (idle.length) sim.order(idle,'hold');
    groups.set(leg,new Set(team));
    for (const id of team) {
      if (!routes[id].length) watch(id);
      routes[id].push(leg);
    }
    return team.length;
  }

  function arrived(u,state,now) {
    if (state.ready || u.order==='hold') return true;
    const remaining = distance(u);
    // Let a Move roll into the next leg. Advance keeps fighting nearby
    // opponents until Helm declares arrival or contact ends.
    if (u.order!=='attackMove' && remaining<=u.r) return true;
    const threshold = Math.min(10,u.speed*.5);
    const engaging = u.order==='attackMove' && u.dealt>state.dealt;
    state.dealt = u.dealt;
    if (engaging || Math.hypot(u.x-state.x,u.y-state.y)>=threshold) {
      state.x=u.x; state.y=u.y; state.moved=now;
    }
    if (engaging || remaining<=state.best-threshold) {
      state.best=remaining; state.closer=now;
    }
    // Crowded slots and sealed passages can prevent exact arrival. Allow
    // time to turn and go around rocks, with longer budgets for slow ships.
    const turn = u.turn>0 ? Math.PI/u.turn : 0;
    return now-state.moved>=HZ*Math.max(5,turn+1) ||
      now-state.closer>=HZ*Math.max(15,turn+1+750/u.speed);
  }

  function advance() {
    const now = tick();
    for (const [id,state] of progress) {
      const u = sim.ships[id];
      if (!u.alive || (u.order!=='hold' && !travel(u.order))) { discard(id); continue; }
      const last = routes[id].at(-1);
      if (last.command==='focus' && !sim.ships[last.target].alive) remove(id,last);
      state.ready = arrived(u,state,now);
    }
    nextLeg: for (const [leg,members] of groups) {
      for (const id of members) {
        if (routes[id][0]!==leg || !progress.get(id).ready) continue nextLeg;
      }
      const team = [...members];
      sim.order(team,leg.command,leg);
      for (const id of team) {
        remove(id,leg);
        if (routes[id].length) watch(id);
      }
    }
  }

  // Fractional time belongs to Helm. Feed it at most one tick at a time
  // while routes exist. Preserve the frame's event stream for Board.update.
  function step(seconds) {
    if (!groups.size || sim.reason || !Number.isFinite(seconds) || seconds<=0 || seconds>1e6)
      return sim.step(seconds);
    let left = seconds*HZ, ran = 0;
    const events = [];
    while (left>0) {
      const ticks = groups.size ? Math.min(left,1) : left;
      const n = sim.step(ticks/HZ);
      left -= ticks;
      ran += n;
      for (const event of sim.events) if (events.length<MAX_EVENTS) events.push(event);
      if (sim.reason) { clearAll(); break; }
      if (n && groups.size) advance();
    }
    sim.events = events;
    return ran;
  }
  function resolve() {
    clearAll();
    return sim.resolve();
  }
  return {
    order,append,canAppend,clear,step,resolve,
    queueHint:(ids,command)=>restriction(candidates(ids),command),
    deploy:(ids,options)=>order(ids,'deploy',options),
    route:id=>Number.isInteger(id) ? routes[id]?.slice() ?? [] : [],
    depth:id=>Number.isInteger(id) ? routes[id]?.length ?? 0 : 0,
    get error(){return error;},
  };
}
