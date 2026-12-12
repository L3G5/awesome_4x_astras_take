import test from 'node:test';
import assert from 'node:assert/strict';
import { initHelm, createBattleSync, TYPES, HZ } from '../helm/helm.js';
import { recordBattle, playback, playableTape } from '../../src/battle/recording.js';
import { createCampaign } from '../../src/campaign/state.js';
import { describeBattle } from '../../src/campaign/conflict.js';
import { newPatrol, patrolBattle, afterFight, choose, DEFAULT_SEED } from './patrol.js';
import { fly } from './plans.mjs';

await initHelm();
const freeze=value=>{
  if (value && typeof value==='object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    Object.values(value).forEach(freeze);
  }
  return value;
};
const live=run=>run.ships.filter(u=>u.hp>0);
function play(run,plan='delegate'){
  const cfg=patrolBattle(freeze(run));
  assert.equal(cfg.campaign,false);
  assert.equal(cfg.patrol,true);
  const result=fly(freeze(cfg),plan);
  return afterFight(run,freeze(result));
}
function replay(r){
  assert(playableTape(r));
  const p=playback(JSON.parse(JSON.stringify(r)));
  p.seek(p.ticks);
  p.seek(Math.floor(p.ticks/3));
  p.seek(p.ticks);
  assert.equal(p.sim.winner,r.winner);
  assert.equal(p.sim.reason,r.reason);
  assert.deepEqual(p.sim.score.map(Math.floor),r.score);
  assert.deepEqual(p.sim.ships.map(u=>[u.owner,Math.ceil(Math.max(0,u.hp)),u.kills,u.escaped,Math.round(u.dealt)]),
    r.ships.map(u=>[u.owner,u.hp,u.kills,u.escaped,u.damage]));
}

test('A fresh patrol is deterministic and independent of the active campaign',()=>{
  const campaign=freeze(createCampaign({seed:'Old harbor',leader:2}));
  const original=JSON.stringify(campaign);
  const a=newPatrol(), b=newPatrol(DEFAULT_SEED);
  assert.deepEqual(a,b);
  assert.notEqual(a.ships,b.ships);
  assert.deepEqual(patrolBattle(a),patrolBattle(b));
  const board=patrolBattle(a);
  board.ships[0].hp=1;
  board.points[0].x=0;
  assert.deepEqual(patrolBattle(a),patrolBattle(b));
  play(a);
  assert.equal(JSON.stringify(campaign),original);
});

test('Lost ships never repair and reinforcements have their own IDs',()=>{
  const first=play(newPatrol());
  assert.equal(first.phase,'choice');
  const lost=first.ships.find(u=>!u.hp);
  assert(lost&&lost.lostAt===1);
  const yard=choose(freeze(first),'yard');
  const escort=choose(first,'escort');
  assert.equal(escort.ships.at(-1).name,'Rook');
  for(const ship of yard.ships){
    const old=first.ships.find(u=>u.uid===ship.uid);
    assert.equal(ship.hp,old.hp?Math.min(ship.maxHp,old.hp+70):0);
    assert.equal(ship.scars,Number(old.hp<ship.maxHp));
    assert.equal(ship.scars,old.scars);
    assert.equal(ship.sorties,1);
    assert.equal(ship.kills,first.reports[0].ships.find(u=>u.uid===ship.uid).kills);
  }
  assert.equal(escort.ships.find(u=>u.uid===lost.uid).hp,0);
  assert(!patrolBattle(escort).ships.some(u=>u.uid===lost.uid));
  assert.notEqual(patrolBattle(escort).arena,patrolBattle(yard).arena);
  assert.deepEqual(escort.ships.slice(0,-1),first.ships);
  const second=play(yard);
  const refit=choose(freeze(second),'refit'),pilots=choose(second,'pilots');
  for(const u of live(second)){
    const repaired=refit.ships.find(v=>u.uid===v.uid);
    assert.equal(repaired.hp,Math.min(u.maxHp,u.hp+95));
    assert.equal(repaired.maxShield,u.maxShield+35);
    assert.equal(repaired.scars,u.scars);
    const next=patrolBattle(refit).ships.find(v=>u.uid===v.uid);
    assert.equal(next.damage,TYPES[u.type].damage*(1+.06*u.rank));
  }
  assert.deepEqual(pilots.ships.slice(-2).map(u=>[u.name,u.sorties,u.rank]),[['Mica',0,0],['Flint',0,0]]);
  assert.equal(pilots.ships.length,new Set(pilots.ships.map(u=>u.uid)).size);
  assert(!patrolBattle(refit).ships.some(u=>u.uid===lost.uid));
});

test('An escaping scout returns with its crew, without gaining a combat rank',()=>{
  const run=newPatrol(), config=patrolBattle(run);
  const sim=recordBattle(config);
  assert.equal(sim.order([0],'retreat'),1);
  sim.resolve();
  const end=afterFight(run,describeBattle(config,sim));
  assert.equal(end.outcome,'victory');
  const kite=end.ships[0];
  assert(kite.escaped&&kite.hp>0&&kite.rank===0);
  assert.equal(patrolBattle(choose(end,'escort')).ships.find(u=>u.uid===kite.uid).hp,kite.hp);
  replay(end.reports[0]);
});

test('Withdrawal, defeat and a tied battle keep distinct debriefs',()=>{
  const run=newPatrol(), config=patrolBattle(run);
  const lost=play(run,'retreat');
  assert.equal(lost.phase,'lost');
  assert.equal(lost.outcome,'defeat');
  assert.equal(lost.reports[0].reason,'withdrawal');
  assert(live(lost).every(u=>u.escaped));
  // A one-tick time limit exercises a real engine draw with both fleets intact.
  // This boundary fixture is intentionally excluded from the balance sample.
  const sim=createBattleSync({...config,duration:1/HZ});
  sim.resolve();
  const draw=afterFight(run,describeBattle(config,sim));
  assert.equal(draw.outcome,'draw');
  assert.equal(draw.phase,'lost');
  assert.equal(draw.reports[0].replay,null);
  assert.notEqual(lost.story,draw.story);
  for(const state of [lost,draw]) {
    assert.deepEqual(state.choices,[]);
    assert.throws(()=>choose(state,'yard'));
    assert.throws(()=>patrolBattle(state));
  }
});

test('A stale or incorrect result cannot overwrite a different patrol or leg',()=>{
  const run=newPatrol(), result=fly(patrolBattle(run));
  const completed=afterFight(run,result);
  const remembered=structuredClone(completed);
  assert.throws(()=>choose(run,'pilots'));
  assert.throws(()=>afterFight(completed,result));
  assert.throws(()=>afterFight(choose(completed,'yard'),result));
  assert.throws(()=>afterFight(newPatrol('another'),result));
  assert.throws(()=>afterFight(run,{...result,winner:null}));
  assert.throws(()=>afterFight(run,{...result,ships:[]}));
  result.ships[0].hp=0;
  assert.throws(()=>afterFight(run,{...result,ships:[...result.ships].reverse()}));
  assert.deepEqual(completed,remembered);
});

test('The four recommended routes can all finish and their recordings rewind exactly',()=>{
  for(const [path,choice,plans] of [
    ['yard','pilots',['delegate','delegate','delegate']],
    ['yard','refit',['line','line','line']],
    ['escort','refit',['line','line','line']],
    ['escort','pilots',['line','line','wings']],
  ]) {
    const first=play(newPatrol(),plans[0]);
    const second=play(choose(first,path),plans[1]);
    const last=play(choose(second,choice),plans[2]);
    assert.equal(last.phase,'won');
    assert.equal(last.outcome,'victory');
    assert.equal(last.leg,3);
    assert.equal(last.reports.length,3);
    assert.equal(last.route,path);
    assert.deepEqual(last.choices,[]);
    for(const ship of last.ships){
      const reports=last.reports.flatMap(r=>r.ships.filter(u=>u.uid===ship.uid));
      assert.equal(ship.sorties,reports.length);
      assert.equal(ship.kills,reports.reduce((n,r)=>n+r.kills,0));
      assert.equal(ship.scars,reports.filter(r=>r.hp<r.before).length);
      assert.equal(ship.hp,reports.at(-1).hp);
    }
    assert.throws(()=>choose(last,'refit'));
    assert.throws(()=>patrolBattle(last));
    last.reports.forEach(replay);
    assert.deepEqual(last,JSON.parse(JSON.stringify(last)));
  }
});

test('One surviving roster can win with either preparation under different orders',()=>{
  const opening=play(newPatrol(),'line');
  const branch=play(choose(opening,'escort'),'line');
  const refit=choose(branch,'refit'),pilots=choose(branch,'pilots');
  assert.deepEqual([play(refit,'line').outcome,play(pilots,'line').outcome],['victory','defeat']);
  assert.deepEqual([play(refit,'wings').outcome,play(pilots,'wings').outcome],['defeat','victory']);
});
