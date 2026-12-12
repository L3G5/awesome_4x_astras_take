import { test, expect } from '@playwright/test';
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { unzipSync } from 'fflate';

const act=(page,action)=>page.locator(`:is(dialog[open],body:not(:has(dialog[open])) main) [data-act="${action}"]:visible`).first();
const use=async(page,...actions)=>{
  for(const a of actions) await (typeof a==='string'?act(page,a):a).click();
};
async function download(page,action) {
  const saving=page.waitForEvent('download');
  await use(page,action);
  return saving;
}
async function importSave(page,path) {
  const opening=page.waitForEvent('filechooser');
  await use(page,'import');
  await (await opening).setFiles(path);
  await use(page,'import-confirm');
  await expect(act(page,'end-turn')).toBeVisible();
}

async function downloadEdition(page,testInfo) {
  await page.goto('./');
  await use(page,'settings');
  const archive=await download(page,page.locator('a[download="Asterion.zip"]'));
  expect(archive.suggestedFilename()).toBe('Asterion.zip');
  const files=unzipSync(await readFile(await archive.path()));
  expect(Object.keys(files)).toEqual(['Asterion.html']);
  const file=testInfo.outputPath('Asterion.html');
  await writeFile(file,files['Asterion.html']);
  await use(page,'close-panel');
  return pathToFileURL(file).href;
}

async function openOffline(context,browserName,url,errors) {
  const local=await context.newPage();
  local.on('pageerror',err=>errors.push(err.message));
  local.on('request',req=>{
    if(!/^(?:data|blob):/.test(req.url()) && req.url()!==url)
      errors.push('External request '+req.url().slice(0,120));
  });
  // WebKit's network emulation also rejects file: navigations. Block
  // every HTTP(S) request at the page boundary in all three browsers.
  await local.route(/^https?:/,route=>route.abort('internetdisconnected'));
  if(browserName!=='webkit') await context.setOffline(true);
  await local.goto(url);
  return local;
}

// DOM snapshots of the downloaded game can include megabytes of embedded
// art on each click. Keep screenshots, source and timings for this suite.
test.use({trace:{mode:'retain-on-failure',snapshots:false,screenshots:true,sources:true}});

test.describe('Downloaded PC edition',()=>{
  test('the PC download plays offline and transfers a campaign in both directions',async({page,context,browserName},testInfo)=>{
    test.setTimeout(120_000);
    const errors=[];
    page.on('pageerror',err=>errors.push(err.message));
    const url=await downloadEdition(page,testInfo);
    await use(page,'new','start','jobs/0');
    await page.locator('#job-focus').selectOption('growth');
    await use(page,'staff/0','menu');
    const save=await download(page,'export');
    const local=await openOffline(context,browserName,url,errors);
    await use(local,'slots');
    await importSave(local,await save.path());
    await use(local,'jobs/0');
    await expect(local.locator('#job-focus')).toHaveValue('growth');
    await use(local,'close-panel',local.locator('.world-node[data-world="3"]'),'jump/1/3','command-battle');
    await expect(local.locator('.unit-card')).toHaveCount(4);
    await use(local,'unit/3','command/hold','battle-menu','delegate','delegate-confirm','after','end-turn','menu','share');
    await expect(local.locator('#share-url')).toHaveValue(/^https:\/\/[^#]+#campaign=ASTERION/);
    await use(local,'close-panel');
    const copy=await download(local,'export');
    expect(copy.suggestedFilename()).toBe('Asterion-turn-2.json');
    const combat=JSON.parse(await readFile(await copy.path(),'utf8'));
    expect(combat.worlds[0].staff.focus).toBe('growth');
    expect(combat.battles).toHaveLength(1);
    await local.close();
    if(browserName!=='webkit') await context.setOffline(false);
    await importSave(page,await copy.path());
    expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('tide.campaign')))).toEqual(combat);
    expect(errors).toEqual([]);
  });

  test('scenarios and two generations of archived fights work offline across reloads',async({page,context,browserName},testInfo)=>{
    test.setTimeout(120_000);
    const errors=[];
    page.on('pageerror',err=>errors.push(err.message));
    const url=await downloadEdition(page,testInfo);
    const local=await openOffline(context,browserName,url,errors);
    await use(local,'guide');
    await expect(act(local,'scenarios')).toBeVisible();
    await expect(local.locator('a[href$=".mp4"]')).toHaveCount(0);
    await use(local,'close-panel','settings');
    await expect(local.locator('dialog')).toContainText('PC edition');
    await use(local,'close-panel','new','scenarios','briefing/kharos','scenario-play/kharos');
    await use(local,'diplomacy','deal/1/endTrade','close-panel','end-turn','end-turn','end-turn','end-turn');
    await expect(local.locator('#panel-title')).toHaveText('Scenario cleared');
    await use(local,'scenario-leave');
    // File origins differ between browsers. Each import should work even
    // when a browser declines to persist local files across reloads.
    for(const name of ['dominion','passage']) {
      await local.reload();
      await use(local,'slots');
      await importSave(local,fileURLToPath(new URL('../tests/fixtures/'+name+'.json',import.meta.url)));
      await use(local,'log','log/battles','record/0','view-replay');
      await local.locator('#highlights').selectOption('end');
      await expect(local.locator('#moment')).toHaveText('Replay complete');
    }
    await local.close();
    expect(errors).toEqual([]);
  });
});

test('First steps links the optional video without loading it into the game',async({page})=>{
  const movies=[];
  page.on('request',request=>{ if(request.url().includes('Seraph.mp4'))movies.push(request.url()); });
  await page.goto('./');
  await use(page,'guide');
  const film=page.locator('a[href="./Seraph.mp4"]');
  await expect(film).toBeInViewport();
  await expect(film).toHaveAttribute('target','_blank');
  await expect(film).toHaveAccessibleName(/Watch turn one/);
  await use(page,'scenarios','close-panel','close-panel','new','start');
  await expect(act(page,'end-turn')).toBeVisible();
  expect(movies).toEqual([]);
});
