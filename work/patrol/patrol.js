// A patrol is a small value held by its own screen. No campaign or save access.
import { TYPES } from '../helm/helm.js';
import { hash } from '../../src/campaign/atlas.js';
import { setupBattle } from '../../src/battle/scenarios.js';

export const DEFAULT_SEED = 'Bell-17';
const enemy = 4;
const legs = {
  bell: {
    arena:'breach', name:'A bell in the static',
    story:'The ferry Little June vanished at last tide. Someone is ringing her brass bell into a relay microphone. Break through the Wardens and get a bearing.',
    red:['scout','frigate','frigate','frigate','scout'],
  },
  yard: {
    arena:'haven', name:'Pilgrim Yard',
    story:'The dockmaster kept a berth open for Little June. Now she needs both harbor relays to find the ferry in the ice.',
    red:['scout','frigate','frigate','carrier','scout'],
  },
  escort: {
    arena:'shadow', name:'Through the shoals',
    story:'“My father cast that bell. I know its note.” Captain Ivo brings the frigate Rook. Clear a path through the Warden patrol among the rocks.',
    red:['scout','frigate','frigate','frigate','scout','frigate'],
  },
  home: {
    arena:'forks', name:'Bring her home',
    story:'Little June is running on one engine. Secure the crossing at Three currents so her pilot can bring the passengers through.',
    red:['scout','frigate','cruiser','frigate','scout'],
  },
};

function crew(uid,type,name) {
  const { maxHp, maxShield } = TYPES[type];
  return { uid,type,name,maxHp,hp:maxHp,maxShield,kills:0,sorties:0,scars:0,rank:0,escaped:false,lostAt:null };
}
const afloat = ship=>ship.hp>0;
function ready(run,key) {
  const {name,arena,story}=legs[key];
  return { ...run,key,name,arena,story,phase:'ready',outcome:null,choices:[] };
}

export function newPatrol(seed=DEFAULT_SEED) {
  return ready({
    title:'The Bell Run', seed:String(seed),leg:1,route:null,reports:[],
    ships:[
      crew(1,'scout','Kite'), crew(2,'frigate','Tidemark'), crew(3,'cruiser','Old Salt'),
      crew(4,'carrier','Sextant'), crew(5,'frigate','Sandpiper'), crew(6,'scout','Pip'),
    ],
  },'bell');
}

export function patrolBattle(run) {
  if (run.phase!=='ready') throw new Error('Finish the current patrol decision first.');
  const blue=run.ships.filter(afloat).map(u=>({
    uid:u.uid,owner:0,fleet:1,type:u.type,name:u.name,hp:u.hp,maxHp:u.maxHp,
    maxShield:u.maxShield,rank:u.rank,damage:TYPES[u.type].damage*(1+.06*u.rank),
  }));
  const red=legs[run.key].red.map((type,i)=>({uid:101+i,owner:enemy,fleet:2,type,name:'Warden '+(i+1)}));
  return setupBattle({ name:run.name,arena:run.arena,desc:run.story,patrol:true,enemy,
    blue,red,seed:hash(run.seed+'/'+run.arena) });
}

const repairs=(ships,amount)=>ships.reduce((n,u)=>n+Math.min(u.maxHp-u.hp,amount),0);
function options(leg,ships) {
  if (leg===1) return [
    {id:'yard',name:'Dock at Pilgrim Yard',arena:'haven',
      detail:'Safer route · Restore up to 70 hull per ship ('+repairs(ships,70)+' total). Contest two harbor relays.'},
    {id:'escort',name:'Answer the volunteer',arena:'shadow',
      detail:'Riskier route · The frigate Rook joins. Skip repairs and face six Wardens in the Drift belt.'},
  ];
  return [
    {id:'refit',name:'Refit the survivors',arena:'forks',
      detail:'Restore up to 95 hull per ship ('+repairs(ships,95)+' total). Each ship gains 35 maximum shields.'},
    {id:'pilots',name:'Call the river pilots',arena:'forks',
      detail:'Two fresh scouts, Mica and Flint, join the crossing. Your crews skip repairs.'},
  ];
}

function storyAfter(run,outcome,ships) {
  if (outcome==='draw') return 'Neither fleet secured the passage. The last bell fades as the tide turns. The rescue must wait.';
  if (outcome==='defeat') return ships.some(afloat)
    ? 'The Wardens held the route. The surviving crews turn back with a recording of the bell for the next patrol.'
    : 'The Wardens silenced the patrol. At Pilgrim Yard the dockmaster keeps listening for Little June.';
  if (run.leg===1) return 'A voice cuts through the ringing. “Twenty-three aboard. One engine. We have one tide left.” Two crews offer a way through.';
  if (run.leg===2) {
    const trace=run.route==='yard'
      ? 'A thin green line appears on the dockmaster’s chart. Little June is moving.'
      : ships.find(u=>u.uid===7)?.hp
        ? 'Ivo picks out a second note under the bell. It is the ferry’s engine, turning over at last.'
        : 'In Rook’s last transmission you hear a second note under the bell. Little June’s engine is running.';
    return trace+' There is time for one stop before the crossing.';
  }
  const home=run.route==='yard' ? 'Little June slips into the berth the dockmaster kept for her.'
    : ships.find(u=>u.uid===7)?.hp ? 'Rook leads Little June into port. Ivo answers the bell with three short blasts.'
    : 'Little June carries Rook’s colors into port. The dockmaster rings the bell for Ivo.';
  const lost=ships.filter(u=>!u.hp).map(u=>u.name);
  const roll=lost.length<2 ? lost[0] : lost.slice(0,-1).join(', ')+' and '+lost.at(-1);
  return home+' All twenty-three aboard are safe. '+(lost.length
    ? 'The harbor falls silent for '+roll+'.'
    : 'Every ship in the patrol makes it home.');
}

// Pass the unmodified describeBattle(config,sim) result. A replay is optional.
export function afterFight(run,result) {
  const config=patrolBattle(run);
  if (![-1,0,1].includes(result?.winner) || result.name!==config.name || result.enemy!==enemy ||
      (result.replay && result.replay.seed!==config.seed) || !Array.isArray(result.ships) ||
      result.ships.length!==config.ships.length ||
      config.ships.some((u,i)=>{
        const r=result.ships[i], max=TYPES[u.type].maxHp;
        return !r || r.uid!==u.uid || r.side!==u.side || r.type!==u.type || r.before!==(u.hp??max) ||
          !Number.isInteger(r.hp) || r.hp<0 || r.hp>max || !Number.isInteger(r.kills) || r.kills<0;
      })) throw new Error('This battle does not match the current patrol.');
  const outcome = result.winner===0 ? 'victory' : result.winner===1 ? 'defeat' : 'draw';
  const phase = outcome!=='victory' ? 'lost' : run.leg===3 ? 'won' : 'choice';
  const ships=run.ships.map(u=>{
    if (!u.hp) return u;
    const end=result.ships.find(r=>r.uid===u.uid);
    const earned=outcome==='victory' && end.hp>0 && !end.escaped && end.damage>0;
    return {...u,hp:end.hp,kills:u.kills+end.kills,sorties:u.sorties+1,escaped:end.escaped,
      scars:u.scars+Number(end.hp<end.before),rank:Math.min(2,u.rank+Number(earned)),
      lostAt:end.hp ? null:run.leg};
  });
  return {...run,phase,outcome,ships,story:storyAfter(run,outcome,ships),
    choices:phase==='choice'?options(run.leg,ships.filter(afloat)):[],
    reports:[...run.reports,structuredClone(result)]};
}

export function choose(run,id) {
  if (run.phase!=='choice' || !run.choices.some(c=>c.id===id)) throw new Error('Unavailable patrol choice.');
  const ships=run.ships.map(u=>{
    if (!u.hp) return u;
    const amount=id==='yard'?70:id==='refit'?95:0;
    return {...u,hp:Math.min(u.hp+amount,u.maxHp),maxShield:u.maxShield+(id==='refit'?35:0)};
  });
  if (id==='escort') ships.push(crew(7,'frigate','Rook'));
  if (id==='pilots') ships.push(crew(8,'scout','Mica'),crew(9,'scout','Flint'));
  return ready({...run,ships,leg:run.leg+1,route:run.route??id},run.leg===1?id:'home');
}
