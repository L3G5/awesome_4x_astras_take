// In-memory browser origin, entirely fulfilled by local source files.
import { chromium } from 'playwright';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import assert from 'node:assert/strict';
const local=homedir()+'/.cache/ms-playwright/chromium_headless_shell-1223/chrome-headless-shell-linux64/chrome-headless-shell';
const browser=await chromium.launch({executablePath:process.env.BROWSER_PATH||(existsSync(local)?local:undefined)});
try {
  const page=await browser.newPage();
  const root=new URL('../../',import.meta.url);
  await page.route('**/*',route=>{
    const u=new URL(route.request().url());
    assert.equal(u.origin,'http://patrol.test');
    if(u.pathname==='/')return route.fulfill({body:'<!doctype html><title>Patrol review</title>',contentType:'text/html'});
    if(u.pathname==='/favicon.ico')return route.fulfill({status:204});
    const path=new URL(u.pathname.slice(1),root);
    assert(path.href.startsWith(root.href));
    const contentType=path.href.endsWith('wasm')?'application/wasm':'text/javascript';
    return route.fulfill({contentType,body:readFileSync(path)});
  });
  await page.goto('http://patrol.test/');
  const data=await page.evaluate(async()=>{
    const {initHelm}=await import('/work/helm/helm.js');
    await initHelm();
    const {createCampaign}=await import('/src/campaign/state.js');
    const {assertCampaign}=await import('/work/saves/check.js');
    const text=JSON.stringify(createCampaign({seed:'SAVED',leader:1}));
    localStorage.setItem('tide.campaign',text);
    const {newPatrol,choose,afterFight,patrolBattle}=await import('/work/patrol/patrol.js');
    const {describeBattle}=await import('/src/campaign/conflict.js');
    const {recordBattle,playback}=await import('/src/battle/recording.js');
    let run=newPatrol();
    const battles=[];
    while(run.phase==='ready'){
      const cfg=patrolBattle(run),sim=recordBattle(cfg);
      sim.resolve();
      run=afterFight(run,describeBattle(cfg,sim));
      const result=run.reports.at(-1);
      const clip=playback(result);
      clip.seek(clip.ticks);clip.seek(0);clip.seek(clip.ticks);
      battles.push({name:result.name,phase:run.phase,match:result.winner===clip.sim.winner&&
        clip.sim.ships.every((s,i)=>Math.ceil(Math.max(0,s.hp))===result.ships[i].hp)});
      if(run.phase==='choice')run=choose(run,run.leg===1?'yard':'pilots');
    }
    const after=localStorage.getItem('tide.campaign');
    assertCampaign(JSON.parse(after));
    return {seed:run.seed,phase:run.phase,battles,unchanged:text===after,keys:Object.keys(localStorage)};
  });
  assert.equal(data.phase,'won');
  assert(data.unchanged);
  assert.deepEqual(data.keys,['tide.campaign']);
  assert.equal(data.battles.length,3);
  assert(data.battles.every(b=>b.match));
  console.log(JSON.stringify({browser:browser.version(),...data},null,2));
}finally {await browser.close()}
