import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createCampaign, flight, fleetOf, relation, sensor, surveyed, known } from '../src/campaign/state.js';
import { perform } from '../src/campaign/actions.js';
import { path, foldPrice } from '../src/campaign/atlas.js';
import { offers, publicLane } from '../src/campaign/passage.js';
import { assertCampaign } from '../work/saves/check.js';

const original=()=>JSON.parse(readFileSync(new URL('./fixtures/passage.json',import.meta.url)));
const order={type:'passage',from:20,to:0};
const refused=(s,act=order,id=0)=>{
  const previous=structuredClone(s);
  assert.equal(perform(s,act,id).ok,false);
  assert.deepEqual(s,previous);
};

test('high tide previews a charted shortcut without disclosing distant fleets or mutating the campaign',()=>{
  const s=original();
  assertCampaign(s);
  assert.equal(sensor(s,20),false);
  const choices=offers(s);
  assert.deepEqual(choices,[{from:20,to:0,other:3,distance:4},{from:12,to:1,other:1,distance:3}]);
  assert.deepEqual(s,original());
  assert.deepEqual(offers({...s,fleets:s.fleets.filter(f=>sensor(s,f.at))}),choices);
  assert.deepEqual(offers(createCampaign()),[]);
  assert.equal(publicLane(s),null);
  for(const turn of [5,6,10,13,14]) refused({...s,turn});
  for(const turn of [12,17,18]) assert.deepEqual(offers({...s,turn}),choices);
  refused(s,order,1);
  refused(s,{...order,from:0,to:20});
  refused(s,{...order,to:2});
  refused(s,{...order,from:999});
  refused({...s,pending:{}});
  s.factions[0].orders=0;
  assert.deepEqual(offers(s),choices);
  refused(s);
});
test('one order opens a two-way lane, supplies the next sensor ring and permits a fleet to cross',()=>{
  const s=original();
  const fleet=fleetOf(s,27);
  assert.equal(fleet.at,0);
  assert.notEqual(flight(s,fleet,20).next,20);
  const oldOrders=s.factions[0].orders,oldLanes=s.lanes.length;
  assert.equal(perform(s,order).ok,true);
  assert.equal(s.lanes.length,oldLanes+1);
  assert.equal(s.factions[0].orders,oldOrders-1);
  assert.equal(sensor(s,20),true);
  assert.deepEqual(publicLane(s),{from:20,to:0,other:3});
  for(const f of s.factions) {
    if(!f.eliminated && surveyed(s,20,f.id)) assert.ok(known(s,0,f.id));
  }
  assert.deepEqual(offers(s),[]);
  refused(s,{...order,from:12,to:1});
  assertCampaign(s);
  assert.deepEqual(flight(s,fleet,20).course,[20]);
  assert.equal(perform(s,{type:'jump',fleet:27,world:20}).ok,true);
  assert.equal(fleet.at,20);
  assert.equal(s.factions[0].orders,oldOrders-2);
  assertCampaign(s);
});
test('pact, ownership and working shipyards matter before construction. The route survives changes to all three',()=>{
  const s=original();
  for(const change of [state=>{relation(state,0,3).status='peace';},state=>{state.worlds[0].buildings=[];},
    state=>{state.worlds[20].owner=2;},state=>{state.factions[0].surveyed=state.factions[0].surveyed.filter(x=>x!==20);}]) {
    const t=structuredClone(s);
    change(t);refused(t);
  }
  s.worlds[20].heritage.id=0;
  relation(s,0,3).status='peace';
  assert.equal(perform(s,order).ok,true);
  s.turn=13;
  s.worlds[0].buildings=[];
  s.worlds[20].owner=3;s.worlds[20].pop=1;
  assert.equal(flight(s,fleetOf(s,27),20).reason,'Closed border');
  relation(s,0,3).status='war';
  for(const id of [0,1,2,3]) {
    assert.deepEqual(path(s,20,0,id),[0]);
    assert.equal(foldPrice(s,0,20,id),0);
  }
  const saved=JSON.parse(JSON.stringify(s));
  assertCampaign(saved);
  assert.deepEqual(publicLane(saved),{from:20,to:0,other:0});
});
test('campaign validation rejects a broken connection or a second public lane',()=>{
  const s=original();
  assert.ok(perform(s,order).ok);
  for(const link of [999,20,'0',-1]) {
    const t=structuredClone(s);
    t.worlds[20].heritage.link=link;
    assert.throws(()=>assertCampaign(t),/public lane/);
  }
  const t=structuredClone(s);
  t.lanes.pop();
  assert.throws(()=>assertCampaign(t),/public lane/);
  s.worlds[12].heritage.link=1;s.lanes.push([12,1]);
  assert.throws(()=>assertCampaign(s),/public lane/);
});
