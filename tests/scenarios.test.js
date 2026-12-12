import { test } from 'node:test';
import assert from 'node:assert/strict';
import { initHelm } from '../work/helm/helm.js';
import { assertCampaign } from '../work/saves/check.js';
import { readLink } from '../src/links.js';
import { SCENARIOS, progress, scenarioById } from '../src/campaign/scenarios.js';
import { perform } from '../src/campaign/actions.js';
import { endTurn, dismissReport, victoryCheck } from '../src/campaign/turns.js';
import { autoConflict, sendSupport } from '../src/campaign/conflict.js';

await initHelm();
function action(s,order) {
  const result=perform(s,order);
  assert.ok(result.ok,result.message);
  victoryCheck(s);
}
test('scenarios start from independent, valid campaigns with bounded links',()=>{
  for(const spec of SCENARIOS) {
    const s=spec.source(),before=structuredClone(s);
    assertCampaign(s);
    assert.equal(s.admiral.id,spec.leader);
    assert.equal(s.turn,spec.start);
    const {steps,done,success,distinction}=progress(spec,s);
    assert.equal(steps.length,spec.goals.length);
    assert.equal(done||success||distinction,false);
    assert.ok(endTurn(s));
    assert.deepEqual(spec.source(),before);
    assert.deepEqual(readLink('#scenario='+spec.id),{exercise:spec.id});
  }
  for(const id of ['','toString','constructor','unknown','solace&scenario=kharos','kharos&level=calm'])
    assert.equal(readLink('#scenario='+id),null);
});
test('First watch awards the distinction for survivors, not for choosing a specific command',()=>{
  const spec=scenarioById('seraph');
  for(const support of [false,true]) {
    const s=spec.source();
    action(s,{type:'jump',fleet:2,world:1});
    action(s,{type:'settle',fleet:2,charter:'industry'});
    action(s,{type:'jump',fleet:1,world:3});
    if(support) assert.ok(sendSupport(s,[3]));
    autoConflict(s);
    assert.equal(progress(spec,s).done,false);
    dismissReport(s);
    assert.equal(progress(spec,s).done,false);
    assert.ok(endTurn(s));
    const result=progress(spec,s);
    assert.deepEqual(result.steps,[true,true,support]);
    assert.equal(result.success,true);
    assert.equal(result.distinction,support);
  }
});
test('Room for six rewards real growth and survives a last minute job change',()=>{
  const spec=scenarioById('solace');
  for(const focus of ['balanced','growth','manual']) {
    const s=spec.source();
    action(s,{type:'build',world:0,key:'lab',replace:'market'});
    action(s,{type:'jobs',world:0,plan:{focus:focus==='balanced'?'balanced':'growth'}});
    assert.ok(endTurn(s));
    assert.equal(progress(spec,s).done,false);
    const plan=focus==='manual'?{focus,jobs:{grower:0,broker:1,engineer:1,researcher:1,miner:2}}:{focus};
    action(s,{type:'jobs',world:0,plan});
    assert.ok(endTurn(s));
    const result=progress(spec,s);
    assert.equal(result.done,true);
    assert.equal(result.success,focus!=='balanced');
    assert.equal(result.distinction,focus==='growth');
    if(focus!=='manual') assert.match(result.detail,focus==='growth'?/23 local credits/:/13 local credits/);
  }
});
test('Veyr wins early if left alone, diversion holds on and Kharos is optional',()=>{
  const spec=scenarioById('kharos');
  for(const path of ['idle','divert','capture']) {
    const s=spec.source();
    if(path!=='idle') action(s,{type:'diplomacy',other:1,option:'endTrade'});
    assert.ok(endTurn(s));
    if(path==='capture') {
      action(s,{type:'diplomacy',other:1,option:'war'});
      for(let i=0;i<2;i++) action(s,{type:'jump',fleet:1,world:14});
      autoConflict(s);dismissReport(s);
    }
    while(!progress(spec,s).done) assert.ok(endTurn(s));
    const result=progress(spec,s);
    assert.equal(result.success,path!=='idle');
    assert.equal(result.distinction,path==='capture');
    assert.equal(s.victory.turn,path==='idle'?19:21);
    assert.equal(s.victory.reason,path==='idle'?'Dominion':'Alignment');
  }
});
