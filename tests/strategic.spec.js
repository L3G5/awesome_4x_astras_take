import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { test, expect } from '@playwright/test';

const act=(page,key)=>page.locator(`:is(dialog[open],body:not(:has(dialog[open])) main) [data-act="${key}"]:visible`).first();
const state=page=>page.evaluate(()=>JSON.parse(localStorage.getItem('tide.campaign')));
const choose=async(page,...keys)=>{
  for(const key of keys) await act(page,key).tap();
};

async function resume(page,name,settings={}) {
  const fixture=typeof name==='string'?JSON.parse(readFileSync(new URL('./fixtures/'+name+'.json',import.meta.url),'utf8')):name;
  await page.goto('./');
  await expect(act(page,'new')).toBeVisible();
  await page.evaluate(([s,prefs])=>{
    localStorage.setItem('tide.campaign',JSON.stringify(s));
    localStorage.setItem('tide.preferences',JSON.stringify(prefs));
  },[fixture,settings]);
  await page.reload();
  await choose(page,'continue');
  return fixture;
}
const problems=new WeakMap();
test.use({viewport:{width:390,height:844},hasTouch:true,isMobile:process.env.BROWSER!=='firefox'});
test.beforeEach(async({page})=>{
  const issues=[];
  problems.set(page,issues);
  page.on('pageerror',err=>issues.push(err.message));
  page.on('response',res=>{ if (res.status()>=400) issues.push(res.url()); });
});
test.afterEach(async({page})=>expect(problems.get(page)).toEqual([]));

test('the third beacon can be compared, reviewed and commissioned without losing the filter',async({page})=>{
  const initial=await resume(page,'pressure');
  await expect(page.locator('.directive')).toContainText('One beacon to go');
  await choose(page,'colonies/beacon');
  const plan=page.locator('#compare');
  await expect(plan).toHaveValue('beacon');
  const best=page.locator('.site').first();
  await expect(best).toContainText('Iris');
  await expect(best).toContainText('3 turns');
  await expect(page.locator('.site-key')).toContainText('7 of 9');
  await choose(page,'build/15');
  await expect(page.locator('.recommended')).toContainText('Tide beacon');
  await choose(page,'close-panel');
  await expect(plan).toHaveValue('beacon');
  await choose(page,'build/15','commission/15/beacon');
  await expect(plan).toHaveValue('beacon');
  const saved=await state(page);
  expect(saved.worlds[15].project.key).toBe('beacon');
  expect(saved.factions[0].orders).toBe(initial.factions[0].orders-1);
  await choose(page,'close-panel');
  await page.keyboard.press('Control+z');
  const undone=await state(page);
  expect(undone.factions[0]).toEqual(initial.factions[0]);
  expect(undone.worlds[15].project).toBeNull();
});

test('a closed course links to the right government and opens after trade',async({page})=>{
  const initial=await resume(page,'spread');
  const dest=initial.fleets.find(f=>f.id===27).destination;
  await choose(page,'fleets','fleet/27');
  await expect(page.locator('.sheet-title')).toContainText('Sundrift → Carina');
  await expect(page.locator('.mobile-brief')).toContainText('Closed border · Khar');
  await choose(page,'diplomacy/2','deal/2/trade','close-panel','jump/27/'+dest);
  const saved=await state(page),team=saved.fleets.find(f=>f.id===27);
  expect(team.at).toBe(dest);
  expect(team.destination).toBeNull();
});

test('a truce that could outlast a public rival alignment is explained before accepting',async({page})=>{
  await resume(page,'peace');
  await choose(page,'diplomacy','diplomacy/3');
  const warning=act(page,'deal/3/peace').locator('.pact-warning');
  await expect(warning).toContainText('turn 22');
  await expect(warning).toContainText('turn 24');
  expect((await state(page)).relations[3].status).toBe('war');
});

test('a delegated loss survives a second rival engagement and a reload during the interruption',async({page})=>{
  await resume(page,'intercept',{autoMinor:true});
  await expect(page.locator('dialog[open]')).toContainText('Lumen');
  await page.reload();
  await choose(page,'continue','simulate');
  await expect(page.locator('dialog[open]')).toContainText('Sundrift lost');
  await choose(page,'after');
  expect((await state(page)).turn).toBe(11);
  await expect(page.locator('.directive')).toContainText('Sundrift');
  await expect(page.locator('#map-nav [data-act="log"]')).toHaveClass(/marked/);
  await choose(page,'log');
  await expect(page.locator('.dispatch').nth(1)).toContainText('Sundrift');
  await expect(page.locator('.dispatch').nth(1)).toContainText('Delegated');
  await choose(page,'close-panel');
  await expect(page.locator('.directive')).not.toContainText('Sundrift');
});
test('a planned course follows two free lanes and each leg can be undone separately',async({page})=>{
  const initial=await resume(page,'travel');
  const scout=s=>s.fleets.find(f=>f.id===3);
  await choose(page,'fleets');
  await expect(page.locator('.registry-trip')).toContainText('Sundrift → Antares');
  await expect(act(page,'travel/3')).toContainText('Travel up to 2');
  await choose(page,'travel/3');
  const arrived=await state(page);
  expect(scout(arrived).at).toBe(3);
  expect(arrived.factions[0].orders).toBe(3);
  expect(arrived.factions[0].credits).toBe(initial.factions[0].credits);
  await choose(page,'undo');
  const part=await state(page);
  expect(scout(part).at).toBe(5);
  expect(part.factions[0].orders).toBe(4);
  await choose(page,'undo');
  expect(await state(page)).toEqual(initial);
});

test('a newly visible fleet interrupts travel before further orders and on reload',async({page})=>{
  const initial=await resume(page,'contact');
  await choose(page,'fleets');
  await expect(act(page,'travel/3')).toContainText('Travel up to 3');
  await choose(page,'travel/3');
  await expect(page.locator('#toast')).toContainText('New contact');
  const stopped=await state(page);
  expect(stopped.factions[0].orders).toBe(initial.factions[0].orders-1);
  expect(stopped.fleets.find(f=>f.id===3).at).toBe(9);
  expect(stopped.pending).toBeNull();
  await page.reload();
  await choose(page,'continue');
  expect(await state(page)).toEqual(stopped);
  await expect(page.locator('.sheet-title')).toContainText('Solace');
});
test('diplomacy shows the clipped trust gain, trade benefits and a public deadline',async({page})=>{
  const bytes=readFileSync(new URL('../work/treaties/saves.json.gz',import.meta.url));
  const {saved}=JSON.parse(gunzipSync(bytes));
  await resume(page,saved.limited);
  await choose(page,'diplomacy','diplomacy/1');
  await expect(act(page,'deal/1/aid')).toContainText('+22 trust');
  await choose(page,'deal/1/aid');
  expect((await state(page)).relations[1].trust).toBe(100);
  await resume(page,saved.normal);
  await choose(page,'diplomacy','diplomacy/3');
  const cancel=act(page,'deal/3/endTrade');
  await expect(cancel).toContainText('20 credits and 4 science per turn');
  await expect(cancel).toContainText('War from turn 24');
  await expect(cancel).toContainText('Cancel now');
  await page.setViewportSize({width:740,height:360});
  await expect(act(page,'deal/3/aid')).toBeInViewport();
  await expect(cancel).toBeInViewport();
  await choose(page,'deal/3/endTrade');
  const pact=(await state(page)).relations[3];
  expect(pact.status).toBe('peace');
  expect(pact.truce).toBe(24);
  expect(pact.tradeAfter).toBe(26);
});
