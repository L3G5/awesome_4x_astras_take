import test from 'node:test';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { HZ, HELM_VERSION, initHelm } from '../work/helm/helm.js';
import { skirmish, SKIRMISHES } from '../src/battle/scenarios.js';
import { describeBattle, autoConflict } from '../src/campaign/conflict.js';
import { createCampaign } from '../src/campaign/state.js';
import { perform } from '../src/campaign/actions.js';
import { playback, playableTape, practiceBattle, recordBattle } from '../src/battle/recording.js';

await initHelm();
const reload=data=>JSON.parse(JSON.stringify(data));
const snapshot=s=>({score:s.score.slice(),winner:s.winner,reason:s.reason,time:s.time,
  ships:s.ships.map(u=>[u.x,u.y,u.heading,u.hp,u.shield,u.order,u.focus,u.alive,u.escaped,u.kills,u.dealt])});

for(const key of ['first','passage','divide','siege']) test('replay '+key+' including partial delegation, rewind and multiple orders at the same tick',()=>{
  const c=skirmish(key);
  const live=recordBattle(c);
  live.order([0,1,2],'move',{x:800,y:280,formation:'wedge',heading:.1});
  live.order(0,'escort',{target:2});
  live.order([3,4],'hold');
  live.step(4.051);
  live.ability([0,1]);
  live.order(3,'retreat');
  live.order(4,'focus',{target:live.ships.length-1});
  const bookmark=Math.round(live.time*HZ),expected=snapshot(live);
  live.step(2.134);
  live.order([0,1],'attackMove',{x:840,y:705,formation:'loose'});
  live.step(.789);
  live.resolve();
  const report=reload(describeBattle(c,live)),stored=structuredClone(report);
  assert.ok(playableTape(report));
  const player=playback(report);
  player.seek(player.ticks);
  assert.deepEqual(snapshot(player.sim),snapshot(live));
  player.seek(bookmark);
  assert.deepEqual(snapshot(player.sim),expected);
  for (let tick=bookmark;tick<player.ticks;tick+=11) player.seek(tick);
  player.seek(player.ticks);
  assert.deepEqual(snapshot(player.sim),snapshot(live));
  player.seek(0);
  assert.equal(player.sim.time,0);
  assert.equal(player.sim.ships[0].order,'escort');
  assert.deepEqual(report,stored);
});

test('automatic campaign resolution replays with the admiral’s ship statistics',()=>{
  const s=createCampaign({leader:2});
  s.factions[0].tech.push('shield','lances');
  assert.ok(perform(s,{type:'jump',fleet:1,world:3}).ok);
  const report=reload(autoConflict(s));
  const player=playback(report);
  assert.equal(player.sim.ships[3].speed,154*1.2);
  player.seek(player.ticks);
  assert.equal(player.sim.winner,report.winner);
  assert.deepEqual(player.sim.ships.map(u=>Math.max(0,Math.ceil(u.hp))),report.ships.map(u=>u.hp));
  assert.deepEqual(player.sim.ships.map(u=>u.kills),report.ships.map(u=>u.kills));
});

test('old or incomplete records remain readable as reports without offering playback',()=>{
  const c=skirmish();
  const sim=recordBattle(c);
  sim.ability(1);
  sim.resolve();
  for(const change of [r=>delete r.replay,r=>r.replay.version=404,r=>r.replay.version='1',r=>r.replay.inputs[0].tick=-2,r=>r.replay.ticks=Infinity,
    r=>r.replay.inputs.push(null),r=>r.replay.initial[0]=null,r=>r.replay.arena='unknown']) {
    const result=reload(describeBattle(c,sim));
    change(result);
    assert.ok(!playableTape(result));
  }
});
test('a placement preview is non-destructive and replay uses the confirmed deployment',()=>{
  const config=skirmish('first'),live=recordBattle(config),before=snapshot(live);
  const options={x:185,y:680,heading:-.45,formation:'wedge'};
  const fleet=[0,1,2,3,4];
  const preview=live.preview(fleet,'deploy',options);
  assert.deepEqual(snapshot(live),before);
  assert.equal(live.deploy(fleet,options),5);
  const check=sim=>preview.forEach(p=>{
    assert.equal(sim.ships[p.id].x,p.x);
    assert.equal(sim.ships[p.id].y,p.y);
  });
  check(live);
  live.step(5);live.resolve();
  const viewer=playback(reload(describeBattle(config,live)));
  check(viewer.sim);viewer.seek(viewer.ticks);
  assert.deepEqual(snapshot(viewer.sim),snapshot(live));
});
test('version 1 survives a relay encounter whose winner changes under current rules',async()=>{
  const report=JSON.parse(readFileSync(new URL('./fixtures/relay-v1.json',import.meta.url)));
  const current=await initHelm();
  const archived=await initHelm(undefined,1);
  assert.notEqual(current,archived);
  assert.equal(current,await initHelm());
  assert.equal(archived,await initHelm(undefined,1));
  await assert.rejects(initHelm(undefined,0),/Unknown battle rules/);
  assert.ok(playableTape(report));
  const past=playback(report);
  past.seek(past.ticks);
  assert.equal(past.sim.winner,report.winner);
  assert.equal(past.sim.ships[0].hp,150);
  assert.equal(past.sim.time,1433/HZ);
  const c=skirmish('custom',{blue:['frigate'],red:['scout','scout','scout'],enemy:2,arena:'breach'});
  assert.equal(c.seed,report.replay.seed);
  const battle=recordBattle(c);
  battle.order(0,'move',{x:670,y:500});
  battle.step(battle.duration);
  const fresh=reload(describeBattle(c,battle));
  assert.equal(fresh.replay.version,HELM_VERSION);
  assert.equal(fresh.winner,1);
  assert.equal(fresh.ships.filter(u=>u.hp>0).length,2);
  assert.ok(battle.time<23);
  const player=playback(fresh);
  player.seek(player.ticks);
  assert.deepEqual(snapshot(player.sim),snapshot(battle));
  past.seek(4*HZ);
  player.seek(4*HZ);
  assert.deepEqual(snapshot(past.sim),snapshot(player.sim));
  past.seek(past.ticks);
  assert.equal(past.sim.winner,0);
  assert.equal(past.sim.ships[0].kills,3);
  const practice=practiceBattle(report,4*HZ);
  practice.sim.step(practice.sim.duration);
  assert.deepEqual(snapshot(practice.sim),snapshot(past.sim));
  assert.equal(describeBattle(practice.config,practice.sim).replay.version,1);
});
test('practice at 35s can reverse Split horizon without altering either recording',()=>{
  const config=skirmish('divide');
  const sim=recordBattle(config);
  sim.resolve();
  const original=reload(describeBattle(config,sim)),before=structuredClone(original);
  assert.equal(original.winner,1);
  const time=35*HZ;
  const practice=practiceBattle(original,time);
  const player=playback(original);
  player.seek(time);
  assert.deepEqual(snapshot(practice.sim),snapshot(player.sim));
  assert.deepEqual(practice.sim.ships.map(u=>u.squad),sim.ships.map(u=>u.squad));
  assert.equal(practice.sim.order(3,'move',practice.sim.points[2]),1);
  practice.sim.step(practice.sim.duration);
  const attempt=reload(describeBattle(practice.config,practice.sim));
  assert.equal(attempt.winner,0);
  assert.deepEqual(attempt.score,[70,6]);
  assert.equal(attempt.replay.inputs[0].tick,time);
  const ownReplay=playback(attempt);
  ownReplay.seek(ownReplay.ticks);
  assert.deepEqual(snapshot(ownReplay.sim),snapshot(practice.sim));
  player.seek(player.ticks);
  assert.deepEqual(snapshot(player.sim),snapshot(sim));
  assert.deepEqual(original,before);
  for(const bad of [-1,.5,NaN,original.replay.ticks]) assert.throws(()=>practiceBattle(original,bad));
});

test('practice discards later directions, honors handoff and allows simultaneous changes',()=>{
  const config=skirmish('passage');
  const sim=recordBattle(config);
  sim.deploy([1,2],{x:202,y:430,formation:'column',heading:.7});
  sim.order([1,2],'move',{x:712,y:294});
  sim.step(2);
  sim.ability(1);
  sim.order(1,'hold');
  const expected=snapshot(sim);
  sim.step(2);
  sim.order(1,'retreat');
  sim.resolve();
  const report=reload(describeBattle(config,sim));
  const before=practiceBattle(report,2*HZ),after=practiceBattle(report,5*HZ);
  assert.deepEqual(snapshot(before.sim),expected);
  assert.equal(after.sim.ships[1].order,'retreat');
  const player=playback(report);
  player.seek(5*HZ);
  assert.deepEqual(snapshot(after.sim),snapshot(player.sim));
  for(const {config,sim,tick} of [before,after]) {
    sim.order(2,'hold'); sim.step(sim.duration);
    const result=reload(describeBattle(config,sim)),tape=result.replay;
    assert.equal(tape.inputs.at(-1).tick,tick);
    assert.equal(tape.inputs.at(-1).command,'hold');
    assert.equal(tape.inputs.some(i=>i.command==='delegate'),tick===5*HZ);
    const rewind=playback(result);
    rewind.seek(rewind.ticks);
    assert.deepEqual(snapshot(rewind.sim),snapshot(sim));
  }
});
test('version 2 can replay a stalled column while current frigates sail clear',async()=>{
  const versions = await Promise.all([1,2,HELM_VERSION].map(v=>initHelm(undefined,v)));
  assert.equal(new Set(versions).size,3);
  const blue=[...SKIRMISHES.divide.blue,...Array(12).fill('frigate')];
  const cfg=skirmish('custom',{blue,red:SKIRMISHES.divide.red,enemy:2,arena:'shadow'});
  const fleet=blue.map((_,i)=>i);
  const run=version=>{
    const sim=recordBattle(cfg,version);
    sim.order(fleet,'move',{x:1360,y:500,formation:'column'});
    sim.step(sim.duration);
    const report=reload(describeBattle(cfg,sim));
    assert.ok(playableTape(report));
    assert.equal(report.replay.version,version);
    return {report,end:snapshot(sim)};
  };
  const old=run(2), current=run(HELM_VERSION);
  assert.equal(old.report.reason,'timeout');
  assert.equal(old.report.seconds,110);
  assert.equal(current.report.reason,'elimination');
  assert.equal(current.report.seconds,46);
  for(const {report,end} of [current,old,current]) {
    const player=playback(report);
    player.seek(player.ticks);
    assert.deepEqual(snapshot(player.sim),end);
    player.seek(15*HZ);
    const practice=practiceBattle(report,15*HZ);
    assert.deepEqual(snapshot(practice.sim),snapshot(player.sim));
    practice.sim.step(practice.sim.duration);
    assert.deepEqual(snapshot(practice.sim),end);
    assert.equal(describeBattle(practice.config,practice.sim).replay.version,report.replay.version);
  }
});
