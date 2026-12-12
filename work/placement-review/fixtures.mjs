import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {ARENAS, SKIRMISHES, skirmish} from '../../src/battle/scenarios.js';
import {FORMATIONS, HZ} from '../helm/helm.js';

export {ARENAS, FORMATIONS, HZ, SKIRMISHES, skirmish};
export const hash=data=>createHash('sha256').update(data).digest('hex');
export const builds={};
for (const version of ['base','local','shift']) {
  const adapter=await import('../helm/helm.js?placement='+version);
  const wasm=readFileSync(new URL('./scratch/'+version+'/helm.wasm',import.meta.url));
  await adapter.initHelm(wasm);
  builds[version]={make:adapter.createBattleSync,hash:hash(wasm),bytes:wasm.length};
}

export const sizes={
  3:['scout','frigate','cruiser'],
  6:SKIRMISHES.divide.blue,
  12:SKIRMISHES.passage.blue,
  18:[...SKIRMISHES.divide.blue,...Array(12).fill('frigate')],
  heavy:Array(18).fill('cruiser'),
  24:Array(24).fill('cruiser'),
  48:Array(4).fill(SKIRMISHES.passage.blue).flat(),
  72:Array(72).fill('cruiser'),
  107:Array(107).fill('cruiser'),
};

export function config(arena,n,red=null) {
  const cfg=skirmish('custom',{blue:sizes[n],red:red??['colony'],enemy:2,arena});
  if (!red) {
    // Standard deployment with one stationary harmless opponent to keep
    // the clock running for controlled courses, even after relay captures.
    Object.assign(cfg,{ai:[true,false],goal:0,duration:100});
    Object.assign(cfg.ships.at(-1),{x:1570,y:962,speed:0,damage:0,hp:1e5});
  }
  return cfg;
}

export function fixture(version,arena,n,red) {
  const sim=builds[version].make(config(arena,n,red));
  const team=sim.ships.filter(u=>!u.side),ids=team.map(u=>u.id);
  return {sim,team,ids};
}

export const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
export const off=u=>Math.hypot(u.x-u.tx,u.y-u.ty);
export const round=x=>Math.round(x*10)/10;

export function check(sim,slots) {
  let hull=Infinity,rock=Infinity,border=Infinity;
  for (const [i,u] of slots.entries()) {
    const r=sim.ships[u.id].r;
    border=Math.min(border,u.x-r,u.y-r,1600-u.x-r,1000-u.y-r);
    for (const b of sim.rocks) rock=Math.min(rock,distance(u,b)-r-b.r);
    for (let j=0;j<i;j++) {
      const v=slots[j];
      hull=Math.min(hull,distance(u,v)-r-sim.ships[v.id].r);
    }
  }
  return {hull,rock,border,ok:slots.length>0 && hull>0 && rock>=-.001 && border>=-.001};
}

// Matching fixtures from the maneuver review. Center taps in Cold harbor
// deliberately land in its largest rock.
export function* targets(set,arena) {
  const {points,rocks}=ARENAS[arena];
  let pointsToTry;
  if (set==='original') pointsToTry=[[1360,500],[800,500],...(arena==='haven'?[[800,244]]:[])];
  if (set==='relay') pointsToTry=points.flatMap(([x,y])=>[[x,y],[x-55,y],[x+55,y],[x,y-55],[x,y+55]]);
  if (set==='edge') pointsToTry=[
    [0,0],[5,20,Math.PI/4],[0,990],[1595,5],[1599,999,-Math.PI/4],
    [0,500],[1600,500],[800,10],[800,990],[650,990],[1150,18],
  ];
  if (set==='terrain') pointsToTry=rocks.flatMap(([x,y,r])=>[
    [x,y],[x-r-35,y],[x+r+35,y],[x,y-r-35],[x,y+r+35],
  ]);
  if (set==='scale') pointsToTry=[[800,500],[1360,500],[0,0],[1599,999,.78],[800,15,1.57],[660,970,-.43]];
  if (set==='angles') pointsToTry=[0,Math.PI/8,Math.PI/4,Math.PI*3/8,Math.PI/2].flatMap(heading=>
    [[0,0],[800,500],[1200,700],[700,850],[120,970]].map(([x,y])=>[x,y,heading]));
  for (const [x,y,heading] of pointsToTry) for (const formation of FORMATIONS)
    yield {x,y,heading,formation};
}
