import { FACTIONS, WORLD_NAMES, DISCOVERIES } from './catalog.js';

export function hash(text) {
  let value = 2166136261;
  for (const ch of String(text)) value = Math.imul(value ^ ch.charCodeAt(0), 16777619);
  return value >>> 0;
}

export function randomSource(seed) {
  let value = hash(seed);
  return () => {
    value = (Math.imul(value, 1664525) + 1013904223) >>> 0;
    return value / 4294967296;
  };
}

export function shuffled(list, random) {
  const copy = list.slice();
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

// Four arms enclose the gate. Each has two viable prospects, an optional
// guarded shortcut, a shared border with each neighbor and a deep frontier.
// Coordinate jitter, mirrored economies and cross-lanes vary by galaxy seed.
const arm = [
  [-670,   0], // home
  [-535,-193], // upper prospect
  [-482, 196], // lower prospect
  [-388, -14], // guarded tide gate
  [-275,-263], // shared border
  [-200,  56], // inner approach
  [-504,-498], // outer bypass
];
export function galaxy(seed) {
  const rng = randomSource(seed);
  const names = shuffled(WORLD_NAMES, rng);
  const events = shuffled(Object.keys(DISCOVERIES), rng);
  const worlds = [], lanes = [];
  const lane = (a,b) => lanes.push([a,b]);
  const common = { owner:-1, home:-1, pop:0, growth:0, project:null, charter:null, event:null, gate:false, works:0, insight:0 };
  for (let i = 0; i < 4; i++) {
    const o = i * 7, n = (o + 7) % 28;
    const oreSlot = rng() < .5 ? 1 : 2;
    const mineral = rng() < .65 ? 1 : 3;
    const research = rng() < .65 ? 2 : 0;
    const trouble = shuffled([3,4,5],rng);
    const anomaly = events[i];
    const bios = [0,oreSlot === 1 ? mineral : research,oreSlot === 2 ? mineral : research,5,trouble[0],trouble[1],Math.floor(rng()*4)];
    for (const [j,pos] of arm.entries()) {
      let [x,y] = pos;
      x += (rng() - .5) * 48;
      y += (rng() - .5) * 48;
      for (let r = 0; r < i; r++) [x,y] = [-y,x];
      const prospect = j === 1 || j === 2, home = !j;
      const type = bios[j];
      worlds.push({
        ...common, id:o+j, name:home ? FACTIONS[i].home : names.pop(), type,
        x:Math.round(x * 1.22), y:Math.round(y),
        home:home ? i : -1, owner:home ? i : -1, pop:home ? 4 : 0,
        ore:home ? 4 : prospect ? (oreSlot === j ? 6 : 2) : (type === 4 ? 7 : 2 + Math.floor(rng() * 4)),
        science:home ? 5 : prospect ? (oreSlot === j ? 2 : 6) : (type === 5 ? 6 : 1 + Math.floor(rng() * 4)),
        harsh:!home && !prospect && (type === 3 || type === 4 || type === 5),
        buildings:home ? ['yard','mine'] : [], gate:j === 3,
        vault:j === 3, event:j === 6 ? anomaly : j === 5 ? events[(i+4)%6] : null,
      });
    }
    for (const [a,b] of [[0,1],[0,2],[0,3],[1,3],[2,3],[1,6],[6,4],[3,5],[4,5]]) lane(o+a,o+b);
    lane(o+5,28);
    lane(o+4,n+2);
    lane(o+6,n+2);
    // The inner or outer crossing provides routes around neutral sentinels.
    if (rng() < .5) lane(o+1,o+4);
    else lane(o+4,n+5);
    if (rng() < .5) lane(o+5,o+2);
    else lane(o+5,(o+21)%28+4);
  }
  worlds.push({ ...common,id:28,x:0,y:0,name:'Asterion',type:5,gate:true,vault:true,buildings:[],ore:7,science:8,harsh:true });
  const seen = new Set();
  return { worlds, lanes:lanes.filter(([a,b])=>{
    const id=Math.min(a,b)*100+Math.max(a,b);
    if (seen.has(id)) return false;
    seen.add(id); return true;
  }) };
}

export const pathsFrom = (s, at) => s.lanes.flatMap(([a,b])=> a === at ? [b] : b === at ? [a] : []);
export const tideOpen = s => (s.turn-1)%6 >= 4;
export const nextTide = s => 4-((s.turn-1)%6);
export const isGate = (w,id) => w.gate || w.personalGate === id;
export function foldPrice(s, a, b, id = 0) {
  if (pathsFrom(s,a).includes(b)) return 0;
  if (a === b || !isGate(s.worlds[a],id) || !isGate(s.worlds[b],id)) return Infinity;
  if (tideOpen(s) || [s.worlds[a],s.worlds[b]].some(w=>w.personalGate === id)) return 0;
  return s.factions[id].tech.includes('slip') ? 10 : Infinity;
}
export function neighbors(s, at, id = 0) {
  const options = pathsFrom(s,at);
  if (!isGate(s.worlds[at],id)) return options;
  for (const w of s.worlds) if (w.id !== at && isGate(w,id) && !options.includes(w.id) && Number.isFinite(foldPrice(s,at,w.id,id))) options.push(w.id);
  return options;
}

// Callback can forbid uncharted or politically closed transit. Returns an
// array excluding the origin and including the destination, or null.
export function path(s, from, to, id = 0, allowed = () => true) {
  const queue = [from], routes = new Map([[from,[]]]);
  for (let i = 0; i < queue.length; i++) {
    const at = queue[i];
    if (at === to) return routes.get(at);
    for (const next of neighbors(s,at,id)) {
      if (routes.has(next) || !allowed(next,next === to)) continue;
      routes.set(next,[...routes.get(at),next]);
      queue.push(next);
    }
  }
  return null;
}
