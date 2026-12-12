import assert from 'node:assert/strict';
import {builds,ARENAS,SKIRMISHES,skirmish,fixture,config,targets,check,distance,round,off,hash} from './fixtures.mjs';

const versions=['base','local'];
const scenarios=['original','relay','edge','terrain','scale','angles'];

function sail(version,arena,n,target) {
  const {sim,ids,team}=fixture(version,arena,n);
  assert.equal(sim.order(ids,'move',target),ids.length);
  sim.step(40);
  const far=()=>team.filter(u=>off(u)>2*u.r).length;
  const miss40=team.filter(u=>off(u)>8).length,far40=far();
  sim.step(50);
  return {miss40,far40,far90:far(),over100:team.filter(u=>off(u)>100).length};
}

function sweep(set) {
  const nShips=set==='scale'?[48,107]:set==='angles'?[24,72,107]:[3,6,12,18,'heavy'];
  const tally={
    plans:0,slots:0,hull:0,rock:0,border:0,invalid:0,affectedShips:0,
    untouchedValid:0,localMoved:0,maxFromIdeal:0,wholeMoved:0,wholeFailed:0,
  };
  const movement={base:{},local:{},improved:0,worse:0};
  const route=['original','relay','edge'].includes(set);
  for (const arena of Object.keys(ARENAS)) for (const n of nShips) {
    const {sim,ids}=fixture('base',arena,n);
    const local=fixture('local',arena,n).sim;
    const shift=fixture('shift',arena,n).sim;
    const ideal=builds.base.make({...config(arena,n),rocks:[]});
    for (const target of targets(set,arena)) {
      const previous=sim.preview(ids,'move',target);
      const proposed=local.preview(ids,'move',target);
      const before=check(sim,previous);
      assert.equal(proposed.length,ids.length);
      assert(check(local,proposed).ok);
      tally.plans++;
      tally.slots+=ids.length;
      if (before.ok) {
        assert.deepEqual(proposed,previous);
        tally.untouchedValid++;
        continue;
      }
      tally.hull+=+(before.hull<=0);
      tally.rock+=+(before.rock<-.001);
      tally.border+=+(before.border<-.001);
      tally.invalid++;
      tally.affectedShips+=ids.length;
      const raw=ideal.preview(ids,'move',target), whole=shift.preview(ids,'move',target);
      if (!whole.length) tally.wholeFailed++;
      else {
        assert(check(shift,whole).ok);
        tally.wholeMoved+=whole.filter((p,i)=>distance(p,previous[i])>.001).length;
      }
      for (const [i,p] of proposed.entries()) {
        const old=previous[i];
        assert.equal(p.id,old.id);
        assert.equal(p.heading,old.heading);
        if (!distance(p,old)) continue;
        const r=sim.ships[p.id].r;
        // Every modified position was physically in conflict originally.
        assert(sim.rocks.some(b=>distance(old,b)<r+b.r+.001) ||
          previous.some((q,j)=>i!==j && distance(old,q)<r+sim.ships[q.id].r+.001));
        tally.localMoved++;
        tally.maxFromIdeal=Math.max(tally.maxFromIdeal,distance(p,raw[i]));
      }
      if (!route) continue;
      const results=versions.map(v=>sail(v,arena,n,target));
      movement.improved+=+(results[1].far90<results[0].far90);
      movement.worse+=+(results[1].far90>results[0].far90);
      for (const [i,v] of versions.entries()) for (const [k,count] of Object.entries(results[i]))
        movement[v][k]=(movement[v][k]??0)+count;
    }
  }
  tally.maxFromIdeal=round(tally.maxFromIdeal);
  return {...tally,...(route?{movement}:{})};
}

function battle(version,cfg,order,target) {
  const b=builds[version].make(cfg);
  if (order) {
    const ids=b.ships.filter(u=>!u.side).map(u=>u.id);
    assert.equal(b.order(ids,order,target),ids.length);
  }
  b.step(b.duration);
  return {winner:b.winner,reason:b.reason,time:round(b.time),
    state:hash(JSON.stringify([b.ships,b.winner,b.reason,b.time,b.points,b.score]))};
}

function combat() {
  const standard={matches:0,changed:[],flips:[]}, customs={matches:0,changed:[],flips:[]};
  function pair(group,label,cfg,order,target) {
    const [a,b]=versions.map(v=>battle(v,cfg,order,target));
    group.matches++;
    if (a.state!==b.state) group.changed.push(label);
    if (a.winner!==b.winner) group.flips.push({label,from:a.winner,to:b.winner});
    if (!order) assert.equal(a.state,b.state);
  }
  for (const key of Object.keys(SKIRMISHES)) {
    const cfg=skirmish(key);
    for (const order of [null,'move','attackMove'])
      pair(standard,key+'/'+(order??'auto'),cfg,order,cfg.points[0]??{x:800,y:500});
  }
  for (const [arena,n] of [['forks',18],['shadow',12],['haven','heavy']]) {
    for (const red of [SKIRMISHES.divide.red,SKIRMISHES.passage.red]) {
      const cfg=config(arena,n,red);
      const {x,y}=cfg.points[0]??{x:800,y:500};
      for (const formation of ['line','wedge','column','loose']) for (const order of ['move','attackMove'])
        pair(customs,[arena,n,red.length,formation,order].join('/'),cfg,order,{x,y,formation});
    }
  }
  return {standard,customs};
}

const output={
  builds:Object.fromEntries(Object.entries(builds).map(([v,{hash,bytes}])=>[v,{hash,bytes}])),
  courses:Object.fromEntries(scenarios.map(name=>[name,sweep(name)])),
  combat:combat(),
};
assert.equal(output.courses.original.invalid,34);
assert.equal(output.courses.original.localMoved,77);
console.log(JSON.stringify(output,null,2));
