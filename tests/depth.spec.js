import { test, expect } from '@playwright/test';
import { createCampaign } from '../src/campaign/state.js';

const act=(page,key)=>page.locator(`:is(dialog[open],body:not(:has(dialog[open])) main) [data-act="${key}"]:visible`).first();
const saved=page=>page.evaluate(()=>JSON.parse(localStorage.getItem('tide.campaign')));
const choose=async(page,...keys)=>{
  for(const key of keys) await act(page,key).click();
};
const errors=new WeakMap();
test.beforeEach(({page})=>{
  errors.set(page,[]);
  page.on('pageerror',e=>errors.get(page).push(e.message));
});
test.afterEach(({page})=>expect(errors.get(page)).toEqual([]));

test('a founding species, council and policy survive a reload',async({page})=>{
  await page.goto('./');
  await choose(page,'new');
  await page.selectOption('#species','vesper');
  await expect(page.locator('#species-info')).toContainText('broker');
  await choose(page,'start','rank','council','policy/industry','hire/steward');
  await expect(act(page,'policy/inquiry')).toBeDisabled();
  await expect(act(page,'hire/envoy')).toBeDisabled();
  expect((await saved(page)).factions[0]).toMatchObject({
    species:'vesper',policy:'industry',reformTurn:6,ministers:['steward'],orders:4,credits:45,
  });
  await page.reload();
  await choose(page,'continue','economy','council');
  await expect(act(page,'hire/steward')).toContainText('In office');
  await expect(act(page,'policy/concord')).toContainText('Next vote on turn 6');
});

test('full tree explains an exclusive path and the shipyard keeps the chosen design',async({page})=>{
  const s=createCampaign();
  s.factions[0].tech=['shield','modular','drive','guilds','network','dispatch','physics','league'];
  await page.goto('./');
  await expect(act(page,'new')).toBeVisible();
  await page.evaluate(s=>localStorage.setItem('tide.campaign',JSON.stringify(s)),s);
  await page.reload();
  await choose(page,'continue','research','research-view');
  await expect(page.locator('#technology-list .tech-item')).toHaveCount(28);
  await expect(act(page,'study/atlas')).toContainText('Chose Free ports');
  await expect(act(page,'study/atlas')).toBeDisabled();
  await choose(page,'close-panel','build/0','build/0/ships');
  await page.selectOption('#design','runner');
  await expect(page.locator('#design-effect')).toContainText('+30% speed');
  await choose(page,'commission/0/frigate');
  expect((await saved(page)).worlds[0].project).toMatchObject({key:'frigate',design:'runner'});
});

test('a phone duel conceals the first plan, resolves one round and leaves the campaign intact',async({page})=>{
  await page.setViewportSize({width:360,height:740});
  await page.goto('./#battle=duel');
  await expect(act(page,'lobby-start')).toContainText('Start duel');
  await page.evaluate(s=>localStorage.setItem('tide.campaign',JSON.stringify(s)),createCampaign());
  const before=await saved(page);
  await choose(page,'lobby-start','duel-plan');
  await page.selectOption('[data-ship="0"]','relay0');
  await choose(page,'duel-lock');
  await expect(page.locator('#handoff')).toContainText('Pass to Red');
  await expect(page.locator('[data-ship="0"]')).toHaveCount(0);
  await choose(page,'duel-plan');
  await expect(page.locator('.duel-plan select')).toHaveCount(5);
  await page.selectOption('[data-ship="5"]','pursue');
  await choose(page,'duel-lock','duel-skip');
  await expect(page.locator('#handoff')).toContainText('Round 2');
  await choose(page,'duel-plan');
  await expect(page.locator('[data-ship="0"]')).toHaveValue('relay0');
  await choose(page,'close-panel','duel-exit','duel-leave');
  await expect(act(page,'new')).toBeVisible();
  expect(await saved(page)).toEqual(before);
});

test('tactics pause planning and keep the timer across reselection',async({page})=>{
  await page.setViewportSize({width:360,height:740});
  await page.goto('./#battle=divide');
  await choose(page,'lobby-start','pause','pause');
  await page.keyboard.press('f');
  await expect(act(page,'tactic/relay0')).toBeVisible();
  await choose(page,'tactic/relay0','wing/all');
  await expect(act(page,'tactics')).toBeDisabled();
  await expect(act(page,'tactics')).toContainText('10s');
  await expect(act(page,'pause')).toContainText('Resume');
});
