import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { initHelm } from '../work/helm/helm.js';
import { assertCampaign } from '../work/saves/check.js';
import { completions, findCrew } from '../src/campaign/dispatches.js';
import { createCampaign, fleetOf } from '../src/campaign/state.js';
import { endTurn } from '../src/campaign/turns.js';
import { perform } from '../src/campaign/actions.js';

await initHelm();
const copy=s=>assertCampaign(JSON.parse(JSON.stringify(s)));
const {study}=JSON.parse(gunzipSync(readFileSync(new URL('../work/colony-review/saves.json.gz',import.meta.url))));
function start() {
  const s=copy(study);
  assert.ok(endTurn(s));
  return copy(s);
}

test('six completions on the research turn name three ships and retain their launch sites',()=>{
  const s=start();
  assert.equal(s.turn,17);
  const done=completions(s);
  assert.equal(done.length,6);
  assert.equal(done.filter(e=>e.project==='bastion').length,3);
  const crews=done.filter(e=>e.project==='frigate').map(e=>findCrew(s,e));
  assert.deepEqual(crews.map(c=>[c.ship.name,c.team.name]),[
    ['Bastion 2','Corona 2'], ['Kismet 2','Kismet 2'], ['Moonrise 2','Moonrise 2'],
  ]);
  assert.equal(done.find(e=>e.ship===70).world,2);
  assert.ok(s.history.find(e=>e.turn===s.turn && e.kind==='research'));
  assert.equal(done.find(e=>e.ship===69).text.match(/Kismet 2/g).length,1);
  assert.ok(endTurn(s));
  assert.equal(completions(s).some(e=>e.ship===70),false);
});

test('the link follows a split and rename, while the dispatch keeps its original words',()=>{
  const s=start();
  const event=completions(s).find(e=>e.ship===70);
  assert.match(event.text,/Tallis.*Bastion 2.*Corona 2/);
  const name='Follow Me';
  const departure=perform(s,{type:'detach',fleet:37,uids:[70]});
  assert.ok(departure.ok);
  assert.ok(perform(s,{type:'rename',fleet:departure.fleet,uid:70,name}).ok);
  const current=copy(s);
  const now=completions(current).find(e=>e.ship===70);
  assert.equal(now.text,event.text);
  const link=findCrew(current,now);
  assert.equal(link.ship.name,name);
  assert.equal(link.team.id,departure.fleet);
  // A later loss cannot link the entry to a ship using the same name.
  fleetOf(current,departure.fleet).ships=[];
  fleetOf(current,37).ships[0].name=name;
  assert.equal(findCrew(current,now),null);
});

test('a previous dispatch without completion metadata still works, invalid references are rejected',()=>{
  const s=start(),entry=completions(s)[0];
  delete entry.project;
  assert.equal(completions(copy(s)).length,6);
  entry.project='constructor';
  assert.throws(()=>copy(s),/campaign log/);
  entry.project='bastion';entry.ship=s.serial;
  assert.throws(()=>copy(s),/campaign log/);
});

test('a veteran recruited from the Corvus signal can be found immediately',()=>{
  const s=createCampaign({seed:'15',leader:2});
  for(const world of [1,6]) assert.ok(perform(s,{type:'jump',fleet:3,world}).ok);
  const result=perform(s,{type:'discover',world:6,choice:0});
  assert.match(result.message,/Sparrow 2/);
  const news=s.history.find(e=>e.kind==='event');
  assert.equal(news.world,6);
  assert.equal(findCrew(copy(s),news).ship.veterancy,2);
});
