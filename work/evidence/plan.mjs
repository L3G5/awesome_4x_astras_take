// Find a route a player could repeat on the opening galaxy. The browser
// journey in journey.mjs uses the ordinary user interface for every move.
import {createCampaign,stats,owned,navy} from '../../src/campaign/state.js';
import {perform} from '../../src/campaign/actions.js';
import {endTurn,dismissReport,victoryCheck} from '../../src/campaign/turns.js';
import {sendSupport,autoConflict,encounter,settleConflict} from '../../src/campaign/conflict.js';
import {initHelm,createBattleSync} from '../helm/helm.js';
await initHelm();
const s=createCampaign(),f=s.factions[0];
function summary(){
  const y=stats(s);
  const relations=Object.entries(s.relations).filter(([k,r])=>Number(k)<10&&r.met).map(([k,r])=>k+r.status+r.trust).join(' ');
  const p=owned(s).map(w=>w.name[0]+w.pop+':'+(w.project?w.project.key[0]+w.project.remaining:'-')).join(' ');
  console.log(s.turn,'cr',f.credits,'ore',f.ore,'sci',f.science,'+'+y.science,'xp',s.admiral.xp,'orders',f.orders,p,
    f.research||'?',relations,f.alignment,'|',navy(s).map(t=>t.id+'@'+t.at+'/'+t.ships.length).join(' '));
}
function act(a){
  const result=perform(s,a);
  if(!result.ok){ console.log('Failed',a,result.message); process.exitCode=1; }
  victoryCheck(s);
}
function settle(fleet,world,charter) {
  act({type:'jump',fleet,world});
  act({type:'settle',fleet,charter});
}
const jobs=(world,focus)=>act({type:'jobs',world,plan:{focus}});
const deal=(other,option)=>act({type:'diplomacy',other,option});
const study=key=>act({type:'research',key});
const build=(world,key,replace)=>act({type:'build',world,key,replace});
const rank=key=>act({type:'rank',key});
const automatic=()=>{
  while(s.pending) {
    autoConflict(s);
    console.log('battle',s.report.name,s.report.ourVictory,s.report.ships.filter(u=>u.side).map(u=>u.owner+u.type).join(','),s.report.ships.filter(u=>!u.side&&u.hp>0).map(u=>u.name));
    dismissReport(s);
  }
};
for(;!s.victory;) {
  summary();
  switch(s.turn) {
    case 1:{
      study('bios');
      jobs(0,'growth');
      settle(2,1,'learning');
      jobs(1,'growth');
      act({type:'promise',choice:0});
      act({type:'jump',fleet:1,world:3});
      sendSupport(s,[3]);
      const config=encounter(s),sim=createBattleSync(config);
      sim.order(4,'escort',{target:3});sim.step(sim.duration);
      settleConflict(s,config,sim);dismissReport(s);
      act({type:'appoint',target:2});
      rank('medic');
      break;
    }
    case 2:build(0,'colony');build(1,'lab');break;
    case 3:
      act({type:'jump',fleet:1,world:0});
      act({type:'jump',fleet:3,world:0});
      break;
    case 4:study('physics');break;
    case 5:
      settle(19,2,'industry');
      jobs(2,'growth');
      build(0,'lab');
      build(1,'mine');
      break;
    case 6:build(2,'mine');break;
    case 7:
      build(0,'frigate');
      break;
    case 8:
      build(2,'lab');
      act({type:'jump',fleet:3,world:1});
      build(0,'frigate');
      break;
    case 9:
      if(process.argv.includes('--miners'))jobs(2,'ore');
      deal(1,'trade');build(0,'frigate');break;
    case 10:
      act({type:'jump',fleet:1,world:2});
      build(2,'bastion');deal(3,'trade');
      break;
    case 11:
      if(process.argv.includes('--miners'))jobs(2,'growth');
      if(process.argv.includes('--exchange'))build(1,'market');break;
    case 14:study('drive');rank('embassy');break;
    case 15:study('cruiser');break;
    case 16:
      deal(2,'peace');
      break;
    case 17:study('lances');act({type:'jump',fleet:1,world:0});break;
    case 18:
      build(1,'bastion');
      break;
  }
  if(!f.research && f.tech.includes('physics') && !f.tech.includes('forge'))study('forge');
  if(!f.research && f.tech.includes('forge') && !f.tech.includes('shield'))study('shield');
  if(!f.research && f.tech.includes('shield') && !f.tech.includes('beacon'))study('beacon');
  for(const w of owned(s)) if(f.tech.includes('beacon') && !w.project && !w.buildings.includes('beacon') && f.credits>=75 && f.ore>=85)build(w.id,'beacon');
  automatic();
  if(!endTurn(s)) throw Error('end blocked');
  automatic();
}
console.log(s.victory,s.factions.map(a=>[a.alignment,stats(s,a.id).score]));
