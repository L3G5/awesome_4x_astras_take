import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createBattleSync, initHelm } from '../work/helm/helm.js';
import { assertCampaign } from '../work/saves/check.js';
import { createCampaign, availableRank, flight, fleetOf, makeFleet, maxMoves, navy, stats, relation, forecast } from '../src/campaign/state.js';
import { perform } from '../src/campaign/actions.js';
import { autoConflict, encounter, settleConflict } from '../src/campaign/conflict.js';
import { dismissReport, endTurn, victoryCheck } from '../src/campaign/turns.js';
import { foldPrice, path, tideOpen } from '../src/campaign/atlas.js';
import { recordBattle } from '../src/battle/recording.js';
import { SKIRMISHES, skirmish } from '../src/battle/scenarios.js';

await initHelm();
const act = (s,action)=>{
  const result = perform(s,action);
  assert.ok(result.ok,result.message);
  return result;
};
test('every admiral starts with two viable, economically distinct choices and an optional battle',()=>{
  for(let i=0;i<96;i++) {
    const s = createCampaign({seed:'START-'+i,leader:i%3});
    assertCampaign(s);
    assert.equal(s.worlds.length,29);
    const [first,ark] = navy(s);
    for(const id of [1,2]) {
      assert.equal(flight(s,ark,id).reason,'');
      assert.equal(s.worlds[id].harsh,false);
      const copy = structuredClone(s);
      act(copy,{type:'jump',fleet:ark.id,world:id});
      act(copy,{type:'settle',fleet:ark.id,charter:'industry'});
      assert.equal(stats(copy).colonies,2);
      assert.equal(copy.factions[0].orders,2);
      assert.ok(!fleetOf(copy,ark.id));
    }
    assert.notEqual(s.worlds[1].ore,s.worlds[2].ore);
    assert.ok(flight(s,first,3).threat);
  }
});

test('four orders can found a colony, build a lab and recover a Warden cache with persistent survivors',()=>{
  const s = createCampaign();
  act(s,{type:'research',key:'physics'});
  act(s,{type:'jump',fleet:2,world:1});
  act(s,{type:'settle',fleet:2,charter:'learning'});
  act(s,{type:'build',world:0,key:'lab'});
  const ships = fleetOf(s,1).ships.map(ship=>ship.uid);
  const credits = s.factions[0].credits;
  assert.ok(act(s,{type:'jump',fleet:1,world:3}).fight);
  assert.ok(!perform(s,{type:'jump',fleet:3,world:2}).ok);
  assert.equal(endTurn(s),false);
  const result=autoConflict(s);
  assert.ok(result.ourVictory);
  assert.equal(s.worlds[3].vault,false);
  assert.equal(s.factions[0].credits,credits+30);
  assert.equal(s.factions[0].orders,0);
  assert.ok(availableRank(s));
  for (const survivor of fleetOf(s,1).ships) {
    assert.ok(ships.includes(survivor.uid));
    assert.equal(survivor.hp,result.ships.find(u=>u.uid===survivor.uid).hp);
    assert.equal(survivor.veterancy,1);
  }
  assert.equal(endTurn(s),false);
  dismissReport(s);
  act(s,{type:'rank',key:'medic'});
  assert.equal(endTurn(s),true);
  assert.equal(s.turn,2);
  assert.ok(s.factions[0].science>0);
  assertCampaign(s);
});

test('delegation agrees with an uninterrupted battle and fleet bookkeeping cannot multiply defenders',()=>{
  const s = createCampaign();
  act(s,{type:'jump',fleet:1,world:3});
  const manual = structuredClone(s);
  const split = createCampaign();
  const guard = split.fleets.find(f=>f.at===3);
  makeFleet(split,guard.owner,3,guard.ships.splice(1));
  act(split,{type:'jump',fleet:1,world:3});
  const config = encounter(manual);
  const combat = recordBattle(config);
  combat.step(combat.duration);
  settleConflict(manual,config,combat);
  autoConflict(s);
  autoConflict(split);
  assert.deepEqual({...manual.report, delegated:true},s.report);
  const results = save=>save.report.ships.map(({uid,hp,kills,damage})=>({uid,hp,kills,damage}));
  assert.deepEqual(results(split),results(s));
  assert.ok(split.battles.length===1);
});

test('regrouping fleets preserves identity and never restores spent movement',()=>{
  const s = createCampaign();
  const f = fleetOf(s,1);
  const scout = f.ships.at(-1);
  const id = act(s,{type:'detach',fleet:f.id,uids:[scout.uid]}).fleet;
  const detached = fleetOf(s,id);
  assert.ok(detached.moves<=maxMoves(s,0,[scout]));
  detached.moves = 0;
  act(s,{type:'merge',fleet:f.id,other:id});
  assert.equal(f.moves,0);
  assert.equal(f.ships.at(-1),scout);
  assert.equal(fleetOf(s,id),undefined);
  assertCampaign(s);
});

test('gate jumps compress the graph for two turns out of six, with a paid technology alternative',()=>{
  const s = createCampaign();
  assert.equal(foldPrice(s,3,10),Infinity);
  for(let i=1;i<=24;i++) {
    s.turn=i;
    const high = i%6===5||i%6===0;
    assert.equal(tideOpen(s),high);
    assert.equal(path(s,3,10).length===1,high);
    assert.equal(foldPrice(s,3,10),high?0:Infinity);
  }
  s.turn=25;
  s.factions[0].tech.push('slip');
  assert.equal(foldPrice(s,3,10),10);
  assert.equal(foldPrice(s,3,0),0);
});

test('each advertised skirmish has a playable board and a deterministic result by the time limit',()=>{
  for(const key of Object.keys(SKIRMISHES)) {
    const setup = skirmish(key);
    const a=createBattleSync(setup),b=createBattleSync(setup);
    a.resolve();
    b.step(b.duration);
    assert.notEqual(a.winner,null,key);
    assert.equal(b.winner,a.winner,key);
    assert.deepEqual(b.ships.map(u=>u.hp),a.ships.map(u=>u.hp));
  }
});

test('three capitals, a funded alignment, and the final turn each end the game',()=>{
  const s = createCampaign();
  for(const id of [7,14]) s.worlds[id].owner=0;
  victoryCheck(s);
  assert.equal(s.victory.reason,'Dominion');
  const b = createCampaign();
  b.factions[0].tech.push('beacon');
  b.factions[0].credits=500;
  for(const id of [0,1,2]) {
    Object.assign(b.worlds[id],{owner:0,pop:4});
    b.worlds[id].buildings.push('beacon');
  }
  for(let i=0;i<5;i++) assert.ok(endTurn(b));
  assert.equal(b.victory.reason,'Alignment');
  const l=createCampaign();
  l.turn=40;
  victoryCheck(l,true);
  assert.equal(l.victory.reason,'Legacy');
});
test('two visiting fleets cannot remain in a shared third-party orbit when their flags go to war',()=>{
  const s=createCampaign();
  const visitors=[navy(s,0)[0],navy(s,1)[0]];
  for(const f of visitors) f.at=14;
  for(const id of [0,1]) Object.assign(relation(s,id,2),{met:true,status:'trade'});
  relation(s,0,1).met=true;
  act(s,{type:'diplomacy',other:1,option:'war'});
  assert.notEqual(visitors[0].at,visitors[1].at);
  assert.equal(s.worlds[14].owner,2);
  assertCampaign(s);
});

test('beacon upkeep is forecast even when the third beacon completes this turn',()=>{
  const s=createCampaign(),f=s.factions[0];
  f.tech.push('beacon');
  for(const id of [0,1,2]) Object.assign(s.worlds[id],{owner:0,pop:4});
  for(const id of [0,1]) s.worlds[id].buildings.push('beacon');
  const w=s.worlds[2];
  w.project={key:'beacon',credits:75,ore:85,remaining:1};
  f.credits=25-stats(s).credits;
  const projected=forecast(s);
  assert.equal(projected.payment,25);
  f.credits--;
  assert.equal(forecast(s).payment,0);
  f.credits=110;
  const balance=f.credits+forecast(s).net;
  assert.ok(endTurn(s));
  assert.equal(f.credits,balance);
  assert.equal(f.alignment,1);
});
