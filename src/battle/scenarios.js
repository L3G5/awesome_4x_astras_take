import { SHIP_NAMES, SHIPS, FACTIONS } from '../campaign/catalog.js';
import { hash } from '../campaign/atlas.js';

const obstacle = ([x,y,r]) => ({ x,y,r });
export const ARENAS = {
  breach: {
    name:'The breach', biome:0, goal:42, duration:100,
    points:[[800,500,140]],
    rocks:[[510,318,53],[585,257,28],[1090,682,53],[1015,743,28],[946,223,40],[654,777,40]],
    objective:'Hold the central relay or defeat the opposition.',
  },
  forks: {
    name:'Three currents', biome:5, goal:70, duration:130,
    points:[[685,159,100],[800,500,103],[915,841,100]],
    rocks:[[593,440,56],[1007,560,56],[783,300,31],[817,700,31],[479,720,36],[1121,280,36]],
    objective:'Spread out to score at three separate relays.',
  },
  shadow: {
    name:'Drift belt', biome:1, goal:0, duration:110,
    points:[],
    rocks:[[426,199,29],[486,278,63],[954,134,58],[870,217,32],[600,598,46],[708,636,41],[705,405,82],[884,561,88],[1050,427,39],[1114,722,63],[1168,807,35],[646,866,58]],
    objective:'Use the asteroids for cover. Destroy the opposing fleet.',
  },
  haven: {
    name:'Cold harbor', biome:3, goal:52, duration:120,
    points:[[800,244,135],[800,756,135]],
    rocks:[[800,500,107],[626,485,38],[974,515,38],[497,830,34],[1103,170,34]],
    objective:'Choose between a direct rush and a split formation.',
  },
};
export const SKIRMISHES = {
  first: { name:'First contact', arena:'breach', enemy:4, difficulty:'Training',
    desc:'Take a larger fleet through a narrow breach. Practice splitting a scout from the line.',
    blue:['frigate','scout','cruiser','frigate','scout'],red:['scout','frigate','frigate','scout'] },
  divide: { name:'Split horizon', arena:'forks', enemy:1, difficulty:'Even',
    desc:'Match the Veyr fleet ship for ship. Capture a flank before they bring the center to bear.',
    blue:['scout','frigate','carrier','cruiser','frigate','scout'],red:['scout','frigate','cruiser','carrier','frigate','scout'] },
  duel: { name:'Local duel', arena:'forks', enemy:1, difficulty:'Two players · One device', duel:true,
    desc:'Pass the screen between players to plan in secret. Both fleets fight for ten seconds at a time. Play in one sitting.',
    blue:['scout','frigate','cruiser','frigate','scout'],red:['scout','frigate','cruiser','frigate','scout'] },
  siege: { name:'Blackout', arena:'shadow', enemy:2, difficulty:'Hard',
    desc:'A Khar line stands between you and open space. Break sight behind cover and isolate their cruisers.',
    blue:['frigate','frigate','cruiser','carrier','cruiser','frigate','frigate'],red:['scout','frigate','cruiser','cruiser','cruiser','frigate','frigate','scout'] },
  passage: { name:'Winter crossing', arena:'haven', enemy:3, difficulty:'Large',
    desc:'Two relay stations, a wall of ice, and a dozen ships under your command. Keep your wings in reach of support.',
    blue:['scout','frigate','carrier','cruiser','frigate','scout','scout','frigate','cruiser','carrier','frigate','scout'],
    red:['scout','frigate','cruiser','frigate','carrier','frigate','scout','cruiser','cruiser','frigate','frigate','scout'] },
};
export const SQUAD_NAMES = ['Alpha','Bravo','Charlie','Delta','Echo','Foxtrot'];

export function deploy(units, side) {
  const rows = Math.min(units.length,9);
  return units.map((unit,i)=>{
    const file = Math.floor(i/rows);
    const count = Math.min(rows,units.length-file*rows);
    const offset = i%rows - (count-1)/2;
    const x = Math.max(50, 276 - file*85 - Math.abs(offset)*(units.length>9 ? 9 : 20));
    return { ...unit,side,x:side ? 1600-x : x,y:500+offset*Math.min(132,770/Math.max(1,count-1)),
      heading:side ? Math.PI : 0,squad:unit.squad ?? Math.floor(i / (units.length > 8 ? 4 : 3)) };
  });
}

export function setupBattle({ blue, red, name, arena, seed, enemy, biome, desc, campaign, ...extra }) {
  const field = ARENAS[arena];
  return {
    arena,name,enemy,desc,biome:biome ?? field.biome,objective:field.objective,
    duration:field.duration,goal:field.goal,seed,ai:[true,true],campaign:!!campaign,
    ships:[...deploy(blue,0),...deploy(red,1)],
    rocks:field.rocks.map(obstacle),points:field.points.map(obstacle),...extra,
  };
}

export function skirmish(key = 'first', custom = {}) {
  const spec = key === 'custom' ? custom : SKIRMISHES[key];
  const team = (kinds,side)=>kinds.map((type,i)=>({
    name:side ? `${SHIPS[type].design} ${i+1}` : SHIP_NAMES[i],
    owner:side ? spec.enemy : 0,type,
  }));
  return setupBattle({ ...spec, name:spec.name || 'Custom battle',
    blue:team(spec.blue,0),red:team(spec.red,1),seed:hash('battle:'+key+':'+JSON.stringify(spec)) });
}

export function sideName(battle,side) {
  const owner = side ? battle.enemy : 0;
  return battle.ships.some(u=>u.side === side && u.owner !== owner) ? 'Coalition' : FACTIONS[owner].short;
}

export function ordersText(config) {
  return config.goal ? `Each held relay earns 1 point per second. Reach ${config.goal} points or eliminate the opposing fleet. At timeout, score wins, then surviving hull percentage.` :
    'Eliminate the opposing fleet. At timeout, the fleet with the higher surviving hull percentage wins.';
}
