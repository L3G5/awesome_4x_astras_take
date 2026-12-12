import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import * as baseline from '../helm/helm.js?baseline';
import * as candidate from '../helm/helm.js?candidate';
import {createOrders} from '../orders/waypoints.js';
import {ARENAS, SKIRMISHES, skirmish} from '../../src/battle/scenarios.js';

const {FORMATIONS, HZ} = baseline;
const sum = data=>createHash('sha256').update(data).digest('hex');
const binary = path=>readFileSync(new URL(path,import.meta.url));
const before = binary('scratch/base/helm.wasm');
const after = binary(process.argv.includes('--second-pass') ? 'scratch/team/helm.wasm' : 'scratch/helm.wasm');
await baseline.initHelm(before);
await candidate.initHelm(after);
const paired = run=>({before:run(baseline.createBattleSync), after:run(candidate.createBattleSync)});
const round = n=>Math.round(n*10)/10;
const dist = (u,v)=>Math.hypot(u.x-v.x,u.y-v.y);
const off = u=>Math.hypot(u.x-u.tx,u.y-u.ty);
const far = u=>off(u)>2*u.r;
const east = {x:1360,y:500,formation:'column'};
const sizes = {
  3:['scout','frigate','cruiser'],
  6:SKIRMISHES.divide.blue,
  12:SKIRMISHES.passage.blue,
  18:[...SKIRMISHES.divide.blue,...Array(12).fill('frigate')],
  heavy:Array(18).fill('cruiser'),
};

function custom(arena,n,red=SKIRMISHES.divide.red) {
  return skirmish('custom',{blue:sizes[n],red,enemy:2,arena});
}

// Preserve the arena, starting positions and ship stats. Park a harmless red
// colony in the far corner to keep the clock running after an early capture.
function course(make, arena='shadow', n=18) {
  const cfg = custom(arena,n,['colony']);
  Object.assign(cfg,{ai:[true,false],goal:0,duration:100});
  Object.assign(cfg.ships.at(-1),{x:1570,y:962,speed:0,damage:0,hp:1e5});
  const b = make(cfg), orders = createOrders(b), team = b.ships.slice(0,-1);
  return {b,orders,team,ids:team.map(u=>u.id)};
}

function minGap(team, obstacles=team) {
  let closest = Infinity;
  for (let i=0; i<team.length; i++) {
    const u=team[i], count=team===obstacles ? i : obstacles.length;
    for (let j=0; j<count; j++) {
      const v=obstacles[j], dx=u.x-v.x, dy=u.y-v.y;
      closest=Math.min(closest,Math.sqrt(dx*dx+dy*dy)-u.r-v.r);
    }
  }
  return closest;
}

const describe = u=>({
  id:u.id, at:[round(u.x),round(u.y)], target:[round(u.tx),round(u.ty)],
  distance:round(off(u)), velocity:[round(u.vx),round(u.vy)],
});

function direct(make,arena,n,target) {
  const {b,team,ids,orders}=course(make,arena,n);
  const slots=b.preview(ids,'move',target).map(p=>({...p,r:team[p.id].r}));
  assert.equal(slots.length,ids.length);
  assert.equal(orders.order(ids,'move',target),ids.length);
  for (const p of slots) {
    assert.equal(p.x,team[p.id].tx);
    assert.equal(p.y,team[p.id].ty);
  }
  const gaps = {slot:minGap(slots),slotRock:minGap(slots,b.rocks),rock:0,hull:0};
  let overlapTicks=0, longest=0;
  for (let tick=0; tick<40*HZ; ++tick) {
    b.step(1/HZ);
    const hull=minGap(team);
    gaps.rock=Math.min(gaps.rock,minGap(team,b.rocks));
    gaps.hull=Math.min(gaps.hull,hull);
    overlapTicks=hull < -1 ? overlapTicks+1 : 0;
    longest=Math.max(overlapTicks,longest);
  }
  assert.equal(b.time,40);
  assert.equal(b.reason,null);
  const behind=team.filter(far);
  const miss=team.filter(u=>off(u)>8).length;
  const track=behind.map(({x,y})=>({x,y}));
  b.step(50);
  const stranded=behind.filter((u,i)=>far(u) && dist(u,track[i])<3);
  return {gaps, longest, miss, far:behind.length, stranded:stranded.length};
}

function courses() {
  const stats={}, regressions=[], unresolved=[];
  for (const arena of Object.keys(ARENAS)) {
    const targets=[[1360,500],[800,500]];
    if (arena==='haven') targets.push([800,244]);
    for (const [x,y] of targets) for (const n of Object.keys(sizes)) for (const formation of FORMATIONS) {
      const id=[arena,x,y,n,formation].join('/');
      const result=paired(make=>direct(make,arena,n,{x,y,formation}));
      assert.equal(result.before.gaps.slot,result.after.gaps.slot);
      const bucket=result.before.gaps.slot>0 ? 'separated' : 'overlap';
      const valid=bucket==='separated' && result.before.gaps.slotRock>-.01;
      for (const [version,r] of Object.entries(result)) {
        for (const key of [bucket, valid ? 'clear' : 'invalid',arena+'-'+(valid?'clear':'invalid')]) {
          const group=(stats[key] ??= {});
          const t=(group[version] ??= {
            runs:0,ships:0,miss:0,far:0,farRuns:0,stranded:0,
            slotInRock:0,hullOverlap:0,rockOverlap:0,longestOverlap:0,
          });
          t.runs++;
          t.ships+=sizes[n].length;
          t.miss+=r.miss;
          t.far+=r.far;
          t.farRuns+=+(r.far>0);
          t.stranded+=r.stranded;
          t.slotInRock+=+(r.gaps.slotRock < -.01);
          t.hullOverlap=round(Math.max(t.hullOverlap,-r.gaps.hull));
          t.rockOverlap=round(Math.max(t.rockOverlap,-r.gaps.rock));
          t.longestOverlap=Math.max(t.longestOverlap,r.longest);
        }
      }
      const {before,after}=result;
      if (after.far>before.far || after.miss>before.miss)
        regressions.push({id,far:[before.far,after.far],miss:[before.miss,after.miss]});
      if (bucket==='separated' && after.far) unresolved.push({id,far:after.far,stranded:after.stranded});
    }
  }
  return {stats,regressions,unresolved};
}

function taps(make) {
  const offsets=[-10,-2,-1,0,1,2,10];
  let runs=0, farRuns=0, worst=0;
  for (const dx of offsets) for (const dy of offsets) {
    const {b,team,ids,orders}=course(make);
    orders.order(ids,'move',{...east,x:east.x+dx,y:east.y+dy});
    b.step(40);
    const count=team.filter(far).length;
    farRuns+=+(count>0);
    worst=Math.max(worst,count);
    runs++;
  }
  return {runs,farRuns,worst};
}

const routes={
  direct:[east],
  north:[{...east,x:740,y:150},{...east,heading:0}],
  south:[{...east,x:780,y:780},{...east,heading:0}],
  rescue:[east],
  thereAndBack:[east,{...east,x:290}],
  boost:[east,{...east,x:290}],
  retreat:[east],
};

function signature(b) {
  return sum(JSON.stringify([b.time,b.reason,b.winner,b.score,b.ships,b.points]));
}

function route(make,name,rate=HZ,arena='shadow',n=18) {
  const {b,ids,orders,team}=course(make,arena,n);
  const [first,...rest]=routes[name];
  assert.equal(orders.order(ids,'move',first),ids.length);
  for (const leg of rest) assert.equal(orders.append(ids,'move',leg),ids.length);
  if (name==='boost') assert.equal(b.ability(ids),ids.length);
  const handoff=[];
  let member=0, previous=team.map(u=>[u.tx,u.ty]), arrived=null, far45=[];
  let overlap=0, longest=0, streak=0;
  const record=u=>name==='direct'?describe(u):u.id;
  const frames=90*rate;
  for (let frame=0; frame<frames; frame++) {
    if (name==='rescue' && frame===10*rate) {
      member=6;
      const {tx:x,ty:y}=team[member];
      assert.equal(orders.order(member,'move',{x:800,y:805}),1);
      assert.equal(orders.append(member,'move',{x,y}),1);
      previous=team.map(u=>[u.tx,u.ty]);
    }
    if (name==='retreat' && frame===24*rate)
      assert.equal(orders.order(ids,'retreat'),ids.length);
    const depth=orders.depth(member);
    orders.step(1/rate);
    if (rate===HZ) {
      const gap=minGap(team.filter(u=>u.alive));
      overlap=Math.max(overlap,-gap);
      streak=gap < -1 ? streak+1 : 0;
      longest=Math.max(longest,streak);
    }
    if (depth>orders.depth(member)) {
      const missed=team.filter(u=>(name!=='rescue'||u.id===member) &&
        Math.hypot(u.x-previous[u.id][0],u.y-previous[u.id][1])>2*u.r);
      handoff.push({time:round(b.time),far:missed.map(u=>u.id)});
      previous=team.map(u=>[u.tx,u.ty]);
    }
    if (!arrived && (name==='retreat' ? team.every(u=>u.escaped)
      : team.every(u=>u.order==='hold' && off(u)<=8 && !orders.depth(u.id)))) arrived=round(b.time);
    if (b.time===45) far45=team.filter(u=>u.alive && far(u)).map(record);
    if (b.reason) break;
  }
  const far90=team.filter(u=>u.alive && far(u)).map(record);
  return {arrived,handoff,far45,far90,overlap:round(overlap),longest,hash:signature(b)};
}

function fleetRoutes(make) {
  const samples=[];
  for (const arena of Object.keys(ARENAS)) for (const n of [6,18]) {
    for (const name of ['north','south','thereAndBack','boost','retreat']) {
      const {arrived,handoff,far90,overlap,longest}=route(make,name,HZ,arena,n);
      samples.push({id:[arena,n,name].join('/'),arrived,handoffMisses:handoff[0]?.far.length??0,
        far:far90.length,overlap,longest});
    }
  }
  return {
    routes:samples.length,completed:samples.filter(r=>r.arrived).length,
    missedHandoffs:samples.filter(r=>r.handoffMisses).map(r=>r.id),
    incomplete:samples.filter(r=>!r.arrived),
    worstOverlap:samples.toSorted((a,b)=>b.overlap-a.overlap)[0],
    longestOverlap:samples.toSorted((a,b)=>b.longest-a.longest)[0],
  };
}

function routeChecks(make) {
  return Object.fromEntries(Object.keys(routes).map(name=>{
    const {hash,...measured}=route(make,name);
    if (routes[name].length>1) for (const rate of [60,15])
      assert.equal(route(make,name,rate).hash,hash);
    return [name,measured];
  }));
}

function live(make,cfg,target,command='move') {
  const b=make(cfg), team=b.ships.filter(u=>u.side===0);
  if (target) createOrders(b).order(team.map(u=>u.id),command,target);
  // Count sustained lack of displacement only during Move, when ships
  // should keep travelling even if an opponent is in range.
  const markers=team.map(u=>({x:u.x,y:u.y,start:0,best:0}));
  while (!b.reason) {
    b.step(.1);
    for (const u of team) {
      const p=markers[u.id];
      if (u.alive && u.order==='move' && far(u) && dist(u,p)<3)
        p.best=Math.max(p.best,b.time-p.start);
      else Object.assign(p,{x:u.x,y:u.y,start:b.time});
    }
  }
  return {time:round(b.time),winner:b.winner,reason:b.reason,hash:signature(b),
    stalled:markers.flatMap((p,id)=>p.best>4 ? [{id,seconds:round(p.best)}] : [])};
}

function liveChecks() {
  const standard={};
  for (const key of Object.keys(SKIRMISHES)) {
    const cfg=skirmish(key), center=cfg.points[0]??{x:800,y:500};
    for (const [name,target,command] of [['auto'],['move',center],['advance',center,'attackMove']]) {
      const {before,after}=paired(make=>live(make,cfg,target,command));
      if (name==='auto') assert.equal(before.hash,after.hash);
      const t=standard[name]??={matches:0,identical:0,changed:[],changedWinner:[]};
      t.matches++;
      t.identical+=+(before.hash===after.hash);
      if (before.hash!==after.hash) t.changed.push(key);
      if (before.winner!==after.winner) t.changedWinner.push(key);
    }
  }
  const examples=[
    ['shadow',18,east],
    ['shadow','heavy',{...east,formation:'line'}],
    ['haven',12,{x:800,y:244,formation:'line'}],
  ];
  const matches=[];
  for (const [arena,n,target] of examples) {
    for (const red of [['colony'],['cruiser','carrier'],SKIRMISHES.divide.red,SKIRMISHES.passage.red]) {
      const cfg=custom(arena,n,red);
      const {before,after}=paired(make=>live(make,cfg,target));
      const trim=({winner,time,reason,stalled})=>({winner,time,reason,stalled});
      matches.push({id:[arena,n,red.length].join('/'),before:trim(before),after:trim(after)});
    }
  }
  return {standard,matches};
}

function abilities(make) {
  const activation=[];
  for (const arena of Object.keys(ARENAS)) {
    const {b,ids,orders,team}=course(make,arena);
    orders.order(ids,'move',east);
    orders.append(ids,'move',{...east,x:290});
    assert.equal(b.ability(ids),ids.length);
    assert.equal(b.ability(ids),0);
    orders.step(1/HZ);
    const events=b.events.filter(e=>e.type==='ability');
    assert.equal(events.length,ids.length);
    assert.deepEqual(events.map(e=>e.source),ids);
    assert(team.every(u=>u.abilityCooldown>0 && u.abilityDuration>0 && orders.depth(u.id)===1));
    const ready={};
    while (b.time<26) {
      orders.step(1/HZ);
      for (const u of team) if (!u.abilityCooldown) {
        assert.equal(b.time,u.recharge);
        ready[u.type]=b.time;
        assert.equal(b.ability(u.id),1);
      }
    }
    activation.push({arena,count:events.length,ready});
  }

  function dash(boost) {
    const {b,orders,team}=course(make,'breach',3);
    const scout=team[0], origin={...scout};
    orders.order(0,'move',{x:1200,y:scout.y});
    if (boost) b.ability(0);
    b.step(.6);
    return round(dist(scout,origin));
  }
  const boost={normal:dash(false),slipstream:dash(true)};
  assert(boost.slipstream > 1.7*boost.normal);

  const cfg=custom('breach',6,['colony']);
  cfg.ai=[false,false];
  for (const u of cfg.ships) u.shield=0;
  const support=make(cfg);
  assert.equal(support.ability(2),1);
  support.step(1);
  const shields=support.ships.map(u=>round(u.shield));
  assert.deepEqual(shields,[0,10,10,10,0,0,0]);
  return {activation,boost,shields};
}

const results={
  wasm:{before:sum(before),after:sum(after)},
  courses:courses(),taps:paired(taps),routes:paired(routeChecks),
  fleetRoutes:paired(fleetRoutes),live:liveChecks(),abilities:paired(abilities),
};
assert.equal(results.routes.before.direct.arrived,null);
assert(results.routes.after.direct.arrived<25);
assert.equal(results.routes.after.north.arrived,results.routes.before.north.arrived);
assert.equal(results.taps.after.farRuns,0);
console.log(JSON.stringify(results,null,2));
