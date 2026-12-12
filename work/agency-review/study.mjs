import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {run,round} from './engine.mjs';

const version=JSON.parse(readFileSync(new URL('scratch/package.json',import.meta.url))).version;
assert.equal(version,'0.16.0');
const wasm=createHash('sha256').update(readFileSync(new URL('scratch/work/helm/helm.wasm',import.meta.url))).digest('hex');

const move=(id,point)=>[id,'move',point];
const auto=['fleet','auto'], ability=['fleet','ability'];
const relay=[move('fleet',0)];
const contact=(open,delay=.5,command=ability)=>({open,then:[command],delay});

// The actual Flight school prompt pauses and suggests the nearest red
// ship to A. In the stock deployment that ship is Kestrel 1.
const school={
  open:[move(1,0),[1,'ability'],[2,'escort',1]],lesson:true,
  then:sim=>{
    const d=u=>Math.hypot(u.x-sim.points[0].x,u.y-sim.points[0].y);
    const nearest=sim.ships.filter(u=>u.side&&u.alive).sort((a,b)=>d(a)-d(b))[0];
    assert.equal(nearest.name,'Kestrel 1');
    return [['fleet','focus',nearest.id]];
  },
};
const rescue={...school,alert:u=>u.id===1?[[u.id,'auto']]:[]};
const flank=[move(0,0),move(5,2)];
const stage=(x=450,y=500)=>[move('fleet',[x,y])];

const plans={
  first:{
    captains:[],school,rescue,
    move:relay,skillsOnContact:contact(relay),
  },
  divide:{
    captains:[],wanderer:[move(5,2)],advance:[ [5,'attackMove',2] ],
    scouts:flank,scoutsWithSlipstream:[...flank,[[0,5],'ability']],
    scoutsLateSlipstream:contact(flank,.5,[[0,5],'ability']),
    allThree:[...flank,move([1,2,3,4],1)],
    splitWings:[move([0,1,2],0),move([3,4,5],2)],
  },
  siege:{
    captains:[],straight:[move('fleet',[800,500])],
    wideNorth:[['fleet','attackMove',[800,200]]],
    regroup:[['fleet','regroup']],stage:stage(),release:contact(stage(),1,auto),
  },
  gate:{
    captains:[],move:relay,advance:[['fleet','attackMove',0]],
    early:[...relay,ability],skillsOnContact:contact(relay),tooLate:contact(relay,2),
  },
};

function summary(r) {
  return {
    outcome:(r.won?'win ':'loss ')+r.reason,seconds:r.time,hull:r.hull,
    hullTotal:r.remaining[0],score:r.score,used:r.activations.length,firstContact:r.first,
    commands:r.commands.map(([time,ids,action,target])=>[round(time),ids,action,target]),
    firstAlert:r.alarms[0],service:r.crew,
    captures:r.events.filter(e=>e[0]==='capture').map(([,p,side,t])=>[t,'ABC'[p],side?'red':'blue']),
    lost:r.events.filter(e=>e[0]==='destroy'&&!e[2]).map(([,id,,t])=>[t,id]),
  };
}

const reports={};
for (const [key,choices] of Object.entries(plans)) {
  reports[key]={};
  for (const [name,script] of Object.entries(choices))
    reports[key][name]=summary(run(key,script));
}
const pilots=[];
for (const leader of [0,1,2]) for (const seed of ['ASTERION','SOLACE','MORNING']) {
  const row={leader,seed};
  for (const name of ['captains','move','skillsOnContact']) {
    const r=run('gate',plans.gate[name],{leader,seed});
    assert.equal(r.won,true);
    row[name]=[r.crew.length,r.remaining[0]];
  }
  assert.equal(row.skillsOnContact[0],4);
  assert(row.move[0]<4);
  assert(row.skillsOnContact[1]>row.captains[1]);
  pilots.push(row);
}

// A few plausible variations in speed, reaction time and placement.
const flightTiming=[.5,1,2,4].map(speed=>{
  const test=plan=>{
    const r=run('first',plan,{dt:speed/60});
    return [r.hull[1],r.hull.filter(Boolean).length];
  };
  return {speed,school:test(school),rescue:test(rescue)};
});
const stageOffsets=[[450,500],[425,500],[475,500],[450,475],[450,525],[400,500],[500,500]].map(([x,y])=>{
  const open=stage(x,y),hold=run('siege',open);
  const atDelays=[0,.5,1,1.5,2].map(delay=>{
    const release=run('siege',contact(open,delay,auto));
    if(delay>0) assert(release.won);
    return release.won ? release.hull.filter(Boolean).length : 0;
  });
  return {x,y,holdWin:hold.won,atDelays};
});
const skillWindow=[0,.5,1,1.5,2].map(delay=>{
  const r=run('gate',contact(relay,delay));
  return {delay,persistentHull:r.remaining[0],tempest:r.hull[3]};
});
assert.deepEqual(reports.divide.captains.score,[52,70]);
assert.deepEqual(reports.divide.wanderer.score,[70,11]);
assert.equal(reports.divide.allThree.used,0);
assert.equal(reports.first.rescue.hull[1],12);
assert.equal(reports.siege.release.hullTotal,1091);
assert.equal(reports.gate.skillsOnContact.hullTotal,416);
console.log(JSON.stringify({version,wasm,reports,pilots,flightTiming,stageOffsets,skillWindow},null,2));
