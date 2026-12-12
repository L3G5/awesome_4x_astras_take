import test from 'node:test';
import assert from 'node:assert/strict';
import './preload.mjs';
import {createOrders} from '../orders/waypoints.js';
import {recordBattle,playback,practiceBattle} from '../../src/battle/recording.js';
import {describeBattle} from '../../src/campaign/conflict.js';
import {builds,SKIRMISHES,fixture,config,check,off} from './fixtures.mjs';

const center={x:800,y:500,formation:'column'};
const snapshot=b=>structuredClone([b.time,b.points,b.ships,b.score,b.winner,b.reason]);

test('Drift belt fixes only the two blocked slots of a 12-ship Column',()=>{
  const {sim,ids,team}=fixture('local','shadow',12);
  const {sim:old}=fixture('base','shadow',12);
  const a=old.preview(ids,'move',center), b=sim.preview(ids,'move',center);
  assert(check(old,a).hull < -14);
  assert(check(sim,b).ok);
  assert.deepEqual(b.filter((p,i)=>p.x!==a[i].x || p.y!==a[i].y).map(p=>p.id),[6,7]);
  assert.equal(sim.order(ids,'move',center),12);
  sim.step(40);
  assert(team.every(u=>off(u)<=8));
});

test('Cold harbor recovers a lone projection wedged between two rocks',()=>{
  const {sim,ids}=fixture('local','haven',3);
  const {sim:old}=fixture('base','haven',3);
  const target={...center,formation:'line'};
  assert(check(old,old.preview(ids,'move',target)).rock<-.6);
  assert(check(sim,sim.preview(ids,'move',target)).ok);
  assert(check(sim,sim.preview(1,'move',target)).ok);
});

for (const command of ['move','attackMove','regroup']) {
  test(command+' preview is pure and matches commit for mixed, reversed, duplicate IDs',()=>{
    const {sim,ids}=fixture('local','shadow',12);
    const team=[...ids.toReversed(),0,2,12,999];
    sim.ability(0);
    const before=snapshot(sim);
    const slots=sim.preview(team,command,center);
    assert.deepEqual(slots.map(p=>p.id),ids.toReversed());
    assert.deepEqual(sim.preview(team,command,center),slots);
    assert.deepEqual(snapshot(sim),before);
    assert(check(sim,slots).ok);
    assert.equal(sim.order(team,command,center),ids.length);
    for (const p of slots) {
      const u=sim.ships[p.id];
      assert.equal(u.tx,p.x);
      assert.equal(u.ty,p.y);
    }
    sim.step(0);
    assert.equal(sim.events[0].type,'ability');
  });
}

test('Impossible custom geometry rejects atomically and leaves prior orders intact',()=>{
  const cfg=config('breach',6);
  cfg.rocks=[{x:800,y:500,r:2000}];
  const sim=builds.local.make(cfg),ids=[0,1,2,3,4,5];
  assert.equal(sim.order(ids,'hold'),6);
  const before=snapshot(sim);
  assert.deepEqual(sim.preview(ids,'move',center),[]);
  assert.equal(sim.order(ids,'move',center),0);
  assert.deepEqual(snapshot(sim),before);
});

test('Queued Move to a crowded center records once and replays exactly at each speed',()=>{
  function run(rate) {
    const cfg=config('shadow',12,SKIRMISHES.divide.red),sim=recordBattle(cfg);
    const orders=createOrders(sim),ids=sim.ships.filter(u=>!u.side).map(u=>u.id);
    orders.order(ids,'move',{x:330,y:500,formation:'line'});
    assert.equal(orders.append(ids,'move',{...center,heading:0}),12);
    while (!sim.reason) orders.step(rate/60);
    return describeBattle(cfg,sim);
  }
  const report=run(1);
  assert.equal(report.replay.inputs.length,2);
  for (const speed of [.5,2,4]) assert.deepEqual(run(speed),report);
  const player=playback(report), tick=report.replay.inputs[1].tick;
  assert(tick>0);
  player.seek(tick);
  const moment=snapshot(player.sim);
  const {sim}=practiceBattle(report,tick);
  assert.deepEqual(snapshot(sim),moment);
  player.seek(0);
  player.seek(player.ticks);
  sim.step(sim.duration);
  assert.deepEqual(snapshot(player.sim),snapshot(sim));
  assert.equal(player.sim.winner,report.winner);
});
