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
test('the strategic map fits nine beacon sites and the Pax touch selects Pax',async({page})=>{
  const {saved}=JSON.parse(gunzipSync(readFileSync(new URL('../work/treaties/saves.json.gz',import.meta.url))));
  const before=await resume(page,saved.normal,{reduced:true});
  await choose(page,'zoom-fit');
  const map=page.locator('.tiny-map');
  await expect(map.locator('.site-gem:visible')).toHaveCount(9);
  await expect(map.locator('.visitor[aria-label^="Cinder"]')).toHaveCount(1);
  await expect(map.locator('.hostile[aria-label^="Asterion"]')).toHaveCount(1);
  await expect(page.locator('.directive')).toContainText('Choir · 3/5');
  await expect(page.locator('.capital-alert')).toContainText('Khar · 2/3 capitals');
  await choose(page,'map-key');
  await expect(page.locator('.map-symbols')).toContainText('Beacon · 9');
  await choose(page,'close-panel');
  // Tapping the current world must expand its details exactly once. The
  // resulting sheet places the current project under the original finger.
  await map.locator('[data-world="0"]').tap();
  await expect(page.locator('.sheet-title')).toHaveAttribute('aria-expanded','true');
  await expect(page.locator('dialog[open]')).toHaveCount(0);
  await choose(page,'expand','zoom-fit');
  const pax=map.locator('[aria-label^="Pax,"]');
  const b=await pax.boundingBox();
  await page.touchscreen.tap(b.x+b.width/2,b.y+b.height/2);
  await expect(page.locator('.sheet-title')).toContainText('Pax');
  await choose(page,'victory','goto/15');
  await expect(page.locator('.sheet-title')).toContainText('Trade visits only');
  await expect(act(page,'diplomacy/3')).toBeVisible();
  await choose(page,'expand');
  await expect(page.locator('.access-note')).toContainText('declare war on turn 24');
  await choose(page,'choose-fleet','target/15/3');
  await expect(page.locator('.sheet-title')).toContainText('Visit only');
  await expect(act(page,'jump/3/15')).toBeVisible();
  expect(await state(page)).toEqual(before);
  await resume(page,saved.lastChance,{reduced:true});
  await choose(page,'victory');
  await expect(page.locator('[data-network="3"]')).toContainText('before you can attack');
  await choose(page,'goto/15','expand');
  await expect(page.locator('.access-note')).toContainText('could finish before then');
});

test('a capital warning offers a real intervention alongside a friendly alignment',async({page})=>{
  test.setTimeout(90_000);
  await resume(page,'dominion',{reduced:true});
  await expect(page.locator('.directive')).toContainText('Alignment · 1/5');
  await expect(page.locator('.capital-alert')).toContainText('Veyr · 2/3 capitals');
  await page.locator('.directive').tap();
  await expect(page.locator('[data-dominion="1"]')).toContainText('Kharos');
  await choose(page,'goto/14','diplomacy/1','deal/1/endTrade','close-panel','end-turn');
  await choose(page,'victory','diplomacy/1','deal/1/war','declare/1','fleet/1','zoom-fit','map-key','inspect/14');
  await choose(page,'jump/1/14','jump/1/14','simulate','after');
  await expect(page.locator('.capital-alert')).toHaveCount(0);
  await choose(page,'end-turn','end-turn','end-turn');
  await expect(page.locator('.deciding-moment')).toContainText('5/5 alignment');
  expect((await state(page)).victory).toMatchObject({winner:0,turn:21,reason:'Alignment'});
});

test('a Dominion loss explains the deciding sites and offers a fresh map or a rematch',async({page})=>{
  const before=await resume(page,'dominion',{reduced:true});
  await choose(page,'end-turn','end-turn','end-turn');
  await expect(page.locator('.deciding-moment')).toContainText('Veyr held 3');
  await expect(page.locator('.deciding-moment')).toContainText('Kharos');
  const over=await state(page);
  expect(over.victory).toMatchObject({winner:1,turn:19,reason:'Dominion'});
  await choose(page,'title','new');
  await expect(page.locator('#galaxy-seed')).not.toHaveValue(before.seed);
  await expect(act(page,'leader/2')).toHaveAttribute('aria-pressed','true');
  await choose(page,'last-seed');
  await expect(page.locator('#galaxy-seed')).toHaveValue(before.seed);
  await expect(page.locator('.seed-preview')).toContainText(before.worlds[1].name);
  await choose(page,'start');
  await expect(act(page,'confirm-start')).toBeVisible();
  expect(await state(page)).toEqual(over);
  await choose(page,'confirm-start');
  const fresh=await state(page);
  expect(fresh.turn).toBe(1);
  expect(fresh.seed).toBe(before.seed);
  expect(fresh.admiral.id).toBe(before.admiral.id);
  expect(fresh.lanes).toEqual(before.lanes);
});
test('two quick touches spend only one turn, then the button is ready again',async({page})=>{
  await page.goto('./');
  await choose(page,'new','start');
  const end=page.locator('.turn-button');
  const {x,y,width,height}=await end.boundingBox();
  const tap=()=>page.touchscreen.tap(x+width/2,y+height/2);
  await tap();
  await tap();
  expect((await state(page)).turn).toBe(2);
  await expect(end).toBeEnabled();
  await tap();
  expect((await state(page)).turn).toBe(3);
});

test('version 1 replay loads on demand and never changes current combat or the save',async({page})=>{
  const requests=[];
  page.on('request',request=>{if(request.url().includes('/legacy-v1-'))requests.push(request.url());});
  const before=await resume(page,'dominion',{reduced:true});
  expect(before.battles[0].replay.version).toBe(1);
  expect(requests).toHaveLength(0);
  await choose(page,'log','log/battles','record/0','view-replay');
  await page.locator('#highlights').selectOption('end');
  await expect(page.locator('#moment')).toHaveText('Replay complete');
  expect(requests).toHaveLength(1);
  await choose(page,'watch-practice','battle-menu','delegate');
  await expect(page.locator('.practice-compare')).toContainText('Practice from 00:00');
  await choose(page,'leave-battle');
  await expect(page.locator('#moment')).toHaveText('Replay complete');
  await choose(page,'watch-report','view-replay','watch-report');
  expect(requests).toHaveLength(1);
  expect(await state(page)).toEqual(before);
});
test('the optional gate battle yields to an idle colony after withdrawal',async({page})=>{
  await page.setViewportSize({width:320,height:568});
  await page.goto('./');
  await choose(page,'new','start','prospects');
  for(const id of [1,2]) await expect(act(page,'jump/2/'+id)).toBeInViewport({ratio:.98});
  await choose(page,'jump/2/1','settle/2','settle-as/2/learning','research','study/drive');
  const directive=page.locator('.directive');
  await expect(directive).toContainText('Optional gate battle');
  await directive.tap();
  await choose(page,'jump/1/3');
  await expect(page.locator('.battle-intel small')).toBeInViewport({ratio:.98});
  await choose(page,'withdraw');
  const s=await state(page);
  expect(s.worlds[3].vault).toBe(true);
  expect(s.fleets.find(f=>f.id===1).moves).toBe(0);
  expect(s.factions[0].orders).toBe(1);
  await expect(directive).toContainText('Build at Solace');
  await directive.tap();
  await expect(page.locator('.project-option:enabled').first()).toBeVisible();
});
test('the four opening studies fit together on a small phone and rotate with the full tree',async({page})=>{
  await page.setViewportSize({width:320,height:568});
  await page.goto('./');
  await choose(page,'new','start','research');
  const skills=page.locator('.tech-item:enabled');
  await expect(skills).toHaveCount(4);
  for(const skill of await skills.all()) await expect(skill).toBeInViewport({ratio:.97});
  await choose(page,'research-view');
  await expect(page.locator('.tech-item:disabled').first()).toBeVisible();
  await page.setViewportSize({width:740,height:360});
  await choose(page,'research-view');
  for(const skill of await skills.all()) await expect(skill).toBeInViewport({ratio:.97});
  await choose(page,'study/drive','research');
  await expect(page.locator('.tech-item.current')).toContainText('Active');
  expect((await state(page)).factions[0].orders).toBe(4);
});
test('public lanes on a phone preview both ports and survive travel, undo and a reload',async({page})=>{
  const before=await resume(page,'passage',{reduced:true});
  await choose(page,'menu','tide');
  await expect(page.locator('.lane-choice')).toHaveCount(2);
  await choose(page,'preview-lane/20/0');
  await expect(page.locator('.lane-risk')).toContainText('Enemies at Aster can reach Solace');
  await expect(page.locator('.lane-port').nth(0)).toContainText('Kite 2');
  await expect(page.locator('.lane-port').nth(1)).toContainText('Beyond sensor range');
  await expect(page.locator('.lane-summary')).toContainText('4 charted jumps become 1');
  await expect(page.locator('.lane-origin')).toContainText('Choir · Sell the threads');
  for(const [width,height] of [[320,568],[740,360],[390,844]]) {
    await page.setViewportSize({width,height});
    await expect(page.locator('.lane-risk')).toBeInViewport({ratio:.98});
    await expect(act(page,'passage/20/0')).toBeInViewport({ratio:.98});
  }
  expect(await state(page)).toEqual(before);
  await choose(page,'passage/20/0');
  const linked=await state(page);
  expect(linked.lanes.at(-1)).toEqual([20,0]);
  expect(linked.factions[0].orders).toBe(before.factions[0].orders-1);
  await choose(page,'fleet/27','menu','map-key');
  await expect(page.locator('#panel')).toContainText('Twin line · Solace ↔ Aster');
  await choose(page,'inspect/20','jump/27/20');
  expect((await state(page)).fleets.find(f=>f.id===27).at).toBe(20);
  await choose(page,'undo');
  expect(await state(page)).toEqual(linked);
  await choose(page,'undo');
  expect(await state(page)).toEqual(before);
  await choose(page,'menu','tide','preview-lane/20/0','passage/20/0');
  await page.reload();
  await choose(page,'continue','menu','tide');
  await expect(page.locator('.lane-open')).toContainText('Open permanently');
  await expect(page.locator('.lane-choice')).toHaveCount(0);
  expect(await state(page)).toEqual(linked);
});
