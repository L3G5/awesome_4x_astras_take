import { PLAYER } from '../../src/campaign/catalog.js';
import { pathsFrom } from '../../src/campaign/atlas.js';
import { fleetOf, flight, known, relation, sensor, settleReason, surveyed } from '../../src/campaign/state.js';

// Match the chart. An unseen fleet must never alter a preview.
function contacts(s) {
  const visible = [];
  for (const other of s.factions) {
    if (other.id !== PLAYER && relation(s, PLAYER, other.id).met) visible.push('faction/' + other.id);
  }
  for (const f of s.fleets) {
    if (f.owner !== PLAYER && known(s, f.at) && (s.worlds[f.at].vault || sensor(s, f.at))) visible.push('fleet/' + f.id);
  }
  return visible;
}

// Only a plotted destination can be continued. via is an upper bound for this turn.
// A later lane can come into sensor range on approach. Check it live before jumping.
export function previewTravel(s, id, reserve = 1) {
  const f = fleetOf(s, id), player = s.factions[PLAYER];
  const via = [], plan = { fleet:id, turn:s.turn, orders:player.orders, via, reserve };
  const stop = reason => ({ ...plan, reason, left:plan.orders - via.length });
  if (s.phase !== 'player' || s.acting !== PLAYER || player.eliminated || s.pending || s.report || s.victory)
    return stop('Finish the current phase first');
  if (f?.owner !== PLAYER || f.destination == null) return stop('No plotted course');
  if (!Number.isSafeInteger(reserve) || reserve < 1) return stop('Reserve at least one order');
  Object.assign(plan, { from:f.at, destination:f.destination, moves:f.moves, contacts:contacts(s) });
  const ark = f.ships.some(u => u.type === 'colony');
  let at = f.at;
  while (true) {
    const w = s.worlds[at];
    if (w.owner <= PLAYER && surveyed(s, at) && w.event) return stop('Signal here');
    if (ark && !settleReason(s, w)) return stop('Settlement available');
    if (at === f.destination) return stop('Destination reached');
    if (via.length >= f.moves) return stop('No jumps left');
    if (plan.orders - via.length <= reserve) return stop('Orders reserved');
    // Keep the actual sensor map fixed. Forecasting a move by relocating a
    // fleet on a cloned map would reveal ships before the player gets there.
    const step = flight(s, { ...f, at }, f.destination);
    if (step.reason) return stop(step.reason);
    if (step.threat) return stop('Hostile forces ahead');
    if (step.cost) return stop('Paid fold ahead');
    if (!surveyed(s, step.next)) return stop('Unsurveyed system ahead');
    if (!step.seen) {
      if (!via.length || !pathsFrom(s, at).includes(step.next)) return stop('Beyond sensor range');
      plan.scanFrom ??= via.length;
    }
    at = step.next;
    via.push(at);
  }
}

// Request exactly one ordinary jump at a time. Call again after applying it.
// A caller must redraw on any new decision and discard the plan at turn end.
export function travelStep(s, plan, index) {
  const to = plan.via[index];
  if (to == null) return { reason:plan.reason };
  const f = fleetOf(s, plan.fleet);
  if (s.turn !== plan.turn || s.factions[PLAYER].orders !== plan.orders - index ||
      f?.at !== (index ? plan.via[index - 1] : plan.from) ||
      f.destination !== plan.destination || f.moves !== plan.moves - index) return { reason:'Course changed' };
  const now = previewTravel(s, f.id, plan.reserve);
  if (now.contacts?.some(c => !plan.contacts.includes(c))) return { reason:'New contact' };
  if (now.via[0] !== to) return { reason:now.via.length ? 'Course changed' : now.reason };
  return { action:{ type:'jump', fleet:f.id, world:plan.destination }, to };
}
