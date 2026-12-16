import { JOBS, jobsFor } from '../src/campaign/workforce.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { initHelm, createBattleSync } from '../work/helm/helm.js';
import { assertCampaign } from '../work/saves/check.js';
import { voyageStatus, candidates, closingLine } from '../src/campaign/voyages.js';
import { createCampaign, fleetOf, repairAmount, garrison, output, stats } from '../src/campaign/state.js';
import { perform } from '../src/campaign/actions.js';
import { vessel, encounter, autoConflict } from '../src/campaign/conflict.js';
import { dismissReport, endTurn } from '../src/campaign/turns.js';
import { foldPrice } from '../src/campaign/atlas.js';

await initHelm();

function restored(s) {
  const save=JSON.parse(JSON.stringify(s));
  assertCampaign(save);
  return save;
}
function play(s,type,args={}) {
  const r=perform(s,{type,...args});
  assert.ok(r.ok,type+' · '+r.message);
  return r;
}
function refused(s,type,args={}) {
  const before=structuredClone(s);
  assert.equal(perform(s,{type,...args}).ok,false);
  assert.deepEqual(s,before);
}
function advance(s,condition) {
  for(let i=0;i<10 && !condition();i++) {
    assert.ok(endTurn(s));
    assertCampaign(s);
  }
  assert.ok(condition());
}
function settle(s) {
  play(s,'jump',{fleet:2,world:1});
  play(s,'settle',{fleet:2,charter:'industry'});
}
function gate(s) {
  play(s,'jump',{fleet:1,world:3});
  assert.ok(autoConflict(s).ourVictory);
  dismissReport(s);
}

test('legacy saves can make one promise, with no cost or commitment from a refused order',()=>{
  const save=createCampaign();
  delete save.admiral.voyage;
  const s=restored(save);
  assert.deepEqual(candidates(s),[]);
  refused(s,'promise',{choice:2});
  refused(s,'appoint',{target:1});
  play(s,'promise',{choice:0});
  refused(s,'promise',{choice:1});
  refused(s,'appoint',{target:1});
  assert.equal(voyageStatus(restored(s)).ready,false);
  assert.equal(s.factions[0].orders,4);
});

test('Mara counts an earlier gate, follows the same hull across splits and retains the name of a lost ship',()=>{
  const s=createCampaign();
  gate(s);
  play(s,'promise',{choice:0});
  assert.ok(voyageStatus(s).ready);
  const fleet=fleetOf(s,1), u=fleet.ships[0], before=vessel(s,0,u);
  refused(s,'appoint',{target:5}); // Colony ark
  refused(s,'appoint',{target:7}); // Another empire
  const orders=s.factions[0].orders;
  play(s,'appoint',{target:u.uid});
  assert.equal(s.factions[0].orders,orders);
  assert.equal(vessel(s,0,u).maxShield,before.maxShield+45);
  refused(s,'appoint',{target:6});
  const wing=play(s,'detach',{fleet:1,uids:[u.uid]}).fleet;
  play(s,'rename',{fleet:wing,uid:u.uid,name:'Keeper'});
  const copy=restored(s);
  assert.equal(fleetOf(copy,wing).ships[0].post,'keeper');
  assert.equal(voyageStatus(copy).name,'Keeper');
  play(copy,'merge',{fleet:1,other:wing});
  assert.equal(fleetOf(copy,1).ships.at(-1).post,'keeper');
  fleetOf(copy,1).ships.pop();
  const log=voyageStatus(restored(copy));
  assert.ok(log.complete && log.lost && !log.ready);
  assert.equal(log.name,'Keeper');
  refused(copy,'appoint',{target:6});
});

test('Mara’s shore watch adds one defensive ship and repairs at the chosen port, including system zero',()=>{
  const s=createCampaign();
  play(s,'promise',{choice:1});
  play(s,'research',{key:'shield'});
  advance(s,()=>s.factions[0].tech.includes('shield'));
  play(s,'build',{world:0,key:'bastion'});
  advance(s,()=>voyageStatus(s).ready);
  const port=s.worlds[0], base=repairAmount(s,0,port), guards=garrison(port);
  play(s,'appoint',{target:0});
  const copy=restored(s);
  assert.deepEqual(garrison(copy.worlds[0]),[...guards,'frigate']);
  assert.equal(repairAmount(copy,0,copy.worlds[0]),base+20);
  assert.equal(voyageStatus(copy).lost,false);
  copy.worlds[0].owner=1;
  assert.equal(voyageStatus(copy).lost,true);
  assert.equal(repairAmount(copy,0,copy.worlds[0]),0);
});

test('Idris’s drydock repairs only its own group away from a colony',()=>{
  const s=createCampaign({leader:1});
  play(s,'promise',{choice:0});
  settle(s);
  play(s,'build',{key:'yard',world:1});
  advance(s,()=>voyageStatus(s).ready);
  play(s,'appoint',{target:1});
  const wing=play(s,'detach',{fleet:1,uids:[1,2]}).fleet;
  for(const id of [1,wing]) {
    play(s,'jump',{fleet:id,world:2});
    for(const u of fleetOf(s,id).ships) u.hp=30;
  }
  const copy=restored(s);
  assert.ok(endTurn(copy));
  assert.deepEqual(fleetOf(copy,wing).ships.map(u=>u.hp),[42,42]);
  assert.deepEqual(fleetOf(copy,1).ships.map(u=>u.hp),[30,30]);
});

test('Idris’s harbor gives permanent construction and retains both arrivals beyond eight on reload',()=>{
  const s=createCampaign({leader:1});
  play(s,'promise',{choice:1});
  settle(s);
  advance(s,()=>voyageStatus(s).ready);
  const w=s.worlds[1];
  assert.equal(w.pop,4);
  const before=output(s,w).work;
  const almostFull=structuredClone(s);
  almostFull.worlds[1].pop=7;
  play(almostFull,'appoint',{target:1});
  assert.equal(restored(almostFull).worlds[1].pop,9);
  play(s,'appoint',{target:1});
  const copy=restored(s);
  assert.equal(copy.worlds[1].pop,6);
  // The fifth worker takes an engineer post alongside the actual voyage reward.
  assert.equal(jobsFor(copy.worlds[1]).engineer,1);
  assert.equal(output(copy,copy.worlds[1]).work,before+2+3+JOBS.engineer.rate);
});

test('Tess needs a resolved signal and five surveys, then grants real shield and speed in the engine',()=>{
  const s=createCampaign({leader:2});
  play(s,'promise',{choice:0});
  play(s,'jump',{fleet:3,world:1});
  play(s,'jump',{fleet:3,world:6});
  play(s,'discover',{world:6,choice:1});
  assert.equal(voyageStatus(s).progress,1);
  gate(s);
  assert.ok(voyageStatus(s).ready);
  const ship=fleetOf(s,3).ships[0], base=vessel(s,0,ship);
  play(s,'appoint',{target:ship.uid});
  const copy=restored(s);
  // Assemble an encounter at another intact gate to inspect actual spawned stats.
  const scout=fleetOf(copy,3);
  scout.at=10;
  const foes=copy.fleets.find(f=>f.at===10 && f.owner===4);
  copy.pending={world:10,attack:[3],defend:[foes.id],manual:true,attacker:0,defender:4,seed:42};
  const unit=createBattleSync(encounter(copy)).ships[0];
  assert.equal(unit.post,'echo');
  assert.equal(unit.maxShield,base.maxShield+25);
  assert.equal(unit.shield,unit.maxShield);
  assert.equal(unit.speed,base.speed*1.3);
});

test('Tess can assign a private gate to a colony, even out of orders, outside high tide',()=>{
  const s=createCampaign({leader:2});
  play(s,'promise',{choice:1});
  play(s,'research',{key:'physics'});
  settle(s);
  for(const world of [0,1]) play(s,'build',{key:'lab',world});
  advance(s,()=>voyageStatus(s).ready && [1,2,3,4].includes(s.turn%6));
  assert.equal(foldPrice(s,0,10),Infinity);
  const before=stats(s).science;
  s.factions[0].orders=0;
  refused(s,'appoint',{target:7});
  play(s,'appoint',{target:0});
  const copy=restored(s);
  assert.equal(stats(copy).science,before+3);
  assert.equal(foldPrice(copy,0,10),0);
  assert.equal(foldPrice(copy,0,10,1),Infinity);
  assert.ok(copy.worlds.filter(w=>w.gate).every(w=>copy.factions[0].known.includes(w.id)));
  assert.equal(copy.factions[0].orders,0);
});

test('import rejects duplicate, orphaned, wrong or invalid voyage assignments',()=>{
  const s=createCampaign();
  gate(s);
  play(s,'promise',{choice:0});
  play(s,'appoint',{target:1});
  for(const corrupt of [
    copy=>copy.worlds[0].post='watch',
    copy=>delete copy.admiral.voyage,
    copy=>copy.admiral.voyage.target=6,
    copy=>copy.admiral.voyage.completed=copy.turn+1,
    copy=>copy.admiral.voyage.choice=2,
    copy=>fleetOf(copy,1).ships[0].post='echo',
  ]) {
    const copy=restored(s);
    corrupt(copy);
    assert.throws(()=>assertCampaign(copy),/Cannot load/);
  }
});
test('Wanderer’s last stand is retained after the battle leaves the archive',()=>{
  const s=createCampaign({leader:1});
  play(s,'promise',{choice:0});
  settle(s);
  play(s,'build',{key:'yard',world:1});
  for(let i=0;i<3;i++) endTurn(s);
  play(s,'appoint',{target:6});
  play(s,'jump',{fleet:3,world:3});
  const result=autoConflict(s);
  assert.equal(result.ships.find(u=>u.uid===6).hp,0);
  dismissReport(s);
  s.battles.length=0;
  const copy=restored(s);
  assert.equal(voyageStatus(copy).lost,true);
  assert.match(closingLine(copy),/stamped the name Wanderer/);
  assert.deepEqual(copy.admiral.voyage.events,[
    {turn:4,kind:'appointed',world:0},{turn:4,kind:'lost',world:3},
  ]);
  const bad=structuredClone(copy);
  bad.admiral.voyage.events[1].world=999;
  assert.throws(()=>assertCampaign(bad),/service record/);
  delete copy.admiral.voyage.events;
  assert.equal(voyageStatus(restored(copy)).name,'Wanderer');
  assert.equal(closingLine(copy),voyageStatus(copy).route.coda);
});
