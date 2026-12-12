// Standalone command challenges. Call initHelm() once before starting a drill.
// Every start reconstructs a real flight record, including its failed ending.
import { HZ } from '../helm/helm.js';
import { ARENAS, setupBattle } from '../../src/battle/scenarios.js';
import { practiceBattle, recordBattle } from '../../src/battle/recording.js';
import { describeBattle } from '../../src/campaign/conflict.js';

export const DRILLS = Object.freeze([
  {
    id:'window', name:'A Narrow Window', arena:'shadow', tick:5*HZ,
    brief:'The convoy has twenty seconds to make the crossing. Four frigates are yours. Two raiders block the way.',
    goal:'Win before the clock reaches 1:25.',
    hint:'The nearest raider just raised Bulwark. Find the ship restoring both sets of shields.',
  },
  {
    id:'folio', name:'The Last Atlas', arena:'breach', tick:4*HZ,
    brief:'Folio carries the last atlas of a drowned coast. Her pilot still has orders to reach the relay.',
    goal:'Win, withdraw Folio and keep all six crews alive.',
    hint:'Folio needs time to turn. Her Menders can work while she withdraws. Give both orders while paused.',
  },
  {
    id:'signal', name:'False Tide', arena:'haven', tick:26*HZ,
    brief:'Both relays are broadcasting a false tide warning. You have four seconds to interrupt it. The channel closes when the last rival ship goes dark.',
    goal:'Win by scoring 52 relay points.',
    hint:'Use fleet abilities for speed and protection. Each wing has its own lane. Advance stops at first contact. Move keeps going.',
  },
].map(Object.freeze));

// Starting hulls use the ordinary class stats. Only Folio starts damaged.
// Blue groups follow the same roster order that Practice here restores.
const setups = {
  window: {
    seed:914,
    blue:[
      ['Finch','frigate',330,670], ['Wren','frigate',380,753],
      ['Swift','frigate',375,828], ['Tern','frigate',342,910],
    ],
    red:[['Bastion','cruiser',950,761], ['Loom','carrier',1090,840]],
    open:sim=>sim.order([0,1,2,3],'move',{x:700,y:793}),
  },
  folio: {
    seed:220,
    blue:[
      ['Folio','colony',335,500,72], ['Reed','frigate',100,468], ['Rush','frigate',96,560],
      ['Basalt','cruiser',82,410], ['Cove','carrier',68,655], ['Granite','cruiser',91,762],
    ],
    red:[
      ['Ink','frigate',1280,480], ['Seal','frigate',1310,560],
      ['Blackcap','cruiser',1390,415], ['Nib','scout',1400,610],
    ],
    open:sim=>sim.order(0,'move',sim.points[0]),
  },
  signal: {
    seed:317,
    blue:[
      ['Spray','scout',96,135], ['Lantern','carrier',100,238], ['Keel','cruiser',120,332],
      ['Anchor','cruiser',120,668], ['Beacon','carrier',100,752], ['Foam','scout',96,861],
    ],
    red:[
      ['Flood','carrier',805,230], ['Ebb','carrier',798,764],
      ['North','cruiser',890,282], ['South','cruiser',915,699],
    ],
    open:sim=>sim.order([0,1,2,3,4,5],'hold'),
  },
};
const enemy = 2;
function team(ships,side) {
  return ships.map(([name,type,x,y,hp],i)=>({
    name,type,x,y,hp,side,squad:Math.floor(i/3),heading:side?Math.PI:0,owner:side?enemy:0,
  }));
}

function findDrill(id) {
  const drill=DRILLS.find(d=>d.id===id);
  if (!drill) throw new RangeError('Unknown drill');
  return drill;
}

export function drillRecord(id) {
  const {name,arena}=findDrill(id);
  const {seed,blue,red,open}=setups[id];
  const config=setupBattle({name,arena,enemy,seed,blue:[],red:[],
    ships:[...team(blue,0),...team(red,1)]});
  const sim=recordBattle(config);
  open(sim);
  // Keep inherited orders through the natural finish. resolve() would
  // hand the fleet back to Auto, replacing the very decisions under review.
  sim.step(sim.duration);
  return describeBattle(config,sim);
}

export function startDrill(id) {
  const drill=findDrill(id);
  const original=drillRecord(id);
  return {drill,original,...practiceBattle(original,drill.tick)};
}

// Grade outcomes only. The player can discover a different set of orders.
export function gradeDrill(id,result) {
  const drill=findDrill(id);
  if (result?.name!==drill.name || !result.reason || (result.replay && result.replay.seed!==setups[id].seed))
    throw new Error('Expected a completed battle from this drill.');
  const won=result.winner===0;
  if (id==='signal') {
    const passed=won && result.reason==='control';
    const detail=passed?'The harbor heard your warning.':won?
      'The last rival ship went dark before the warning reached the harbor.':
      'The false warning stands. Contest both relays before the rival score reaches 52.';
    return {passed,detail};
  }
  if (id==='window') {
    const left=ARENAS[drill.arena].duration-result.seconds;
    const clock=Math.floor(left/60)+':'+String(left%60).padStart(2,'0');
    return {passed:won && left>85,detail:won?
      'Lane cleared at '+clock+'. The crossing closed at 1:25.':'The convoy could not cross.'};
  }
  const crews=result.ships.filter(u=>!u.side && u.hp>0).length;
  const folio=result.ships[0];
  const safe=folio.escaped && folio.hp>0;
  const status=safe?'Folio escaped with '+folio.hp+' hull.':folio.hp?'Folio stayed in the battle.':'Folio was lost.';
  return {passed:won && safe && crews===6,detail:status+' '+crews+'/6 crews survived.'+
    (won?'':' Your fleet still needs to win.')};
}
