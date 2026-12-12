import { test } from 'node:test';
import assert from 'node:assert/strict';
import { initHelm } from '../work/helm/helm.js';
import { assertCampaign } from '../work/saves/check.js';
import { createCampaign, fleetOf } from '../src/campaign/state.js';
import { perform } from '../src/campaign/actions.js';
import { autoConflict, canWithdraw, encounter, sendSupport, settleConflict, supportOptions, withdraw } from '../src/campaign/conflict.js';
import { commandRoster } from '../src/battle/roster.js';
import { playback, practiceBattle, recordBattle } from '../src/battle/recording.js';
import { skirmish } from '../src/battle/scenarios.js';

await initHelm();

function gate() {
  const s=createCampaign();
  assert.ok(perform(s,{type:'jump',fleet:1,world:3}).fight);
  return s;
}
test('support costs a jump and an order, survives saves, and never bills twice',()=>{
  const s=gate();
  const pool=supportOptions(s);
  assert.equal(pool.capacity,2);
  assert.equal(pool.fee,0);
  assert.deepEqual(pool.teams.map(t=>t.id),[2,3]);
  const before={...s.factions[0]};
  const scout=fleetOf(s,3),left=scout.moves;
  scout.destination=2;
  assert.ok(sendSupport(s,[3]));
  assert.equal(scout.moves,left-1);
  assert.equal(scout.at,3);
  assert.equal(scout.destination,null);
  assert.deepEqual(s.pending.attack,[1,3]);
  assert.deepEqual(s.pending.support,[3]);
  assert.equal(s.factions[0].orders,before.orders-1);
  assert.equal(s.factions[0].credits,before.credits);
  const save=JSON.parse(JSON.stringify(s));
  assertCampaign(save);
  const again=structuredClone(save);
  assert.equal(supportOptions(save),null);
  assert.equal(sendSupport(save,[2]),false);
  assert.deepEqual(save,again);
  for(const support of [[3,3],[1],[],[1,3],[99],[2]]) {
    const edited=structuredClone(save);
    edited.pending.support=support;
    assert.throws(()=>assertCampaign(edited));
  }
});
test('reject stale, duplicate, spent or unaffordable requests atomically',()=>{
  const s=gate();
  for(const ids of [[],null,[3,3],[1],[3,10],[3,'2'],[10],{id:3}]) {
    const copy=structuredClone(s);
    assert.equal(sendSupport(s,ids),false);assert.deepEqual(s,copy);
  }
  s.factions[0].orders=1;
  assert.equal(sendSupport(s,[3,2]),false);
  fleetOf(s,2).moves=0;
  assert.equal(sendSupport(s,[2]),false);
  assert.equal(s.factions[0].orders,1);
  s.factions[0].orders=0;
  assert.equal(sendSupport(s,[3]),false);
  assert.equal(fleetOf(s,3).at,0);
  assert.ok(withdraw(s));
  assert.equal(sendSupport(s,[3]),false);
  assert.equal(withdraw(s),false);
});
test('a low-tide fee applies per supporting fleet and can limit the selection',()=>{
  const s=gate();
  const p=s.pending;
  p.from=10;
  for(const id of [2,3]) fleetOf(s,id).at=10;
  assert.equal(supportOptions(s),null);
  const f=s.factions[0];f.tech.push('slip');f.credits=19;
  assert.equal(supportOptions(s).fee,10);
  assert.equal(supportOptions(s).capacity,1);
  assert.equal(sendSupport(s,[3,2]),false);
  assert.equal(f.credits,19);
  f.credits=20;assert.equal(sendSupport(s,[3,2]),true);
  assert.deepEqual(s.pending.attack,[1,2,3]);
  assert.equal(f.credits,0);assert.equal(f.orders,1);
});
test('backing out after deployment returns every fleet to the departure point',()=>{
  const s=gate();
  assert.ok(canWithdraw(s));
  const deployed=structuredClone(s);
  assert.equal(withdraw(s),true);
  assert.equal(s.factions[0].orders,3);
  assert.equal(fleetOf(s,3).moves,2);
  assert.ok(sendSupport(deployed,[3,2]));
  assert.ok(withdraw(deployed));
  for(const id of [1,2,3]) assert.equal(fleetOf(deployed,id).at,0);
  assert.equal(fleetOf(deployed,3).moves,1);
  assert.equal(fleetOf(deployed,2).moves,0);
  assert.equal(deployed.factions[0].orders,1);
  assert.equal(deployed.pending,null);
  assertCampaign(deployed);
});
test('battle withdrawal sends the whole group to the original safe harbor',()=>{
  const s=gate();
  sendSupport(s,[2,3]);
  const config=encounter(s),sim=recordBattle(config);
  sim.order(sim.ships.filter(u=>!u.side).map(u=>u.id),'retreat');
  sim.step(config.duration);
  const r=settleConflict(s,config,sim);
  assert.equal(r.winner,1);
  assert.equal(r.falls.reduce((n,f)=>n+f.count,0),6);
  for(const id of [1,2,3]) {
    assert.equal(fleetOf(s,id).at,0);
    assert.equal(fleetOf(s,id).moves,0);
  }
  assertCampaign(s);
});
test('manual, delegated, replay and practice remember the same named fleets',()=>{
  const s=gate();
  sendSupport(s,[3]);
  const delegated=structuredClone(s),config=encounter(s);
  const sim=recordBattle(config);
  function inspect(ships) {
    const roster=commandRoster(ships);
    assert.equal(roster.multi,true);
    assert.deepEqual([roster.label(0),roster.label(1)],['First Light','Wayfarer']);
    assert.deepEqual([...roster.groups.values()],[[0,1,2,3],[4]]);
    assert.equal(ships[3].squad,ships[4].squad);
    roster.groups.set(0,[0,1]);
    assert.equal(roster.intact(0),false);
    assert.equal(roster.label(0),'Alpha');
    assert.deepEqual(roster.originals.get(0).ids,[0,1,2,3]);
  }
  inspect(sim.ships);
  sim.step(config.duration);
  const manual=settleConflict(s,config,sim);
  assert.deepEqual({...manual,delegated:true},autoConflict(delegated));
  assertCampaign(s);assertCampaign(delegated);
  inspect(playback(manual).sim.ships);
  inspect(practiceBattle(manual,5).sim.ships);
  for(const ship of manual.ships) delete ship.fleetName;
  assertCampaign(s);
  const old=commandRoster(playback(manual).sim.ships);
  assert.equal(old.label(0),'Fleet 1');
});
test('guard ships get their own group, duplicate names stay distinct and solo fleets retain wings',()=>{
  const own=[{id:0,fleet:3,fleetName:'Solace'},{id:1,fleet:1,fleetName:'Solace'},
    {id:2,uid:-1,fleet:null},{id:3,uid:-2,fleet:null}];
  const roster=commandRoster(own);
  assert.deepEqual([...roster.groups.keys()].map(roster.label),['Solace #3','Solace #1','Local guard']);
  assert.deepEqual(roster.groups.get(2),[2,3]);
  for(const config of [skirmish(),encounter(gate())]) {
    const ordinary=commandRoster(recordBattle(config).ships);
    assert.equal(ordinary.multi,false);
    assert.equal(ordinary.label(0),'Alpha');
    assert.equal(ordinary.label(1),'Bravo');
    assert.deepEqual(ordinary.groups.get(0),[0,1,2]);
  }
});
