import test from 'node:test';
import assert from 'node:assert/strict';
import { HZ, initHelm, createBattleSync } from '../work/helm/helm.js';
import { createOrders } from '../work/orders/waypoints.js';
import { describeBattle } from '../src/campaign/conflict.js';
import { skirmish } from '../src/battle/scenarios.js';
import { recordBattle, playback } from '../src/battle/recording.js';
import { tacticalOrders, duelRound, INTERVAL } from '../src/battle/tactics.js';

await initHelm();
const view=sim=>({time:sim.time,score:[...sim.score],winner:sim.winner,reason:sim.reason,
  ships:sim.ships.map(u=>[u.x,u.y,u.hp,u.shield,u.alive,u.order,u.focus])});

test('a tactic spends only ready ships and replays with the same targets and timing',()=>{
  const config=skirmish('divide'),sim=recordBattle(config),orders=createOrders(sim);
  const tactics=tacticalOrders(sim,orders);
  const first=new Set([0]),pair=new Set([0,1]);
  assert.equal(tactics.apply(first,'relay0'),1);
  assert.equal(tactics.apply(new Set([0]),'pursue'),0);
  assert.equal(tactics.readiness(first).wait,10);
  assert.deepEqual(tactics.readiness(pair).ready,[1]);
  assert.equal(tactics.apply(pair,'pursue'),1);
  assert.equal(sim.ships[0].order,'move');
  assert.equal(sim.ships[1].order,'focus');
  assert.equal(orders.order([0],'hold'),1);
  orders.step((INTERVAL*HZ-1)/HZ);
  assert.equal(tactics.apply(pair,'fallBack'),0);
  orders.step(1/HZ);
  assert.equal(tactics.apply(pair,'fallBack'),2);
  assert.equal(tactics.apply(pair,'missing'),0);
  orders.resolve();
  const player=playback(JSON.parse(JSON.stringify(describeBattle(config,sim))));
  player.seek(player.ticks);
  assert.deepEqual(view(player.sim),view(sim));
});

test('screen never escorts itself or interrupts a withdrawal',()=>{
  const sim=recordBattle(skirmish('first')),orders=createOrders(sim),tactics=tacticalOrders(sim,orders);
  orders.order([4],'retreat');
  assert.equal(tactics.apply(new Set([2,4]),'screen'),0);
  assert.equal(tactics.apply(new Set([1,2,4]),'screen'),1);
  assert.equal(sim.ships[4].order,'retreat');
  assert.equal(sim.ships[1].order,'escort');
  assert.equal(sim.ships[2].order,'auto');
  assert.deepEqual(tactics.readiness(new Set([1,2,4])).ready,[2]);
});

const plan=(sim,side,key)=>new Map(sim.ships.filter(u=>u.alive && u.side===side).map(u=>[u.id,key]));

test('duel plans are private until both valid submissions and cannot move the other fleet',()=>{
  const sim=createBattleSync(skirmish('duel')),round=duelRound(sim);
  const initial=view(sim),blue=plan(sim,0,'relay0'),red=plan(sim,1,'pursue');
  assert.equal(round.commit(1,red),false);
  assert.equal(round.commit(0,red),false);
  assert.equal(round.commit(0,new Map()),false);
  assert.equal(round.commit(0,plan(sim,0,'invalid')),false);
  assert.equal(round.commit(0,blue),true);
  blue.clear();
  assert.equal(round.advance(HZ),0);
  assert.equal(round.commit(0,blue),false);
  assert.deepEqual(view(sim),initial);
  assert.equal(round.commit(1,red),true);
  assert.equal(round.commit(1,red),false);
  assert.equal(sim.ships[0].order,'move');
  assert.equal(sim.ships[5].order,'focus');
  assert.equal(round.advance(INTERVAL*HZ+10),INTERVAL*HZ);
  assert.equal(round.remaining,0);
  assert.equal(round.advance(1),0);
  assert.equal(sim.time,10);
});

test('skipping every local round and watching it to the end yield identical outcomes',()=>{
  function play(batch) {
    const sim=createBattleSync(skirmish('duel'));
    for(let i=0; !sim.reason && i<=sim.duration/INTERVAL;i++) {
      const round=duelRound(sim);
      assert.ok(round.commit(0,plan(sim,0,i?'auto':'relay1')));
      assert.ok(round.commit(1,plan(sim,1,i?'auto':'relay0')));
      while(round.remaining && !sim.reason) assert.ok(round.advance(batch)>0);
    }
    assert.ok(sim.reason);
    return view(sim);
  }
  assert.deepEqual(play(1),play(INTERVAL*HZ));
});
