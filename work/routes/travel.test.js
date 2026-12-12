import test from 'node:test';
import assert from 'node:assert/strict';
import { perform } from '../../src/campaign/actions.js';
import { createCampaign, fleetOf, flight, relation } from '../../src/campaign/state.js';
import { victoryCheck } from '../../src/campaign/turns.js';
import { previewTravel, travelStep } from './travel.js';

// Small branch fixtures isolate specific decisions. replay.mjs uses untouched saves.
function fixture(from = 2, destination = 1, id = 3) {
  const s = createCampaign(), f = fleetOf(s, id), player = s.factions[0];
  Object.assign(f,{ at:from, destination, moves:2 });
  return { s, f, player };
}

function jump(s, plan, index) {
  const { action, to } = travelStep(s, plan, index);
  assert(action);
  const { ok, next, fight } = perform(s, action);
  assert(ok && !fight);
  assert.equal(next, to);
  victoryCheck(s);
}

test('preview and step are pure. Each command is an ordinary undoable jump', () => {
  const { s, f, player } = fixture();
  const saved = structuredClone(s), manual = structuredClone(s), undo = [];
  const plan = previewTravel(s, f.id);
  assert.deepEqual(plan.via, [0,1]);
  assert.equal(plan.left, 2);
  assert.deepEqual(travelStep(s, plan, 0), { action:{ type:'jump', fleet:3, world:1 }, to:0 });
  assert.deepEqual(s, saved);
  for (let i = 0; i < 2; i++) {
    undo.push(structuredClone(s));
    jump(s, plan, i);
    assert(perform(manual, { type:'jump', fleet:3, world:1 }).ok);
    victoryCheck(manual);
    assert.deepEqual(s, manual);
    assert.equal(player.orders, 3-i);
    assert.equal(f.moves, 1-i);
    assert.equal(s.turn, saved.turn);
  }
  assert.equal(f.destination, null);
  assert(!travelStep(s, plan, 2).action);
  const previous = undo.pop();
  assert.equal(fleetOf(previous, 3).at, 0);
  jump(previous, plan, 1);
  assert.deepEqual(previous, s);
  assert.deepEqual(undo.pop(), saved);
});

test('a course to world 0 works. Unplotted, rival and removed fleets are ineligible', () => {
  const { s, f } = fixture(2,0);
  const plan = previewTravel(s, f.id);
  assert.deepEqual(plan.via,[0]);
  jump(s, plan, 0);
  for (const id of [f.id,4,99]) assert.deepEqual(previewTravel(s, id).via, []);
});

test('turn boundary, stale position, changed orders or plotted destination invalidate a click', () => {
  const { s, f } = fixture(), plan = previewTravel(s, f.id);
  for (const patch of [{phase:'rivals'}, {acting:1}, {pending:{}}, {report:{}}, {victory:{}}, {turn:2}]) {
    const state = { ...s, ...patch };
    assert(!travelStep(state, plan, 0).action);
  }
  jump(s, plan, 0);
  for (const patch of [{moves:2}, {at:2}, {destination:null}, {destination:2}, {owner:1}]) {
    const state = structuredClone(s);
    Object.assign(fleetOf(state, f.id), patch);
    assert(!travelStep(state, plan, 1).action);
  }
  s.factions[0].orders--;
  assert(!travelStep(s, plan, 1).action);
});

test('reserve at least one order and respect moves without affecting the manual option', () => {
  const { s, f, player } = fixture();
  assert.deepEqual(previewTravel(s, f.id, 3).via,[0]);
  assert.deepEqual(previewTravel(s, f.id, 0).via,[]);
  f.moves = 1;
  assert.deepEqual(previewTravel(s, f.id).via,[0]);
  f.moves = 2;
  player.orders = 2;
  const plan = previewTravel(s, f.id);
  assert.deepEqual(plan.via,[0]);
  jump(s, plan, 0);
  assert(!travelStep(s, plan, 1).action);
  assert.deepEqual(previewTravel(s, f.id).via,[]);
  assert(perform(s,{ type:'jump', fleet:f.id, world:f.destination }).ok);
  assert.equal(player.orders, 0);
  assert.equal(s.phase, 'player');
});

test('stop at an unresolved signal or a viable ark settlement', () => {
  const { s, f, player } = fixture(1,4);
  player.known.push(4);
  player.surveyed.push(4,6);
  const plan = previewTravel(s, f.id);
  assert.deepEqual(plan.via,[6]);
  assert.equal(plan.reason,'Signal here');
  jump(s, plan, 0);
  assert.deepEqual(previewTravel(s, f.id).via,[]);
  const ark = fixture(0,6,2);
  ark.player.surveyed.push(6);
  assert.deepEqual(previewTravel(ark.s, ark.f.id).via,[1]);
  assert.equal(previewTravel(ark.s, ark.f.id).reason,'Settlement available');
});

test('do not enter an unsurveyed system, hostile system, Warden watch or closed border', () => {
  const { s, f, player } = fixture(0,1);
  player.surveyed = [0,2];
  assert.deepEqual(previewTravel(s, f.id).via,[]);
  player.surveyed.push(1);
  s.worlds[1].owner = 1;
  assert.equal(previewTravel(s, f.id).reason, 'Closed border');
  Object.assign(relation(s,0,1),{ met:true, status:'trade' });
  const plan = previewTravel(s, f.id);
  assert.deepEqual(plan.via,[1]);
  relation(s,0,1).status = 'war';
  assert(!travelStep(s, plan, 0).action);
  assert.deepEqual(previewTravel(s, f.id).via,[]);
  const guard = fixture(0,3,1);
  assert.equal(previewTravel(guard.s, guard.f.id).reason, 'Hostile forces ahead');
});

test('a hidden fleet never changes the forecast. Stop when sensors reveal it', () => {
  for (const status of ['peace','war']) {
    const { s, f, player } = fixture(0,6);
    player.surveyed.push(6);
    s.worlds[6].event = null;
    Object.assign(relation(s,0,1),{ status, met:status==='war' });
    const contact = structuredClone(s);
    fleetOf(contact,4).at = 6;
    const plan = previewTravel(s, f.id);
    assert.deepEqual(plan, previewTravel(contact, f.id));
    assert.deepEqual(plan.via,[1,6]);
    assert.equal(plan.scanFrom,1);
    jump(s, plan, 0);
    jump(contact, plan, 0);
    assert.deepEqual(travelStep(contact, plan, 1), { reason:'New contact' });
    assert.equal(fleetOf(contact,f.id).at,1);
    assert.equal(contact.factions[0].orders,3);
    assert.equal(contact.pending,null);
    jump(s, plan, 1);
    assert.equal(f.at,6);
  }
});

test('first diplomatic contact alone also stops a longer trip', () => {
  const { s, f, player } = fixture(1,4);
  player.known.push(4);
  player.surveyed.push(4,6);
  s.worlds[6].event = null;
  s.worlds[9].owner = 2;
  const plan = previewTravel(s, f.id);
  assert.deepEqual(plan.via,[6,4]);
  assert(!relation(s,0,2).met);
  jump(s, plan, 0);
  assert(relation(s,0,2).met);
  assert.equal(travelStep(s, plan, 1).reason,'New contact');
});

test('a changed route requires a fresh preview even when the destination is unchanged', () => {
  const { s, f } = fixture();
  const plan = previewTravel(s, f.id);
  s.lanes.push([2,1]);
  assert.deepEqual(previewTravel(s, f.id).via,[1]);
  assert.equal(travelStep(s, plan, 0).reason,'Course changed');
});

test('an affordable paid fold still requires confirmation. A free blind fold also stops', () => {
  const { s, f, player } = fixture(3,10);
  s.fleets = s.fleets.filter(o=>o.owner!==4);
  s.worlds[10].vault = false;
  player.known.push(10);
  player.surveyed.push(3,10);
  player.tech.push('slip');
  assert.equal(flight(s, f, 10).cost, 10);
  assert.equal(previewTravel(s, f.id).reason, 'Paid fold ahead');
  s.turn = 5;
  assert.equal(previewTravel(s, f.id).reason, 'Beyond sensor range');
  fleetOf(s, 1).at = 10;
  const plan = previewTravel(s, f.id);
  assert.deepEqual(plan.via,[10]);
  const credits = player.credits;
  jump(s, plan, 0);
  assert.equal(player.credits, credits);
});
