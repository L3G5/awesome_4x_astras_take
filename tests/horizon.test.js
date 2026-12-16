import test from 'node:test';
import assert from 'node:assert/strict';
import { initHelm } from '../work/helm/helm.js';
import { assertCampaign } from '../work/saves/check.js';
import { readLink, campaignLink } from '../src/links.js';
import { TECH, RANKS } from '../src/campaign/catalog.js';
import { perform } from '../src/campaign/actions.js';
import { jobsFor, manualPlan } from '../src/campaign/workforce.js';
import { buildingImpact, staffPreview } from '../src/campaign/employment.js';
import { endTurn } from '../src/campaign/turns.js';
import { vessel } from '../src/campaign/conflict.js';
import { createCampaign, forecast, navy, orderBudget, output, researchOptions, slots, stats } from '../src/campaign/state.js';

await initHelm();
const reload=s=>assertCampaign(JSON.parse(JSON.stringify(s)));
function act(s,action) {
  const result=perform(s,action);
  assert.ok(result.ok,result.message);
}

test('each final pair stays switchable until one side completes, then the alternative closes',()=>{
  const forks=Object.entries(TECH).filter(([,t])=>t.excludes);
  assert.equal(forks.length,8);
  for(const [key,{excludes,cost}] of forks) {
    const s=createCampaign(),f=s.factions[0];
    assert.equal(TECH[excludes].excludes,key);
    f.tech=Object.keys(TECH).filter(k=>!TECH[k].excludes);
    f.science=cost;
    act(s,{type:'research',key:excludes});
    act(s,{type:'research',key});
    assert.equal(f.science,cost);
    endTurn(s);
    assert.ok(f.tech.includes(key));
    assert.equal(perform(s,{type:'research',key:excludes}).ok,false);
    assert.ok(researchOptions(reload(s)).find(t=>t.key===excludes).blocked);
    f.tech.push(excludes);
    assert.throws(()=>reload(s),/research path/);
  }
});

test('fractional populations pool across borders and extra orders only arrive at refresh',()=>{
  const s=createCampaign(),f=s.factions[0];
  const [a,b]=s.worlds;
  Object.assign(a,{pop:6,growth:50});
  Object.assign(b,{owner:0,pop:5,growth:49});
  assert.equal(stats(s).population,11.99);
  assert.equal(orderBudget(s).total,4);
  const score=stats(s).score;
  b.growth++;
  assert.equal(stats(s).score,score+1);
  assert.equal(orderBudget(s).total,5);
  assert.equal(f.orders,4);
  assert.equal(f.issued,4);
  f.marks=2;
  for(const w of s.worlds.slice(2,4)) Object.assign(w,{owner:0,pop:2});
  assert.equal(forecast(s).orders.total,7);
  endTurn(s);
  assert.equal(f.issued,7);
  assert.equal(f.orders,7);
  assert.equal(orderBudget(s,0,[{...a,pop:48,growth:0}]).people,3);
});

test('dispatchers count only toward next orders and cannot mint actions through reassignment',()=>{
  const s=createCampaign(),w=s.worlds[0],f=s.factions[0];
  w.buildings.push('relay');
  w.pop=6;
  w.staff=manualPlan({});
  const before=stats(s),plan=manualPlan({dispatcher:1});
  const preview=staffPreview(s,w,plan);
  assert.equal(preview.empire.orders.total,5);
  assert.equal(preview.empire.orders.staff,6);
  assert.equal(orderBudget(s).total,4);
  act(s,{type:'jobs',world:0,plan});
  assert.equal(stats(s).population,before.population);
  assert.equal(stats(s).score,before.score);
  assert.equal(f.orders,4);
  endTurn(s);
  assert.equal(f.orders,5);
  act(s,{type:'jobs',world:0,plan:manualPlan({})});
  act(s,{type:'jobs',world:0,plan});
  assert.equal(f.orders,5);
});

test('growth at ten workers saves a fallback building on completion and awards milestone XP',()=>{
  const s=createCampaign(),w=s.worlds[0];
  Object.assign(w,{pop:9,growth:99,staff:{focus:'growth'},buildings:['yard','mine','market','lab']});
  s.factions[0].tech=['bios','habitat'];
  act(s,{type:'build',world:0,key:'habitat',replace:'market'});
  w.project.remaining=1;
  const before=output(s,w).growth;
  const preview=staffPreview(s,w);
  assert.equal(preview.milestone,1);
  assert.equal(preview.completion.kept,true);
  endTurn(s);
  assert.equal(w.pop,10);
  assert.equal(slots(s,w),5);
  assert.ok(w.buildings.includes('market') && w.buildings.includes('habitat'));
  assert.ok(output(s,w).growth>before);
  assert.ok(jobsFor(w).fabricator>0);
  assert.equal(s.admiral.xp,1);
  reload(s);
});

test('a version-one manual colony keeps its original jobs and can switch to new specialists',()=>{
  const s=createCampaign(),w=s.worlds[0];
  delete s.factions[0].species;
  for(const f of s.factions) delete f.issued;
  w.staff={focus:'manual',jobs:{miner:1,researcher:1,grower:0,engineer:1,broker:0}};
  const restored=reload(s),world=restored.worlds[0];
  assert.deepEqual(jobsFor(world),jobsFor(w));
  assert.equal(jobsFor(world).dispatcher,0);
  world.buildings.push('refinery','observatory');
  act(restored,{type:'jobs',world:0,plan:manualPlan({metallurgist:2,astronomer:2})});
  const jobs=jobsFor(reload(restored).worlds[0]);
  assert.equal(jobs.metallurgist,2);
  assert.equal(jobs.astronomer,2);
  assert.equal(jobs.clerk,0);
});

test('council terms limit switches, hires cost once, and a fourth promotion adds a seat',()=>{
  const s=createCampaign(),w=s.worlds[0],f=s.factions[0];
  w.pop=6;
  const initial=output(s,w);
  act(s,{type:'policy',key:'industry'});
  act(s,{type:'hire',key:'steward'});
  assert.equal(output(s,w).work,initial.work+6);
  assert.equal(output(s,w).ore,initial.ore+2);
  assert.equal(output(s,w).credits,initial.credits+3);
  assert.equal(f.credits,45);
  f.credits=130;
  assert.equal(perform(s,{type:'hire',key:'envoy'}).ok,false);
  s.turn=5;
  assert.equal(perform(s,{type:'policy',key:'inquiry'}).ok,false);
  s.turn++;
  act(s,{type:'policy',key:'inquiry'});
  assert.equal(output(s,w).science,initial.science+4);
  s.admiral.xp=46;
  for(const rank of RANKS.slice(0,4)) act(s,{type:'rank',key:rank.choices[0].id});
  assert.equal(perform(s,{type:'hire',key:'steward'}).ok,false);
  act(s,{type:'hire',key:'envoy'});
  assert.deepEqual(reload(s).factions[0].ministers,['steward','envoy']);
  assert.equal(f.credits,65);
  f.ministers.push('commodore');
  assert.throws(()=>reload(s),/council/);
});

test('species round trip through links and a Vesper Exchange forecasts the broker tradeoff',()=>{
  const setup={seed:'TEST',level:'standard',leader:2,species:'vesper'};
  assert.deepEqual(readLink(campaignLink(setup)),{campaign:setup});
  assert.equal(readLink('#campaign=TEST&species=unknown'),null);
  const s=createCampaign(setup),w=s.worlds[0];
  const impact=buildingImpact(s,w,{key:'market'});
  assert.equal(impact.moves.broker,2);
  assert.equal(impact.workers.science,6);
  assert.equal(impact.total.science,6);
  assert.equal(impact.total.credits,5);
  w.harsh=true;
  w.type=4;
  const base=output(s,w);
  s.factions[0].species='cindren';
  assert.equal(output(s,w).ore,base.ore+5);
  assert.equal(output(s,w).growth,base.growth+10);
  w.type=2;
  s.factions[0].species='pelagic';
  assert.equal(output(s,w).science,base.science+3);
});

test('designs need Modular keels, survive launch and modify only the commissioned ship',()=>{
  const s=createCampaign();
  const order={type:'build',world:0,key:'frigate',design:'runner'};
  assert.equal(perform(s,order).ok,false);
  assert.equal(s.factions[0].orders,4);
  s.factions[0].tech=['shield','modular'];
  act(s,order);
  const restored=reload(s);
  assert.equal(restored.worlds[0].project.design,'runner');
  for(let i=0;i<3 && restored.worlds[0].project;i++) endTurn(restored);
  const ships=navy(reload(restored)).flatMap(t=>t.ships);
  const runner=ships.find(u=>u.design==='runner');
  const standard=ships.find(u=>u.type==='frigate' && !u.design);
  assert.ok(runner);
  const a=vessel(restored,0,runner),b=vessel(restored,0,standard);
  assert.equal(a.speed,b.speed*1.3);
  assert.ok(a.maxShield<b.maxShield);
  assert.equal(a.damage,b.damage);
});

test('detaching an ark ends the extra convoy jump for its escorts',()=>{
  const s=createCampaign(),[escort,ark]=navy(s);
  s.factions[0].tech=['drive','convoys'];
  act(s,{type:'merge',fleet:escort.id,other:ark.id});
  endTurn(s);
  assert.equal(escort.moves,3);
  act(s,{type:'detach',fleet:escort.id,uids:[ark.ships[0].uid]});
  assert.equal(escort.moves,2);
  assert.equal(navy(s).find(f=>f.ships.some(u=>u.type==='colony')).moves,3);
});
