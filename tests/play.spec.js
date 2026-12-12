import { test, expect } from '@playwright/test';

const problems = new WeakMap();
const act = (page,key)=>page.locator(`:is(dialog[open],body:not(:has(dialog[open])) main) [data-act="${key}"]:visible`).first();
const state = page=>page.evaluate(()=>JSON.parse(localStorage.getItem('tide.campaign')));
const world = (page,id)=>page.locator(`.world-node[data-world="${id}"]`);
const choose = async (page,...keys)=>{
  for (const key of keys) {
    const target = typeof key === 'string' ? act(page,key) : key;
    if (page.viewportSize().width<=800) await target.tap();
    else await target.click();
  }
};
test.beforeEach(async({page,baseURL})=>{
  const errors=[];
  problems.set(page,errors);
  page.on('pageerror',e=>errors.push(e.message));
  page.on('response',response=>{
    if (response.status()>=400) errors.push(response.url()+' HTTP '+response.status());
    if (!response.url().startsWith(baseURL) && !response.url().startsWith('blob:')) errors.push('Outside project path '+response.url());
  });
  await page.goto('./');
  await expect(act(page,'new')).toBeVisible();
});
test.afterEach(async({page})=>{
  expect(problems.get(page)).toEqual([]);
});

for (const [width,height] of [[1440,900],[390,844],[740,360]]) {
  test.describe(`${width} × ${height}`,()=>{
    test.use({viewport:{width,height},hasTouch:width<=800,isMobile:width<=800 && !['firefox'].includes(process.env.BROWSER)});
    test('a colony, a fleet battle and a promotion survive reloads',async({page})=>{
      await choose(page,'new','start','prospects','jump/2/1','settle/2','settle-as/2/industry');
      expect((await state(page)).worlds[1].owner).toBe(0);
      await choose(page,'research','study/physics','home',world(page,3),'jump/1/3');
      await expect(act(page,'command-battle')).toBeVisible();
      const engagement = (await state(page)).pending;
      await page.reload();
      await choose(page,'continue','command-battle');
      await expect(page.locator('.unit-card')).toHaveCount(4);
      expect((await state(page)).pending).toEqual(engagement);
      await choose(page,'pause','battle-menu','delegate','delegate-confirm');
      await expect(act(page,'after')).toBeVisible();
      const post = await state(page);
      expect(post.report.ourVictory).toBe(true);
      expect(post.worlds[3].vault).toBe(false);
      await page.reload();
      await choose(page,'continue','after','rank','promote/medic','end-turn');
      const next = await state(page);
      expect(next.admiral.perks).toEqual(['medic']);
      expect(next.turn).toBe(2);
      expect(next.battles).toHaveLength(1);
      expect(next.factions[0].research).toBe('physics');
    });

    test('formation, individual movement, ability, pause, report and rematch',async({page})=>{
      await choose(page,'skirmish','lobby-start','wing/all','formation','layout/wedge','command/hold');
      await expect(page.locator('.unit-card[data-order="hold"]')).toHaveCount(5);
      await choose(page,'unit/1','command/move');
      const board=page.locator('#battle-board');
      const rect=await board.boundingBox();
      const x=rect.x+rect.width*.5,y=rect.y+rect.height*.5;
      if(width<=800) await page.touchscreen.tap(x,y);
      else await page.mouse.click(x,y,{button:'right'});
      await expect(act(page,'unit/1')).toHaveAttribute('data-order','move');
      await expect(page.locator('.unit-card[data-order="hold"]')).toHaveCount(4);
      await choose(page,'ability');
      await expect(act(page,'ability')).toBeDisabled();
      await choose(page,'pause');
      await expect(page.locator('#clock')).not.toHaveText('01:40');
      await choose(page,'pause','battle-menu','delegate','another','close-panel','rematch');
      await expect(page.locator('#clock')).toHaveText('01:40');
      await choose(page,'battle-menu','leave-battle');
      await expect(act(page,'new')).toBeVisible();
      expect(await state(page)).toBeNull();
    });
  });
}

test('an exported campaign can be loaded, and standalone battles preserve progress and undo',async({page})=>{
  await choose(page,'new','leader/2','start','build/0','commission/0/lab','menu');
  const save = await state(page);
  const download = page.waitForEvent('download');
  await choose(page,'export');
  const file = await download;
  expect(file.suggestedFilename()).toBe('Asterion-turn-1.json');
  await choose(page,'skirmish','lobby-scenario/custom','lobby-plus/blue/cruiser','lobby-start');
  await expect(page.locator('.unit-card')).toHaveCount(7);
  await choose(page,'battle-menu','leave-battle','undo');
  expect((await state(page)).worlds[0].project).toBeNull();
  await choose(page,'menu');
  const chooser = page.waitForEvent('filechooser');
  await choose(page,'import');
  await (await chooser).setFiles(await file.path());
  await choose(page,'import-confirm');
  await expect(page.locator('.galaxy')).toBeVisible();
  await expect(page.locator('dialog')).toHaveCount(0);
  expect(await state(page)).toEqual(save);
});
