import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { assertCampaign } from '../work/saves/check.js';
import { fleetOf, flight, route, sensor } from '../src/campaign/state.js';
import { perform } from '../src/campaign/actions.js';
import { nextOrder } from '../src/campaign/rivals.js';

const restore=s=>assertCampaign(JSON.parse(JSON.stringify(s)));
const fixture=name=>restore(JSON.parse(readFileSync(new URL('./fixtures/'+name+'.json',import.meta.url),'utf8')));
const jump=(s,team)=>perform(s,{type:'jump',fleet:team.id,world:team.destination});

test('Faraday 2 never loops back to a known Warden watch, even after loading',()=>{
  let s=fixture('reroute');
  const original=s.worlds.find(w=>w.name==='Asterion');
  let team=fleetOf(s,29);
  assert(original.vault);
  assert.deepEqual(route(s,team,team.destination).slice(0,2),[4,12]);
  assert.equal(jump(s,team).next,4);
  s=restore(s);team=fleetOf(s,29);
  assert(!sensor(s,original.id));
  assert.equal(route(s,team,original.id).at(-1),original.id,'direct orders to attack remain legal');
  assert.equal(jump(s,team).next,12);
  assert.equal(team.moves,0);
  assert.equal(s.factions[0].orders,2);
});

test('the plot remembers a former contact only for the current turn and destination',()=>{
  // Replenish orders for a second pass along this course from a recorded bounce.
  let s=fixture('observation');
  s.factions[0].orders=3;
  let team=fleetOf(s,3);
  assert(sensor(s,19));
  assert.equal(jump(s,team).next,12);
  s=restore(s);team=fleetOf(s,3);
  assert(!sensor(s,19));
  assert(team.recent.avoid.includes(19));
  assert.equal(flight(s,team,18).next,4);
  assert.equal(flight(s,team,19).next,11);
  const stopped=structuredClone(s);
  assert(perform(stopped,{type:'cancelRoute',fleet:3}).ok);
  assert.equal(fleetOf(stopped,3).recent,undefined);
  assert.equal(route(stopped,fleetOf(stopped,3),18)[0],11);
  s.turn++;
  assert.equal(route(s,team,18)[0],11);
});

test('visible information supersedes a remembered contact and invalid observations are rejected',()=>{
  const s=fixture('observation'), team=fleetOf(s,3);
  team.recent={turn:s.turn,avoid:[12]};
  assert(sensor(s,12));
  assert.equal(flight(s,team,18).next,12);
  for(const avoid of [true,[3,3],[-1],['12'],[999]]) {
    team.recent.avoid=avoid;
    assert.throws(()=>restore(s),/observations/);
  }
  team.recent={turn:s.turn+1,avoid:[12]};
  assert.throws(()=>restore(s),/observations/);
});

test('the last guard at Solace keeps its post instead of immediately jumping away',()=>{
  const s=fixture('guard');
  const fleet=fleetOf(s,30);
  assert.equal(s.worlds[fleet.at].name,'Solace');
  assert.equal(fleet.moves,1);
  assert.equal(nextOrder(s,0),null);
});
