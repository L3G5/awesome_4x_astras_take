import assert from 'node:assert/strict';
import test from 'node:test';
import { createBattleSync, HZ, initHelm } from '../helm/helm.js';
import { recordBattle, playback, playableTape } from '../../src/battle/recording.js';
import { describeBattle } from '../../src/campaign/conflict.js';
import { skirmish } from '../../src/battle/scenarios.js';
import { createOrders, MAX_WAYPOINTS } from './waypoints.js';

await initHelm();
const ship = (x,y,extra={})=>({ side:0,type:'frigate',damage:0,x,y,...extra });
const enemy = ship(1500,500,{ side:1,speed:0 });
const team = [ship(200,250,{type:'scout'}),ship(200,350,{type:'cruiser'}),ship(200,700),ship(200,800)];
const gate = { x:550,y:300,heading:0,formation:'line' };
const second = { x:750,y:410,heading:.6,formation:'wedge' };

function fixture(blue=team,red=[enemy],extra={}) {
  const sim = createBattleSync({ ships:[...blue,...red],ai:[false,false],...extra });
  const calls = [];
  const {order} = sim;
  sim.order=(ids,command,options)=>{
    const goals = sim.preview(ids,command,options);
    const count = order(ids,command,options);
    if (goals.length) {
      for (const {id,x,y} of goals) assert.deepEqual([x,y],[sim.ships[id].tx,sim.ships[id].ty]);
    }
    calls.push({ids:[...ids],command,time:sim.time,...options});
    return count;
  };
  return {sim,q:createOrders(sim),calls};
}

test('idle first leg, immutable paused routes, queue limits and valid targets',()=>{
  const {sim,q,calls}=fixture();
  const ids = new Set([0,1]);
  assert.ok(q.canAppend(ids));
  assert.equal(q.append(ids,'move',gate),2);
  assert.equal(q.depth(0),0);
  const options = { ...second };
  assert.equal(q.append([0,0,1,4,50],'attackMove',options),2);
  options.x=4;
  const path=q.route(0);
  assert.equal(path[0],q.route(1)[0]);
  assert.ok(Object.isFrozen(path[0]));
  path.pop();
  assert.deepEqual(q.route(0),[{ command:'attackMove',...second }]);
  for (const [name,opts] of [
    ['focus',{target:2}],['focus',{target:-1}],['move',{x:12}],['move',{x:1,y:Infinity}],
    ['move',{...gate,heading:NaN}],['move',{...gate,formation:'triangle'}],['escort',{target:3}],
  ]) {
    assert.equal(q.append(ids,name,opts),0);
    assert.ok(q.error);
  }
  assert.equal(q.order(ids,'focus',{target:1}),0);
  assert.equal(q.order(4,'move',gate),0);
  assert.equal(q.order(0,'escort',{target:0}),0);
  assert.equal(q.order(0,'unknown'),0);
  assert.equal(q.depth(0),1);
  assert.equal(q.append(ids,'focus',{target:4}),2);
  assert.equal(q.canAppend(ids),false);
  assert.equal(q.append(ids,'move',gate),0);
  assert.match(q.error,/Focus/);
  sim.ability(0);
  assert.equal(q.step(0),0);
  assert.equal(sim.events[0].type,'ability');
  assert.equal(q.depth(0),2);
  assert.equal(calls.length,1);
  assert.equal(q.clear(0),1);
  assert.equal(q.depth(1),2);
  for (let i=0;i<MAX_WAYPOINTS;++i) assert.equal(q.append(0,'move',second),1);
  assert.equal(q.canAppend(0),false);
  assert.equal(q.append(0,'move',gate),0);
  assert.equal(q.depth(0),MAX_WAYPOINTS);
  assert.equal(sim.time,0);
  assert.equal(sim.ships[0].order,'move');
});

test('the faster ship waits, then survivors receive one formation order per leg',()=>{
  const {sim,q,calls}=fixture();
  q.order([0,1],'move',gate);
  q.append([0,1],'move',second);
  q.append([0,1],'focus',{target:4});
  q.step(3.5);
  assert.equal(sim.ships[0].order,'hold');
  assert.equal(sim.ships[1].order,'move');
  assert.equal(calls.length,1);
  q.step(11);
  assert.deepEqual(calls.map(c=>[c.command,c.ids]),[
    ['move',[0,1]], ['move',[0,1]], ['focus',[0,1]],
  ]);
  assert.equal(calls[1].formation,'wedge');
  assert.equal(calls[1].heading,.6);
  assert.equal(sim.ships[0].focus,4);
  assert.equal(q.depth(1),0);
  assert.equal(q.canAppend([0,1]),false);
});

test('independent wings can join later, and escort and retreat replace individual routes',()=>{
  const {sim,q,calls}=fixture();
  q.order([0,1],'move',gate);
  q.order([2,3],'move',{x:420,y:720});
  q.append([0,1],'move',second);
  q.append([2,3],'move',{x:630,y:645});
  q.append([0,1,2],'move',{x:940,y:520});
  q.append(2,'focus',{target:4});
  assert.equal(q.order([0,1],'escort',{target:0}),1);
  assert.equal(q.depth(0),2);
  assert.equal(q.depth(1),0);
  assert.equal(q.order(3,'retreat'),1);
  assert.equal(q.depth(3),0);
  assert.equal(q.canAppend(3),false);
  q.step(25);
  assert.deepEqual(calls.find(c=>c.x===750).ids,[0]);
  assert.deepEqual(calls.find(c=>c.x===630).ids,[2]);
  assert.deepEqual(calls.find(c=>c.x===940).ids,[0,2]);
  assert.equal(calls.at(-1).command,'focus');
  assert.equal(sim.ships[1].focus,0);
  assert.ok(sim.ships[3].escaped);
});

test('joining idle ships wait, while retreating and stationary ships remain untouched',()=>{
  const {q,sim,calls}=fixture([...team,ship(150,50,{speed:0})],[enemy],{ai:[true,false]});
  q.order(0,'move',gate);
  q.order(2,'retreat');
  assert.equal(q.append([0,1,2,4],'move',second),2);
  assert.equal(sim.ships[1].order,'hold');
  assert.equal(sim.ships[2].order,'retreat');
  assert.equal(sim.ships[4].order,'auto');
  q.step(4);
  assert.deepEqual(calls.at(-1).ids,[0,1]);
  assert.ok(sim.ships[2].escaped);
});

test('a casualty frees its peers, and a lost focus target drops only that final leg',()=>{
  const danger = ship(260,250,{side:1,speed:0,damage:300,range:110});
  const first=fixture(team,[danger,enemy]);
  first.q.order([0,1],'move',gate);
  first.q.append([0,1],'move',second);
  first.q.step(9);
  assert.equal(first.sim.ships[0].alive,false);
  assert.equal(first.q.depth(0),0);
  assert.deepEqual(first.calls.at(-1).ids,[1]);
  const last=fixture([ship(200,250,{damage:500})],[{...danger,damage:0},enemy]);
  last.q.order(0,'move',gate);
  last.q.append(0,'move',second);
  last.q.append(0,'focus',{target:1});
  last.q.step(1);
  assert.equal(last.sim.ships[1].alive,false);
  assert.equal(last.q.depth(0),1);
  assert.equal(last.q.append(0,'focus',{target:1}),0);
  last.q.step(10);
  assert.deepEqual(last.calls.map(c=>c.command),['move','move']);
});

test('a blocked leg expires, while slow progress and an active engagement remain valid',()=>{
  const blocked=fixture([ship(120,200),ship(350,200,{r:80,speed:0})]);
  blocked.q.order(0,'move',{x:350,y:200});
  blocked.q.append(0,'move',{x:185,y:550});
  blocked.q.step(11);
  assert.equal(blocked.calls.length,2);
  assert.ok(blocked.calls[1].time>=5 && blocked.calls[1].time<9);
  assert.ok(blocked.sim.ships[0].y>450);
  const slow=fixture([ship(120,200,{speed:5})]);
  slow.q.order(0,'move',{x:240,y:200});
  slow.q.append(0,'move',second);
  slow.q.step(20);
  assert.equal(slow.q.depth(0),1);
  slow.q.step(4);
  assert.equal(slow.q.depth(0),0);
  const battle=fixture([ship(160,200,{damage:13})],[ship(300,200,{side:1,speed:0,hp:200,maxShield:0}),enemy]);
  battle.q.order(0,'attackMove',{x:480,y:220});
  battle.q.append(0,'move',{x:300,y:500});
  battle.q.step(15);
  assert.ok(battle.sim.ships[0].dealt>0);
  assert.equal(battle.q.depth(0),1);
  battle.q.step(16);
  assert.equal(battle.q.depth(0),0);
  assert.equal(battle.sim.ships[1].alive,false);
});

const state = sim=>({
  score:sim.score.slice(),winner:sim.winner,reason:sim.reason,time:sim.time,
  points:sim.points.map(p=>[p.owner,p.progress]),
  ships:sim.ships.map(u=>[u.x,u.y,u.tx,u.ty,u.vx,u.vy,u.heading,u.hp,u.shield,u.order,u.target,u.focus,
    u.cooldown,u.abilityDuration,u.abilityCooldown,u.alive,u.escaped,u.kills,u.dealt]),
});
function replayCheck(config,sim) {
  const result=JSON.parse(JSON.stringify(describeBattle(config,sim)));
  assert.ok(playableTape(result));
  const viewer=playback(result);
  viewer.seek(viewer.ticks);
  assert.deepEqual(state(viewer.sim),state(sim));
  return {viewer,inputs:result.replay.inputs};
}

test('every speed and a single long step give identical command ticks, events, state and replay',()=>{
  function run(frame) {
    const config=skirmish('first'),sim=recordBattle(config),q=createOrders(sim);
    const ids=[0,1,2],events=[];
    assert.equal(q.deploy(ids,{x:205,y:315,formation:'wedge'}),3);
    q.order(ids,'move',{x:385,y:315,heading:0});
    q.append(ids,'move',{x:380,y:640,heading:0,formation:'column'});
    q.append(ids,'attackMove',{x:820,y:670,formation:'loose'});
    q.append(ids,'focus',{target:8});
    q.order([3,4],'move',{x:325,y:800});
    q.append(4,'move',{x:380,y:470});
    q.append(3,'focus',{target:8});
    sim.ability(1);
    let ran=0;
    for (let i=0;i<Math.round(24/frame);i++) {
      ran+=q.step(frame);
      events.push(...sim.events);
    }
    assert.equal(ran,Math.round(sim.time*HZ));
    assert.ok(events.some(e=>e.type==='hit') && events.some(e=>e.type==='ability'));
    const bookmark=state(sim);
    q.resolve();
    const {inputs,viewer}=replayCheck(config,sim);
    assert.ok(inputs.some(i=>i.tick>0 && i.command==='attackMove'));
    assert.ok(inputs.some(i=>i.command==='focus'));
    viewer.seek(0);
    viewer.seek(viewer.ticks);
    assert.deepEqual(state(viewer.sim),state(sim));
    return {inputs,bookmark,events,final:state(sim)};
  }
  const reference=run(1/HZ);
  for (const frame of [.5/60,1/60,2/60,4/60,.4,24]) assert.deepEqual(run(frame),reference);
});

test('ordinary replacements on the dispatch tick remain ordered during rewind and delegation',()=>{
  const config=skirmish('divide'),sim=recordBattle(config),q=createOrders(sim);
  sim.step(.4/HZ);
  q.order(0,'move',{x:285,y:195});
  q.append(0,'move',{x:550,y:210});
  q.append(0,'focus',{target:7});
  assert.equal(q.step(.6/HZ),1);
  while (q.depth(0)===2) q.step(1/HZ);
  const tick=Math.round(sim.time*HZ);
  q.order(0,'hold');
  assert.equal(q.depth(0),0);
  const bookmark=state(sim);
  q.step(1/HZ);
  q.order([1,2],'move',gate);
  q.append([1,2],'move',second);
  q.order(2,'retreat');
  assert.equal(q.depth(1),1);
  assert.equal(q.resolve(),sim.winner);
  assert.equal(q.depth(1),0);
  assert.equal(sim.ships[2].escaped,true);
  const {inputs,viewer}=replayCheck(config,sim);
  assert.deepEqual(inputs.map(i=>i.command),['move','move','hold','move','retreat','delegate']);
  assert.deepEqual(inputs.slice(1,3).map(i=>i.tick),[tick,tick]);
  viewer.seek(tick);
  assert.deepEqual(state(viewer.sim),bookmark);
});

test('invalid deployment preserves pending legs, successful deployment replaces its own route',()=>{
  const {sim,q}=fixture();
  q.order([0,1],'move',gate);
  q.append([0,1],'move',second);
  assert.equal(q.deploy(0,{x:100}),0);
  assert.equal(q.depth(0),1);
  assert.equal(q.deploy(0,{x:160,y:420}),1);
  assert.equal(q.depth(0),0);
  assert.equal(sim.ships[0].order,'auto');
  assert.equal(q.depth(1),1);
  q.step(1/HZ);
  assert.equal(q.deploy(1,{x:280,y:570}),0);
  assert.equal(q.depth(1),1);
});

test('a natural battle ending clears every pending leg without recording phantom commands',()=>{
  const config=skirmish('first'),sim=recordBattle(config),q=createOrders(sim);
  q.order(0,'move',{x:1600,y:1000});
  for (let i=0;i<MAX_WAYPOINTS;++i) q.append(0,'move',{x:i%2?1600:0,y:i%2?1000:0});
  q.step(sim.duration);
  assert.ok(sim.reason);
  assert.equal(q.depth(0),0);
  assert.equal(q.order(0,'auto'),0);
  assert.equal(q.append(0,'move',second),0);
  assert.equal(q.step(1),0);
  assert.deepEqual(sim.events,[]);
  const {inputs}=replayCheck(config,sim);
  assert.ok(inputs.every(i=>i.command==='move' && i.tick<Math.round(sim.time*HZ)));
});
