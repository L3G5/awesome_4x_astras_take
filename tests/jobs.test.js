import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { assertCampaign } from '../work/saves/check.js';
import { initHelm } from '../work/helm/helm.js';
import { createCampaign, output, forecast, blueprint, navy, slots, stats, workTurns } from '../src/campaign/state.js';
import { perform } from '../src/campaign/actions.js';
import { endTurn, dismissReport } from '../src/campaign/turns.js';
import { autoConflict } from '../src/campaign/conflict.js';
import { jobCapacity, jobsFor, manualPlan, FOCUS, population, SPECIALISTS, validStaff } from '../src/campaign/workforce.js';
import { transfer, staffPreview, gains, buildingImpact, replacementForecast, bestIncomeColony } from '../src/campaign/employment.js';

await initHelm();
const restore=s=>assertCampaign(JSON.parse(JSON.stringify(s)));
const step=(s,type,details={})=>{
  const result=perform(s,{type,...details});
  assert.ok(result.ok,result.message);
};
function advance(s) {
  assert.ok(endTurn(s));
  while(s.pending || s.report) {
    if(s.pending) autoConflict(s);
    if(s.report) dismissReport(s);
  }
  restore(s);
}
const draft=(focus,world=0)=>({world,plan:{focus}});

test('all automatic priorities assign every worker and obey job limits across population, charters and buildings',()=>{
  const s=createCampaign(),w=s.worlds[0];
  assert.deepEqual(jobsFor(w),{clerk:2,grower:0,engineer:0,miner:1,researcher:1,broker:0,dispatcher:0,fabricator:0,metallurgist:0,astronomer:0});
  assert.deepEqual(output(s,w),{credits:12,ore:10,science:8,work:8,growth:24,administration:0});
  for(const charter of [null,'learning','industry']) for(const pop of [1,2,3,4,5,6,7,8,9,10,14,20]) {
    for(let mask=0;mask<64;mask++) {
      const buildings=['mine','yard','lab','market','bastion','beacon'].filter((_,i)=>mask&(1<<i));
      if(pop>10) buildings.push('refinery','habitat','observatory','relay');
      const colony={...w,pop,buildings,charter};
      const cap=jobCapacity(colony);
      for(const focus of Object.keys(FOCUS).filter(k=>k!=='manual')) {
        const jobs=jobsFor(colony,{focus});
        assert.equal(Object.values(jobs).reduce((a,b)=>a+b),pop);
        assert.ok(Object.entries(jobs).every(([key,n])=>Number.isInteger(n)&&n>=0&&n<=cap[key]));
        if(focus==='growth') assert.equal(jobs.grower,Math.min(2,pop));
        assert.ok(validStaff(colony,manualPlan(jobs)));
        assert.deepEqual(jobsFor(colony,manualPlan(jobs)),jobs);
      }
    }
  }
});

test('a manual plan is free, copied on application, validated on input and leaves new arrivals as clerks',()=>{
  const s=createCampaign(),w=s.worlds[0];
  s.factions[0].orders=0;
  const prior=structuredClone(s);
  let plan=transfer(w,null,'grower',1);
  plan=transfer(w,plan,'grower',1);
  assert.equal(transfer(w,plan,'engineer',1),null);
  assert.equal(transfer(w,plan,'broker',1),null);
  assert.equal(transfer(w,plan,'miner',-2),null);
  assert.deepEqual(s,prior);
  step(s,'jobs',{world:0,plan});
  plan.jobs.grower=99;
  assert.equal(w.staff.jobs.grower,2);
  assert.deepEqual(s.factions,prior.factions);
  assert.equal(staffPreview(s,w).turns,2);
  const saved=restore(s);
  const restored=saved.worlds[0];
  advance(saved);advance(saved);
  assert.equal(restored.pop,5);
  assert.equal(restored.growth,20);
  assert.equal(jobsFor(restored).clerk,1);
  assert.equal(jobsFor(restored).grower,2);
  step(saved,'jobs',draft('balanced'));
  assert.equal(restored.staff,undefined);
});

test('impossible positions, edits to rival colonies and stale plans are rejected without side effects',()=>{
  const s=createCampaign();
  const w=s.worlds[0],plan=manualPlan(jobsFor(w));
  const old=structuredClone(s);
  for(const bad of [null,{},'forge',{focus:'other'},{focus:'manual',jobs:[]},
    ...[...SPECIALISTS.map(k=>[k,999]),['miner',-1],['researcher',.5],['engineer','2'],['unknown',1],['broker',1]]
      .map(([key,n])=>({focus:'manual',jobs:{...plan.jobs,[key]:n}})),
    {focus:'manual',jobs:{...plan.jobs,engineer:2,grower:2}}]) {
    assert.equal(perform(s,{type:'jobs',world:0,plan:bad}).ok,false);
    if(bad!=null) {
      const invalid=structuredClone(s);
      invalid.worlds[0].staff=bad;
      assert.throws(()=>assertCampaign(invalid),/job assignments/);
    }
    assert.deepEqual(s,old);
  }
  assert.equal(perform(s,{type:'jobs',world:7,plan}).ok,false);
  assert.equal(perform(s,{type:'jobs',world:1,plan}).ok,false);
  assert.deepEqual(s,old);
  w.buildings=[];
  assert.equal(perform(s,{type:'jobs',world:0,plan}).ok,false);
});

test('growth opens a slot and remains productive past eight on manual and automatic plans',()=>{
  for(const manual of [false,true]) {
    const s=createCampaign(),w=s.worlds[0];
    w.pop=5;w.growth=90;
    const plan=manual?manualPlan(jobsFor(w,{focus:'growth'})):{focus:'growth'};
    step(s,'jobs',{world:0,plan});
    assert.equal(slots(s,w),3);
    advance(s);
    assert.equal(slots(s,w),4);
    assert.equal(w.pop,6);
    w.pop=7;w.growth=99;
    const previous=output(s,w).growth;
    advance(s);
    assert.equal(w.pop,8);
    assert.ok(output(s,w).growth>0 && output(s,w).growth<previous);
    assert.equal(jobsFor(w).grower,2);
    assert.equal(w.staff.focus,manual?'manual':'growth');
    assert.ok(population(w)>8);
    restore(s);
  }
});

test('a new building can open jobs while replacing an existing workplace returns the workers safely',()=>{
  const s=createCampaign(),w=s.worlds[0],f=s.factions[0];
  w.buildings.push('market');
  f.tech.push('physics','guilds');
  assert.equal(jobCapacity(w).broker,2);
  assert.match(blueprint(s,w,'market').effect,/\+7 credits/);
  assert.match(blueprint(s,w,'lab').effect,/\+6 science/);
  step(s,'jobs',{world:0,plan:manualPlan(jobsFor(w,{focus:'credits'}))});
  const before=output(s,w);
  const preview=gains(s,w,{key:'lab'},'market');
  assert.deepEqual(preview,{credits:-13,science:6});
  step(s,'build',{world:0,key:'lab',replace:'market'});
  while(w.project) advance(s);
  assert.equal(jobsFor(w).broker,0);
  assert.equal(w.staff.jobs.broker,0);
  assert.equal(jobCapacity(w).researcher,3);
  const after=output(s,w);
  for(const key of Object.keys(preview)) assert.equal(after[key]-before[key],preview[key]);
  assert.equal(w.pop,4);
  restore(s);
});

test('a job draft can change this turn’s technology and both construction forecasts',()=>{
  const s=createCampaign({leader:1});
  step(s,'jump',{fleet:2,world:1});
  step(s,'settle',{fleet:2,charter:'learning'});
  step(s,'research',{key:'bios'});
  for(let i=1;i<=4;i++) {
    if(i===3) step(s,'research',{key:'forge'});
    if(i===4) step(s,'build',{world:1,key:'lab'});
    advance(s);
  }
  const [home,iris]=s.worlds;
  assert.equal(blueprint(s,home,'frigate').turns,1);
  step(s,'build',{world:0,key:'frigate'});
  assert.equal(staffPreview(s,home).project,1);
  assert.equal(workTurns(s,iris,iris.project.remaining),1);
  const before=structuredClone(s);
  const draft=staffPreview(s,iris,{focus:'credits'});
  assert.equal(draft.empire.finishing,null);
  assert.equal(draft.project,2);
  assert.deepEqual(s,before);
  step(s,'jobs',{world:1,plan:{focus:'credits'}});
  advance(s);advance(before);
  assert.ok(iris.project);
  assert.equal(before.worlds[1].project,null);
  assert.equal(before.worlds[0].project,null);
  assert.equal(before.factions[0].tech.includes('forge'),true);
});

test('ship upkeep, the crew at risk and two ways to rescue it match the actual economy',()=>{
  const s=assertCampaign(JSON.parse(readFileSync(new URL('../work/economy/crew.json',import.meta.url))));
  const w=s.worlds[0];
  const {atRisk,shortfall}=forecast(s);
  assert.equal(shortfall,5);
  assert.equal(atRisk.name,'Peregrine');
  assert.equal(bestIncomeColony(s).gain,8);
  const paid=restore(s),keepResearch=restore(s);
  step(paid,'jobs',draft('credits'));
  assert.equal(forecast(paid).net,2);
  assert.equal(forecast(paid).atRisk,null);
  const manual=transfer(w,{focus:'credits'},'researcher',1);
  step(keepResearch,'jobs',{world:0,plan:manual});
  assert.equal(stats(keepResearch).credits,0);
  assert.equal(stats(keepResearch).science,stats(s).science);
  advance(s);advance(paid);advance(keepResearch);
  const found=state=>navy(state).some(t=>t.ships.some(u=>u.uid===atRisk.uid));
  assert.ok(found(paid)&&found(keepResearch)&&!found(s));
  assert.equal(paid.factions[0].credits,3);
  assert.equal(keepResearch.factions[0].credits,1);
});
test('projected first hire and sixth slot account for research, new jobs and construction',()=>{
  for(const focus of Object.keys(FOCUS)) for(const charter of ['industry','learning']) {
    // Hold diplomatic conditions fixed while comparing against real turns.
    const s=createCampaign({leader:1,level:'calm'});
    step(s,'jump',{fleet:2,world:1});
    step(s,'settle',{fleet:2,charter});
    step(s,'research',{key:'bios'});
    step(s,'build',{world:1,key:'lab'});
    step(s,'build',{world:0,key:'market'});
    const home=s.worlds[0],iris=s.worlds[1];
    if(focus!=='balanced') step(s,'jobs',{world:0,plan:focus==='manual'?transfer(home,null,'grower',1):{focus}});
    const snap=structuredClone(s);
    const predictions=[home,iris].map(w=>staffPreview(s,w));
    assert.deepEqual(s,snap);
    const days=Math.max(...predictions.map(p=>p.milestone));
    assert.ok(days>=2 && days<=10);
    for(let t=1;t<=days;t++) {
      advance(s);
      for(const [i,p] of predictions.entries()) {
        const site=s.worlds[i],initial=snap.worlds[i];
        if(t<p.project) assert.ok(site.project);
        if(t===p.project) assert.equal(site.project,null);
        if(t<p.turns) assert.equal(site.pop,initial.pop);
        if(t===p.turns) {
          assert.equal(site.pop,initial.pop+1);
          assert.deepEqual(jobsFor(site),p.nextJobs);
          assert.deepEqual(output(s,site),p.after);
        }
        if(t<p.milestone) assert.equal(slots(s,site),3);
        if(t===p.milestone) assert.equal(slots(s,site),4,`${charter}, ${focus}, ${site.name}, turn ${s.turn}`);
      }
    }
  }
});

test('rescuing settlers preserves fractional growth and leaves growers employed',()=>{
  const s=createCampaign({seed:'22',leader:1});
  const home=s.worlds[0];
  step(s,'jump',{fleet:3,world:1});
  step(s,'jump',{fleet:3,world:6});
  step(s,'jobs',draft('growth'));
  step(s,'jump',{fleet:2,world:1});
  step(s,'settle',{fleet:2,charter:'learning'});
  step(s,'research',{key:'bios'});
  for(let i=0;i<6;i++) advance(s);
  assert.ok(population(home)>7);
  assert.equal(home.staff.focus,'growth');
  const start=population(home);
  const before=staffPreview(s,home);
  step(s,'discover',{world:6,choice:0});
  assert.equal(population(home),Number((start+2).toFixed(2)));
  assert.equal(jobsFor(home).grower,2);
  const after=staffPreview(s,home);
  assert.equal(after.rates.work,before.rates.work+2+3*(after.jobs.engineer-before.jobs.engineer));
  assert.ok(after.rates.credits>=before.rates.credits+2);
  assert.ok(after.turns>0);
  assert.ok(after.rates.growth>0 && after.rates.growth<before.rates.growth);
  restore(s);
});
test('a project separates the yield of the structure and any workers moving into it',()=>{
  const s=createCampaign(),w=s.worlds[0],plan=blueprint(s,w,'market');
  assert.deepEqual(buildingImpact(s,w,plan),{
    total:{credits:9},structure:{credits:3},workers:{credits:6},moves:{broker:2,clerk:-2},
  });
  step(s,'jobs',{world:0,plan:manualPlan(jobsFor(w))});
  assert.deepEqual(buildingImpact(s,w,plan),{
    total:{credits:3},structure:{credits:3},workers:{},moves:{},
  });
});

test('only Admiral brings forward the early escort, paying the ordinary construction cost',()=>{
  for(const level of ['standard','calm','fierce']) {
    const s=createCampaign({level});
    advance(s);advance(s);
    for(let id=1;id<=3;id++) {
      const project=s.worlds.find(w=>w.home===id).project;
      const key=level==='fierce'?'frigate':'colony';
      assert.equal(project.key,key);
      const price=blueprint(s,s.worlds.find(w=>w.home===id),key,id);
      assert.equal(project.credits,price.credits);
      assert.equal(project.ore,price.ore);
      assert.equal(project.remaining,price.work-8);
    }
  }
});
test('the sixth arrival can keep a workplace on the very tick a fallback project finishes',()=>{
  const load=()=>restore(JSON.parse(readFileSync(new URL('../work/growth-review/opening.json',import.meta.url),'utf8')));
  const start=load(),w=start.worlds[0];
  const plan=blueprint(start,w,'lab',0,'market');
  assert.equal(plan.turns,2);
  const proposal=replacementForecast(start,w,plan,'market');
  assert.deepEqual(proposal.total,{credits:6,work:1,science:2,growth:-12});
  assert.deepEqual(proposal.moves,{broker:1});
  assert.equal(proposal.pop,6);
  assert.equal(proposal.kept,true);
  assert.equal(proposal.newPopulationSlot,true);
  assert.deepEqual(start, load());
  step(start,'build',{world:0,key:'lab',replace:'market'});
  const original=restore(start);
  for(const focus of ['growth','balanced','science','ore','work','credits']) {
    const s=restore(start),world=s.worlds[0];
    const p=staffPreview(s,world,{focus});
    if(focus==='balanced' || focus==='growth') {
      assert.equal(p.project,2);
      assert.equal(p.completion.kept,focus==='growth');
      assert.equal(p.completion.rates.credits,focus==='growth'?23:13);
    }
    if(focus!=='growth') step(s,'jobs',draft(focus));
    const finish=s.turn+p.project;
    while(world.project) advance(s);
    assert.equal(s.turn,finish);
    const q=p.completion;
    assert.equal(q.kept,world.buildings.includes('market'));
    assert.equal(q.pop,world.pop);
    assert.deepEqual(q.jobs,jobsFor(world));
    assert.deepEqual(q.rates,output(s,world));
    assert.ok(s.history.some(entry=>entry.text.includes(q.kept?'kept Exchange':'Replaced Exchange')));
  }
  assert.deepEqual(start,original);
});

test('a fallback forecast respects research and the remaining construction, including a last-tick extra slot',()=>{
  for(const study of ['forge','physics','guilds']) {
    const s=createCampaign(),w=s.worlds[0],f=s.factions[0];
    w.buildings.push('market');
    f.tech.push('bios','drive');
    f.research=study;
    f.science=75;
    const plan=blueprint(s,w,'lab',0,'mine');
    step(s,'build',{world:0,key:'lab',replace:'mine'});
    w.project.remaining=8;
    const projected=replacementForecast(s,w,plan,'mine');
    assert.equal(projected.elapsed,1);
    assert.equal(projected.newPopulationSlot,false);
    assert.equal(projected.newTechSlot,study==='forge');
    assert.equal(projected.kept,study==='forge');
    assert.deepEqual(projected.rates,staffPreview(s,w).completion.rates);
    advance(s);
    assert.equal(w.project,null);
    assert.deepEqual(projected.rates,output(s,w));
    assert.equal(projected.kept,w.buildings.includes('mine'));
  }
});
