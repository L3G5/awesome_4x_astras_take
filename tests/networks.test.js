import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createCampaign, relation, forecast } from '../src/campaign/state.js';
import { standings } from '../src/campaign/turns.js';
import { sharedFinish } from '../src/campaign/finale.js';
import { networks, priorityNetwork, captureGoal, capitalAlerts, intervention } from '../src/campaign/networks.js';

function light(s,id,count,progress) {
  const f=s.factions[id];
  f.tech.push('beacon');
  f.alignment=progress;
  for(let i=0;i<count;i++) {
    const w=s.worlds[id*7+i];
    w.owner=id;
    w.pop ||= 3;
    w.buildings.push('beacon');
  }
}
test('the leading active network is the one to watch, including a fourth redundant site and a truce',()=>{
  const s=createCampaign();
  light(s,1,3,1);
  light(s,2,2,4);
  light(s,3,4,4);
  s.turn=21;
  Object.assign(relation(s,0,3),{met:true,truce:23});
  const before=structuredClone(s);
  const n=priorityNetwork(s);
  assert.equal(n.id,3);
  assert.equal(n.turns,1);
  assert.equal(n.captures,2);
  assert.equal(captureGoal(n.captures),'Take 2 beacons to disrupt');
  assert.equal(n.pact.truce,23);
  assert.deepEqual(networks(s).map(n=>n.id),[3,1,2]);
  assert.deepEqual(s,before);
  s.factions[3].eliminated=true;
  assert.equal(priorityNetwork(s).id,1);
  s.factions[1].eliminated=true;
  assert.equal(priorityNetwork(s),undefined);
});

test('the display forecasts a repairable network and respects funds after income and construction',()=>{
  const s=createCampaign(),f=s.factions[0];
  light(s,0,2,1);
  let n=priorityNetwork(s);
  assert.equal(n.ready,false);
  assert.equal(n.missing,1);
  assert.equal(n.progress,1);
  const w=s.worlds[2];
  Object.assign(w,{owner:0,pop:3,project:{key:'beacon',remaining:1}});
  f.credits=24-forecast(s).credits;
  n=priorityNetwork(s);
  assert.equal(n.ready,false);
  assert.equal(n.shortfall,1);
  assert.equal(n.missing,0);
  f.credits++;
  assert.equal(priorityNetwork(s).ready,true);
  s.worlds[0].project={key:'lab',remaining:1,replace:'beacon'};
  assert.equal(priorityNetwork(s).missing,1);
});

test('hidden rival budgets and unfinished projects never change the public warning',()=>{
  const s=createCampaign();
  light(s,1,3,4);
  light(s,2,4,4);
  const n=priorityNetwork(s);
  assert.equal(n.id,2);
  s.factions[2].credits=0;
  s.worlds[14].project={key:'yard',remaining:1,replace:'beacon'};
  assert.equal(priorityNetwork(s).id,2);
  assert.equal(priorityNetwork(s).projection,null);
});
test('capital totals require contact and individual sites require charting',()=>{
  const s=createCampaign();
  s.worlds[14].owner=1;
  assert.deepEqual(capitalAlerts(s),[]);
  relation(s,0,1).met=true;
  assert.deepEqual(capitalAlerts(s),[{id:1,count:2,sites:[]}]);
  s.factions[0].known.push(7);
  assert.deepEqual(capitalAlerts(s)[0].sites,[s.worlds[7]]);
  relation(s,0,3).met=true;
  s.worlds[0].owner=3;
  assert.deepEqual(capitalAlerts(s).map(t=>t.id),[1,3]);
  s.factions[1].eliminated=true;
  assert.deepEqual(capitalAlerts(s).map(t=>t.id),[3]);
});

test('last possible challenge accounts for truce, orders and the final economic tick',()=>{
  const s=createCampaign();
  light(s,3,3,3);
  const pact=relation(s,0,3);
  Object.assign(pact,{met:true,status:'trade'});
  s.turn=38;
  assert.equal(priorityNetwork(s).turns,2);
  assert.equal(intervention(s,3).turn,39);
  assert.equal(intervention(s,3).late,false);
  s.factions[0].orders=0;
  assert.equal(intervention(s,3).late,true);
  pact.truce=41;
  assert.equal(intervention(s,3).turn,41);
  s.turn=39;
  assert.equal(priorityNetwork(s),undefined);
  assert.equal(intervention(s,3).late,false);
  s.factions[3].alignment=4;
  assert.equal(priorityNetwork(s).turns,1);
  assert.equal(intervention(s,3).late,true);
  pact.status='war';
  assert.equal(intervention(s,3),null);
  s.turn=40;
  assert.equal(priorityNetwork(s),undefined);
});
test('a simultaneous pace is visible before the final tick without disclosing hidden scores or rival budgets',()=>{
  const s=createCampaign();
  s.turn=21;
  light(s,0,3,3);
  light(s,1,3,3);
  light(s,2,3,2);
  s.factions[1].marks=7;
  const race=()=>sharedFinish(s,networks(s),standings(s));
  assert.equal(priorityNetwork(s).tied,true);
  const unseen=race();
  assert.equal(unseen.turn,23);
  assert.match(unseen.detail,/unknown/);
  assert.doesNotMatch(unseen.detail,/Veyr|\d/);
  s.factions[1].credits=0;
  s.factions[1].marks=1;
  assert.deepEqual(race(),unseen);
  relation(s,0,1).met=true;
  const visible=race();
  assert.match(visible.detail,/Veyr leads Concord on Legacy/);
  s.factions[1].credits=150;
  assert.deepEqual(race(),visible);
  s.factions[2].alignment=4;
  assert.equal(race(),null);
  assert.equal(priorityNetwork(s).id,2);
  s.factions[2].alignment=3;
  assert.match(race().detail,/unknown/);
  s.factions[0].credits=0;
  s.turn=40;
  assert.equal(race(),null);
});

test('a network tiebreak follows the real ranking and updates with colony and funding changes',()=>{
  const s=createCampaign();
  light(s,0,3,4);light(s,1,3,4);
  relation(s,0,1).met=true;
  const active=networks(s);
  const score=[{id:0,score:350,capitals:2},{id:1,score:350,capitals:1}];
  assert.match(sharedFinish(s,active,score).detail,/Concord holds more capitals/);
  score[1].capitals=2;
  assert.match(sharedFinish(s,active,score).detail,/Founding order favors Concord/);
  s.worlds[0].project={key:'lab',remaining:1,replace:'beacon'};
  assert.equal(sharedFinish(s,networks(s),score),null);
  s.worlds[0].project=null;
  s.factions[0].credits=24-forecast(s).credits;
  assert.equal(sharedFinish(s,networks(s),score),null);
  s.factions[0].credits++;
  assert.equal(sharedFinish(s,networks(s),score).turn,s.turn+1);
});
