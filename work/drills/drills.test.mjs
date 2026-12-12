import test from 'node:test';
import assert from 'node:assert/strict';
import { initHelm, HELM_VERSION, HZ } from '../helm/helm.js';
import { playback, playableTape, practiceBattle } from '../../src/battle/recording.js';
import { DRILLS, drillRecord, gradeDrill, startDrill } from './drills.js';
import { plans, runPlan, solutions } from './plans.mjs';

await initHelm();

test('Each handoff restores a live simulated decision, with the original command still in effect',()=>{
  const {sim:window}=startDrill('window');
  assert(window.ships[4].abilityDuration>0 && window.ships[5].abilityDuration>0);
  assert.equal(window.ships[5].type,'carrier');
  const {sim:folio}=startDrill('folio');
  assert.equal(folio.ships[0].order,'move');
  assert.equal(folio.ships[0].hp,72);
  assert.equal(folio.ships[0].shield,65);
  const {sim:signal}=startDrill('signal');
  assert.deepEqual(signal.points.map(p=>p.owner),[1,1]);
  assert.deepEqual(signal.score.map(Math.floor),[0,44]);
  assert.equal(signal.goal,52);
  assert.deepEqual(signal.ships.slice(0,6).map(u=>u.squad),[0,0,0,1,1,1]);
  assert(signal.ships.slice(0,6).every(u=>u.order==='hold' && !u.abilityCooldown));
});

for(const {id,tick} of DRILLS) {
  test(id+' starts paused at a nonzero tick, reconstructs after retry and cannot affect the original',()=>{
    const original=drillRecord(id);
    assert(playableTape(original));
    assert.equal(original.replay.version,HELM_VERSION);
    assert(tick>0 && tick<original.replay.ticks);
    const copy=structuredClone(original);
    const one=practiceBattle(original,tick);
    const before=structuredClone(one.sim.ships);
    assert.equal(one.config.campaign,false);
    assert.equal(one.sim.time*HZ,tick);
    assert.equal(one.sim.reason,null);
    one.sim.order(0,'retreat');
    one.sim.step(one.sim.duration);
    assert.deepEqual(original,copy);
    const fresh=startDrill(id);
    assert.deepEqual(fresh.original,original);
    assert.deepEqual(fresh.sim.ships,before);
    const player=playback(original);
    player.seek(tick);
    const fields=u=>[u.id,u.x,u.y,u.hp,u.shield,u.target,u.order,u.abilityDuration];
    assert.deepEqual(player.sim.ships.map(fields),before.map(fields));
  });

  test(id+' only awards the mission to the successful scripted outcomes',()=>{
    const passes={ window:['carrier','carrierOvercharge'],folio:['rescue','reverse','handoff'],
      signal:['broadcast','reverse','covered','armored'] };
    for(const plan of Object.keys(plans[id])) {
      const result=runPlan(id,plan);
      const grade=gradeDrill(id,result);
      assert.equal(grade.passed,passes[id].includes(plan),plan);
      assert(grade.detail.length>0);
    }
  });

  test(id+' passes at every battle speed and its complete recording rewinds exactly',()=>{
    const plan=solutions[id];
    const result=runPlan(id,plan);
    assert(playableTape(result));
    const tape=result.replay;
    assert.equal(tape.inputs[0].tick,0);
    assert(tape.inputs.length>1 && tape.inputs.slice(1).every(i=>i.tick===tick));
    for(const speed of [.5,1,2,4]) {
      assert.deepEqual(runPlan(id,plan,speed/60),result);
    }
    const player=playback(JSON.parse(JSON.stringify(result)));
    for(let i=0;i<2;i++) {
      player.seek(tick-1);
      player.seek(player.ticks);
      assert.equal(player.sim.winner,result.winner);
      assert.equal(player.sim.reason,result.reason);
      assert.equal(Math.round(player.sim.time*HZ),tape.ticks);
      assert.deepEqual(player.sim.score.map(Math.floor),result.score);
      assert.deepEqual(player.sim.ships.map(u=>[Math.ceil(u.hp),u.escaped,u.kills,Math.round(u.dealt)]),
        result.ships.map(u=>[u.hp,u.escaped,u.kills,u.damage]));
    }
  });
}

test('The crossing cutoff agrees with the displayed remaining clock',()=>{
  const result=runPlan('window','carrier');
  assert.equal(gradeDrill('window',{...result,seconds:24}).passed,true);
  assert.equal(gradeDrill('window',{...result,seconds:25}).passed,false);
  assert.equal(gradeDrill('window',{...result,winner:1}).passed,false);
});
test('A failed rescue, a loss of another crew, and a clean withdrawal are distinct',()=>{
  const result=runPlan('folio','rescue');
  assert.deepEqual(result.ships.filter(u=>u.escaped).map(u=>[u.name,u.hp]),[['Folio',22]]);
  const lost=structuredClone(result);
  lost.ships[1].hp=0;
  assert.equal(gradeDrill('folio',lost).passed,false);
  assert.equal(gradeDrill('folio',runPlan('folio','leaveTogether')).passed,false);
});
test('The warning must reach the harbor by control',()=>{
  assert.deepEqual(runPlan('signal','broadcast').score,[52,49]);
  assert.equal(runPlan('signal','auto').winner,0);
  assert.equal(gradeDrill('signal',runPlan('signal','auto')).passed,false);
});
test('Reject unknown IDs, cross-drill reports and unfinished fights',()=>{
  assert.throws(()=>startDrill('unknown'));
  assert.throws(()=>gradeDrill('folio',drillRecord('window')));
  assert.throws(()=>gradeDrill('window',{name:DRILLS[0].name,reason:null}));
});
