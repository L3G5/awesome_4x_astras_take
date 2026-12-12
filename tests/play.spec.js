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
      // Three full page loads and two changes of scene can exceed 40s on
      // cold WebKit runners. Keep the per-action and assertion limits.
      test.setTimeout(90_000);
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

    test('flight school teaches individual movement, escort and fleet focus',async({page})=>{
      await choose(page,'skirmish','lobby-learn');
      const instruction=page.locator('#lesson-guide');
      await expect(instruction).toContainText('Daybreak');
      await choose(page,'unit/1');
      await expect(instruction).toContainText('relay A');
      if(width<=800) {
        const b=await page.locator('#battle-board').boundingBox();
        await page.touchscreen.tap(b.x+b.width/2,b.y+b.height/2);
      } else {
        await page.keyboard.press('v');
        await expect(act(page,'mark/relay/0')).toBeFocused();
        await page.keyboard.press('Enter');
      }
      await expect(act(page,'unit/1')).toHaveAttribute('data-order','move');
      await expect(instruction).toContainText('Slipstream');
      await choose(page,'ability','unit/2');
      if(width<=800) await choose(page,'command/escort','unit/1');
      else {
        await page.keyboard.press('c');
        await page.keyboard.press('v');
        await page.keyboard.press('ArrowDown');
        await expect(act(page,'mark/escort/1')).toBeFocused();
        await page.keyboard.press('Enter');
      }
      await expect(act(page,'unit/2')).toHaveAttribute('data-order','escort');
      await expect(act(page,'unit/3')).toHaveAttribute('data-order','auto');
      await expect(instruction).toContainText('Begin');
      await choose(page,'pause');
      await expect(instruction).toContainText('Select Fleet',{timeout:12500});
      await expect(act(page,'pause')).toContainText('Resume');
      await choose(page,'wing/all','command/focus','targets','mark/focus/6');
      await expect(page.locator('.unit-card[data-order="focus"]')).toHaveCount(5);
      await expect(instruction).toContainText('Resume');
      await choose(page,'pause');
      await expect(page.locator('#coach')).toBeHidden();
      await choose(page,'battle-menu','delegate','view-replay','watch-report');
      await expect(act(page,'rematch')).toBeVisible();
      expect(await state(page)).toBeNull();
    });

    test('route a fleet and redirect one ship without canceling the rest of the route',async({page})=>{
      await choose(page,'skirmish','lobby-start','wing/all','command/move');
      const canvas=page.locator('#battle-board'), box=await canvas.boundingBox();
      const send=async(x,y,append=false,face=false)=>{
        const point=[box.x+x*box.width,box.y+y*box.height];
        if(width<=800) {
          if(append) await choose(page,'queue');
          await page.touchscreen.tap(...point);
        } else {
          if(append) await page.keyboard.down('Shift');
          await page.mouse.move(...point);
          await page.mouse.down({button:'right'});
          if(face) await page.mouse.move(point[0]+50,point[1]+18,{steps:4});
          await page.mouse.up({button:'right'});
          if(append) await page.keyboard.up('Shift');
        }
      };
      await send(.39,.58);
      await send(.50,.50,true);
      await send(.60,.36,true,true);
      await expect(page.locator('.unit-card[data-queued="2"]')).toHaveCount(5);
      await choose(page,'unit/0','command/hold');
      await expect(page.locator('.unit-card[data-queued="2"]')).toHaveCount(4);
      await expect(act(page,'unit/0')).toHaveAttribute('data-queued','0');
      await choose(page,'unit/1');
      if(width<=800) await choose(page,'clear-queue');
      else await page.keyboard.press('Backspace');
      await expect(page.locator('.unit-card[data-queued="2"]')).toHaveCount(3);
      await expect(act(page,'unit/1')).toHaveAttribute('data-order','move');
      await choose(page,'wing/all','command/auto');
      await expect(page.locator('.unit-card[data-queued="0"]')).toHaveCount(5);
      await expect(page.locator('.unit-card[data-order="auto"]')).toHaveCount(5);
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
test('keyboard focus cannot spend a turn, and Escape opens and closes a single pause menu',async({page})=>{
  await choose(page,'new','start');
  const before=await state(page);
  await page.keyboard.press('Tab');
  await page.locator('#map-nav [data-act="research"]').focus();
  await page.keyboard.press('Space');
  await expect(act(page,'study/physics')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('dialog')).toHaveCount(0);
  expect(await state(page)).toEqual(before);
  await choose(page,'skirmish','lobby-start','command/hold');
  await page.keyboard.press('Escape');
  await expect(act(page,'delegate')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('dialog')).toHaveCount(0);
  await page.keyboard.press('Space');
  await expect(page.locator('#pause')).toContainText('Pause');
});

test.describe('Phone bridge',()=>{
  test.use({viewport:{width:390,height:844},hasTouch:true,isMobile:process.env.BROWSER!=='firefox'});
  test('deploy a saved group, redirect one ship, replay and rewind a recorded campaign battle',async({page})=>{
    await choose(page,'new','start',world(page,3),'jump/1/3','command-battle','groups','uncheck');
    for(const id of [0,1]) await page.locator(`.ship-check input[value="${id}"]`).check();
    await page.locator('#slot').selectOption('4');
    await choose(page,'save-wing');
    await expect(page.locator('.unit-card[aria-pressed="true"]')).toHaveCount(2);
    await choose(page,'wing/all','groups','pick-wing/4','set-selection','deploy');
    await expect(page.locator('#compact-order')).toContainText('blue zone');
    const b=await page.locator('#battle-board').boundingBox();
    await page.touchscreen.tap(b.x+b.width*.33,b.y+b.height*.85);
    await expect(act(page,'deploy')).toHaveAttribute('aria-pressed','false');
    await choose(page,'command/hold','unit/1','command/move');
    await page.touchscreen.tap(b.x+b.width/2,b.y+b.height/2);
    await expect(act(page,'unit/0')).toHaveAttribute('data-order','hold');
    await expect(act(page,'unit/1')).toHaveAttribute('data-order','move');
    await choose(page,'pause','battle-menu','delegate','delegate-confirm','view-replay');
    const resolved=await state(page);
    expect(resolved.report.replay.inputs.map(i=>i.command)).toEqual(['deploy','hold','move','delegate']);
    await page.locator('#highlights').selectOption('end');
    await expect(page.locator('#moment')).toHaveText('Replay complete');
    await choose(page,'watch-start');
    await expect(page.locator('#scrubber')).toHaveValue('0');
    await choose(page,'watch-report');
    expect(await state(page)).toEqual(resolved);
    await choose(page,'after');
    await page.reload();
    await choose(page,'continue','log','log/battles','record/0','view-replay','watch-report');
    await expect(act(page,'view-replay')).toBeVisible();
    await expect(page.locator('.panel-head')).toContainText('Shared command');
    expect((await state(page)).report).toBeNull();
  });
});
test.describe('Personal voyages',()=>{
  test.use({viewport:{width:390,height:844},hasTouch:true,isMobile:process.env.BROWSER!=='firefox'});
  test('a promise follows a renamed ship into its own fleet and survives a reload',async({page})=>{
    await choose(page,'new','start','rank','voyage','promise/0','close-panel',world(page,3),'jump/1/3','simulate','after');
    await page.reload();
    await choose(page,'continue','rank','voyage');
    await expect(act(page,'appoint/1')).toContainText('150/150 hull');
    await expect(act(page,'appoint/1')).toContainText('2 kills');
    await expect(act(page,'appoint/2')).toContainText('10/150 hull');
    await expect(act(page,'appoint/2')).toContainText('1 kill');
    await choose(page,'appoint/1');
    await expect(page.locator('dialog[open]')).toContainText('Peregrine · Keeper’s shield');
    await choose(page,'close-panel','fleets','manage/1');
    await expect(page.locator('.fleet-manager .registry-row').first()).toContainText('1 service point');
    await choose(page,'rename/1/1');
    await page.locator('#new-name').fill('Lamp of Solace');
    await choose(page,'name/1/1',page.getByRole('checkbox',{name:'Detach Lamp of Solace'}),'detach/1');
    const campaign=await state(page);
    const wing=campaign.fleets.find(f=>f.ships.some(u=>u.uid===1));
    expect(wing.ships).toHaveLength(1);
    expect(wing.ships[0].post).toBe('keeper');
    expect(campaign.factions[0].orders).toBe(2);
    await page.reload();
    await choose(page,'continue','rank','voyage');
    await expect(page.locator('dialog[open]')).toContainText('Lamp of Solace · Keeper’s shield');
    await choose(page,'close-panel','fleets','manage/'+wing.id);
    await expect(page.locator('.registry')).toContainText('Keeper’s shield');
  });

  test('a scout resolves a signal, earns a post and revisits the same choice on the map',async({page})=>{
    await choose(page,'new','leader/2','start','rank','voyage','promise/0','close-panel',
      'fleet/3',world(page,1),'jump/3/1','expand','inspect/6','jump/3/6','resolve/6/1');
    expect((await state(page)).worlds[6].heritage.choice).toBe(1);
    await choose(page,'rank','voyage');
    await expect(page.locator('dialog[open]')).toContainText('4/5 surveyed');
    await choose(page,'close-panel','home',world(page,3),'jump/1/3','simulate','after','rank','voyage','appoint/6');
    const campaign=await state(page);
    expect(campaign.admiral.voyage.target).toBe(6);
    expect(campaign.fleets.find(f=>f.id===3).ships[0].post).toBe('echo');
    await choose(page,'close-panel','fleet/3','expand','memory/6');
    await expect(page.locator('dialog[open]')).toContainText('Gather the pearls');
  });
});
test.describe('Narrow phone',()=>{
  test.use({viewport:{width:320,height:568},hasTouch:true,isMobile:process.env.BROWSER!=='firefox'});
  test('queue stays under a repeated tap and the replay fits',async({page})=>{
    await choose(page,'skirmish','lobby-learn','lesson-end','targets','mark/relay/0');
    await expect(page.locator('#coach')).toBeHidden();
    const {x,y,width,height}=await act(page,'queue').boundingBox();
    const tap=()=>page.touchscreen.tap(x+width/2,y+height/2);
    const b=await page.locator('#battle-board').boundingBox();
    await tap();
    await page.touchscreen.tap(b.x+b.width*.62,b.y+b.height*.34);
    await tap();
    await expect(act(page,'queue')).toHaveAttribute('aria-pressed','true');
    await choose(page,'targets','mark/relay/0');
    await expect(page.locator('.unit-card[data-queued="2"]')).toHaveCount(5);
    await choose(page,'battle-menu','delegate','view-replay');
    for(const selector of ['#replay-board','.transport','[data-act="watch-report"]']) {
      const rect=await page.locator(selector).boundingBox();
      expect(rect.x).toBeGreaterThanOrEqual(0);
      expect(rect.x+rect.width).toBeLessThanOrEqual(320);
    }
    await choose(page,'watch-report','leave-battle');
    await expect(act(page,'new')).toBeVisible();
  });
});
test('The Bell Run carries ship damage, previews both choices and returns to a working campaign',async({page})=>{
  await choose(page,'new','start','build/0','commission/0/lab','menu');
  const saved=await state(page);
  await choose(page,'skirmish','lobby-scenario/patrol','lobby-start','battle-menu','abandon-patrol');
  await expect(page.locator('#panel-title')).toHaveText('Leave the patrol?');
  await choose(page,'close-panel','delegate');
  const kite=page.locator('[data-crew="1"]');
  await expect(kite).toContainText('75 / 82');
  await expect(page.locator('.patrol-ship.lost')).toHaveCount(1);
  await choose(page,'patrol-watch','watch-report','close-panel','patrol-choice/escort');
  await expect(kite).toContainText('75 / 82');
  await expect(page.locator('[data-crew="7"]')).toContainText('Rook');
  await choose(page,'patrol-back','patrol-choice/yard');
  await expect(kite).toContainText('82 / 82');
  await expect(page.locator('[data-crew="7"]')).toHaveCount(0);
  await choose(page,'patrol-depart');
  await expect(page.locator('.unit-card')).toHaveCount(5);
  await expect(act(page,'unit/0')).toHaveAttribute('title',/\+6% damage/);
  await choose(page,'battle-menu','delegate','patrol-choice/refit');
  await expect(kite).toContainText('71 shield');
  await choose(page,'patrol-back','patrol-choice/pilots','patrol-depart','battle-menu','delegate');
  await expect(page.locator('#panel-title')).toHaveText('Rescue complete');
  await expect(page.locator('.patrol-record button')).toHaveCount(3);
  await expect(kite).toContainText('★★');
  await choose(page,'patrol-report/0','view-replay','watch-report','close-panel','patrol-home');
  await expect(page.locator('.galaxy')).toBeVisible();
  expect(await state(page)).toEqual(saved);
  await choose(page,'undo');
  expect((await state(page)).worlds[0].project).toBeNull();
});

test.describe('Patrol on a phone',()=>{
  test.use({viewport:{width:390,height:844},hasTouch:true,isMobile:process.env.BROWSER!=='firefox'});
  test('a withdrawal ends the run, a volunteer joins and leaving needs confirmation',async({page})=>{
    await choose(page,'skirmish','lobby-scenario/patrol','lobby-start','command/retreat','battle-menu','delegate');
    await expect(page.locator('#panel-title')).toHaveText('Patrol lost');
    await choose(page,'patrol-again','battle-menu','delegate','patrol-abort','close-panel','patrol-choice/escort','patrol-depart');
    await expect(page.locator('.units')).toContainText('Rook');
    await expect(act(page,'unit/0')).toHaveAttribute('title',/75\/82 hull/);
    await choose(page,'battle-menu','delegate','patrol-abort','leave-battle');
    await expect(act(page,'new')).toBeVisible();
    expect(await state(page)).toBeNull();
  });
});
async function atSecond(page,seconds) {
  await page.locator('#scrubber').evaluate((el,v)=>{
    el.value=String(Math.round(v*30));
    el.dispatchEvent(new Event('input',{bubbles:true}));
  },seconds);
}

test('a player can save Split horizon at 35 seconds and return to the exact losing record',async({page})=>{
  test.setTimeout(75_000);
  await page.evaluate(()=>localStorage.setItem('tide.preferences',JSON.stringify({autoPause:false})));
  await page.reload();
  await choose(page,'skirmish','lobby-scenario/divide','lobby-start','battle-menu','delegate');
  await expect(page.locator('#panel-title')).toContainText('Defeat');
  await choose(page,'view-replay');
  await atSecond(page,35);
  await choose(page,'watch-practice');
  await expect(page.locator('.practicing')).toBeVisible();
  await expect(page.locator('#clock')).toHaveText('01:35');
  await expect(page.locator('.unit-card:enabled')).toHaveCount(2);
  await expect(act(page,'deploy')).toBeHidden();
  await choose(page,'unit/3','targets','mark/relay/2');
  await expect(act(page,'unit/3')).toHaveAttribute('data-order','move');
  await choose(page,'speed/4','pause');
  const summary=page.locator('.practice-compare');
  await expect(summary).toContainText('Defeat · 52–70',{timeout:20000});
  await expect(summary).toContainText('Victory · 70–6');
  await expect(summary).toContainText('Practice from 00:35');
  await choose(page,'view-replay');
  await expect(act(page,'watch-practice')).toHaveCount(0);
  await page.locator('#highlights').selectOption('end');
  await expect(page.locator('#left-total')).toHaveText('70');
  await choose(page,'watch-report','rematch');
  await expect(page.locator('#clock')).toHaveText('01:35');
  await expect(act(page,'unit/3')).toHaveAttribute('data-order','auto');
  await choose(page,'battle-menu','leave-battle');
  await expect(page.locator('#scrubber')).toHaveValue('1050');
  await expect(act(page,'watch-toggle')).toHaveAttribute('aria-label','Play replay');
  await choose(page,'watch-report');
  await expect(page.locator('#panel-title')).toContainText('Defeat');
  await choose(page,'rematch');
  await expect(page.locator('.unit-card:enabled')).toHaveCount(6);
  await expect(act(page,'deploy')).toBeVisible();
  expect(await state(page)).toBeNull();
});

test.describe('Practice on a phone',()=>{
  test.use({viewport:{width:390,height:844},hasTouch:true,isMobile:process.env.BROWSER!=='firefox'});
  test('a practice retreat never costs the campaign its victory, promotion or fleet',async({page})=>{
    test.setTimeout(60_000);
    await choose(page,'new','start',world(page,3),'jump/1/3','simulate');
    const actual=await state(page);
    expect(actual.report.ourVictory).toBe(true);
    await choose(page,'view-replay');
    await atSecond(page,1.5);
    await choose(page,'watch-practice');
    await expect(page.locator('#compact-order')).toContainText('Practice');
    await choose(page,'command/retreat','battle-menu','delegate');
    await expect(page.locator('.practice-compare')).toContainText('Victory');
    await expect(page.locator('.practice-compare')).toContainText('Defeat');
    await choose(page,'leave-battle');
    await expect(page.locator('#scrubber')).toHaveValue('45');
    await choose(page,'watch-report');
    expect(await state(page)).toEqual(actual);
    await choose(page,'after');
    const saved=await state(page);
    expect(saved.fleets).toEqual(actual.fleets);
    expect(saved.admiral).toEqual(actual.admiral);
    expect(saved.battles).toHaveLength(1);
    expect(saved.worlds[3].vault).toBe(false);
    await choose(page,'log','log/battles','record/0','view-replay');
    await page.locator('#highlights').selectOption('end');
    await expect(act(page,'watch-practice')).toContainText('Practice from start');
    await choose(page,'watch-practice','battle-menu','leave-battle');
    await expect(page.locator('#moment')).toHaveText('Replay complete');
    await choose(page,'watch-report','close-panel','close-panel');
    await expect(page.locator('.galaxy')).toBeVisible();
    expect(await state(page)).toEqual(saved);
  });
  test('the Bell Run resumes its actual route choice after a practice loss',async({page})=>{
    await choose(page,'skirmish','lobby-scenario/patrol','lobby-start','battle-menu','delegate','patrol-watch');
    await atSecond(page,0);
    await choose(page,'watch-practice','command/retreat','battle-menu','delegate');
    await expect(page.locator('.practice-compare')).toContainText('Defeat');
    await choose(page,'leave-battle','watch-report','close-panel','patrol-choice/yard','patrol-depart');
    await expect(page.locator('.unit-card')).toHaveCount(5);
    await expect(act(page,'unit/0')).toHaveAttribute('title',/\+6% damage/);
    expect(await state(page)).toBeNull();
  });
});
test('using Space after keyboard orders starts the clock without activating the previous Hold button',async({page})=>{
  await choose(page,'skirmish','lobby-scenario/divide','lobby-start');
  await page.keyboard.press('Tab');
  await act(page,'command/hold').focus();
  for(const key of ['Enter','v','Enter','q','v','ArrowDown','Enter']) await page.keyboard.press(key);
  await expect(page.locator('.unit-card[data-queued="1"]')).toHaveCount(6);
  await expect(act(page,'command/hold')).toBeFocused();
  await page.keyboard.press('Space');
  await expect(page.locator('#pause')).toContainText('Pause');
  await expect(page.locator('.unit-card[data-order="move"][data-queued="1"]')).toHaveCount(6);
  await page.keyboard.press('Space');
  await expect(page.locator('#pause')).toContainText('Resume');
});
test('keyboard campaign focus follows the landing and a repeated Enter cannot withdraw a fleet',async({page})=>{
  await choose(page,'new');
  const enter=async key=>{await act(page,key).focus();await page.keyboard.press('Enter');};
  await enter('start');
  await expect(act(page,'prospects')).toBeFocused();
  await page.keyboard.press('Enter');
  await enter('jump/2/1');
  await expect(act(page,'settle/2')).toBeFocused();
  await page.keyboard.press('Enter');
  await enter('settle-as/2/learning');
  await expect(page.locator('.directive')).toBeFocused();
  await page.keyboard.press('Enter');
  await enter('study/drive');
  await expect(page.locator('.directive')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(act(page,'jump/1/3')).toBeFocused();
  await page.keyboard.down('Enter');
  await expect(page.locator('#panel-title')).toBeFocused();
  await act(page,'withdraw').focus();
  await page.keyboard.down('Enter');
  await page.keyboard.up('Enter');
  await expect(act(page,'withdraw')).toBeVisible();
  expect((await state(page)).pending.world).toBe(3);
  await page.keyboard.press('Enter');
  await expect(page.locator('.directive')).toBeFocused();
  await page.keyboard.press('Control+Enter');
  await expect(page.locator('.turn-button small')).toContainText('02');
});
test('the system motion preference follows the OS until the player overrides it',async({page})=>{
  await page.emulateMedia({reducedMotion:'reduce'});
  const root=page.locator('html');
  await expect(root).toHaveClass(/reduce/);
  await page.reload();
  await expect(root).toHaveClass(/reduce/);
  await choose(page,'settings');
  const motion=page.locator('[data-pref=motion]');
  await expect(motion).toHaveValue('system');
  await motion.selectOption('full');
  await expect(root).not.toHaveClass(/reduce/);
  await page.reload();
  await expect(act(page,'new')).toBeVisible();
  await expect(root).not.toHaveClass(/reduce/);
  await choose(page,'settings');
  await motion.selectOption('system');
  await expect(root).toHaveClass(/reduce/);
  await page.emulateMedia({reducedMotion:'no-preference'});
  await expect(root).not.toHaveClass(/reduce/);
});
test('J opens colony employment, and the project and construction previews follow the staffed shipyard',async({page})=>{
  await choose(page,'new','start','build/0','build/0/ships');
  const build='commission/0/frigate';
  await expect(act(page,build)).toContainText('2 upkeep per turn');
  await expect(act(page,build)).toContainText('2 turns');
  await choose(page,build);
  const initial=await state(page);
  await page.keyboard.press('j');
  await page.locator('#job-focus').selectOption('work');
  await expect(page.locator('[data-yield=work] b')).toHaveText('14');
  await expect(page.locator('.job-outlook')).toContainText('Frigate · 2 → 1 turn');
  await choose(page,'staff/0');
  await expect(act(page,'project/0')).toContainText('1 turn');
  await page.keyboard.press('Control+z');
  expect(await state(page)).toEqual(initial);
  await expect(act(page,'project/0')).toContainText('2 turns');
  await choose(page,'jobs/0','add-job/engineer','add-job/engineer','staff/0','end-turn');
  const built=await state(page);
  expect(built.worlds[0].project).toBeNull();
  expect(built.fleets.find(f=>f.id===1).ships.length).toBe(5);
});
test('campaign reinforcements retain their names, binds and individual orders',async({page})=>{
  test.setTimeout(75_000);
  await choose(page,'new','start',world(page,3),'jump/1/3');
  const before=await state(page);
  const check=page.locator('.support-check:has(input[value="3"])');
  await choose(page,'support',check,'support-preview');
  await expect(page.locator('.support-line')).toContainText('First Light + Wayfarer');
  await expect(page.locator('.support-line')).toContainText('1 extra order');
  expect(await state(page)).toEqual(before);
  await choose(page,'support',check,'support-preview');
  await expect(page.locator('.support-line')).not.toContainText('Wayfarer');
  await choose(page,'support',check,'support-preview','command-battle');
  const joined=await state(page);
  expect(joined.pending.attack).toEqual([1,3]);
  expect(joined.factions[0].orders).toBe(before.factions[0].orders-1);
  await expect(act(page,'wing/0')).toContainText('First Light');
  await expect(act(page,'wing/1')).toContainText('Wayfarer');
  await page.keyboard.press('1');
  await expect(page.locator('.unit-card[aria-pressed="true"]')).toHaveCount(4);
  await choose(page,'targets','mark/relay/0','unit/1','command/hold');
  await expect(act(page,'unit/1')).toHaveAttribute('data-order','hold');
  await expect(act(page,'unit/3')).toHaveAttribute('data-order','move');
  await expect(act(page,'unit/4')).toHaveAttribute('data-order','auto');
  await page.keyboard.press('Control+1');
  await expect(act(page,'wing/0')).toContainText('Alpha');
  await choose(page,'groups','pick-original/0','set-selection');
  await expect(page.locator('.unit-card[aria-pressed="true"]')).toHaveCount(4);
  await page.reload();
  await choose(page,'continue');
  await expect(page.locator('.support-line')).toContainText('Deployed');
  await expect(act(page,'support')).toHaveCount(0);
  await choose(page,'command-battle');
  expect(await state(page)).toEqual(joined);
  await choose(page,'battle-menu','delegate','delegate-confirm');
  const resolved=await state(page);
  expect(resolved.factions[0].orders).toBe(joined.factions[0].orders);
  await expect(page.locator('.outcome-side').first()).toContainText('Wayfarer');
  await choose(page,'view-replay','watch-practice');
  await expect(act(page,'wing/0')).toContainText('First Light');
  await expect(act(page,'wing/1')).toContainText('Wayfarer');
  expect(await state(page)).toEqual(resolved);
});
test.describe('Supporting fleets on a small phone',()=>{
  test.use({viewport:{width:320,height:568},hasTouch:true,isMobile:process.env.BROWSER!=='firefox'});
  test('support can be reviewed, ordered as a group and withdrawn without a second charge',async({page})=>{
    test.setTimeout(70_000);
    await choose(page,'new','start',world(page,3),'jump/1/3');
    await expect(act(page,'support')).toBeInViewport({ratio:.96});
    await choose(page,'support',page.locator('.support-check:has(input[value="3"])'),'support-preview');
    await expect(act(page,'support')).toBeInViewport({ratio:.96});
    await choose(page,'command-battle','groups');
    await expect(act(page,'pick-wing/0')).toContainText('First Light · 4');
    await expect(act(page,'pick-wing/1')).toContainText('Wayfarer · 1');
    await choose(page,'pick-wing/0','set-selection','targets','mark/relay/0','unit/1','command/hold');
    await expect(page.locator('.unit-card[data-order="move"]')).toHaveCount(3);
    await expect(page.locator('.unit-card[data-order="hold"]')).toHaveCount(1);
    await expect(act(page,'unit/4')).toHaveAttribute('data-order','auto');
    await page.reload();
    await choose(page,'continue','withdraw');
    const s=await state(page);
    expect(s.pending).toBeNull();
    expect(s.factions[0].orders).toBe(2);
    expect(s.fleets.filter(f=>!f.owner).map(f=>[f.at,f.moves])).toEqual([[0,0],[0,1],[0,1]]);
  });
});
test('keyboard deployment, rotation and queued waypoints work in open space',async({page})=>{
  await choose(page,'skirmish','lobby-scenario/siege','lobby-start');
  const keys=async(...values)=>{for(const k of values) await page.keyboard.press(k);};
  const hint=page.locator('#b-hint');
  await keys('1','d','ArrowRight');
  await expect(page.locator('#battle-board')).toBeFocused();
  await expect(hint).toContainText('Arrange · 260, 500');
  await keys('Enter');
  await expect(act(page,'deploy')).toHaveAttribute('aria-pressed','false');
  await expect(act(page,'reset-placement')).toBeVisible();
  await keys('m','ArrowDown','Shift+ArrowLeft','BracketRight');
  await expect(hint).toContainText('Move · 790, 550 · 23°');
  await keys('Enter','q','ArrowUp','ArrowUp','Enter');
  await expect(page.locator('.unit-card[data-order="move"][data-queued="1"]')).toHaveCount(3);
  await keys('x','ArrowRight','Escape','ArrowUp');
  await expect(hint).not.toContainText('confirm');
  await expect(page.locator('.unit-card[data-order="move"][data-queued="1"]')).toHaveCount(3);
  await keys('2','x','ArrowUp','Shift+BracketLeft','Enter');
  await expect(page.locator('.unit-card[data-order="attackMove"]')).toHaveCount(3);
  await expect(page.locator('.unit-card[data-order="auto"]')).toHaveCount(1);
  await page.setViewportSize({width:390,height:844});
  await expect(page.locator('#compact-order')).toBeVisible();
  await keys('m','ArrowUp','ArrowRight');
  await expect(page.locator('#compact-order')).toContainText('850, 550');
  await keys('Enter');
  await expect(page.locator('.unit-card[data-order="move"]')).toHaveCount(6);
});
test('flight school guides keyboard focus through the scout, escort and first contact',async({page})=>{
  await choose(page,'skirmish');
  await act(page,'lobby-learn').focus();
  await page.keyboard.press('Enter');
  for(const next of ['unit/1','targets','mark/relay/0','ability','unit/2','command/escort','unit/1','pause']) {
    await expect(act(page,next)).toBeFocused();
    await page.keyboard.press('Enter');
  }
  await expect(act(page,'wing/all')).toBeFocused({timeout:15_000});
  await page.keyboard.press('Enter');
  await expect(act(page,'targets')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('dialog .foe-mark:focus')).toHaveCount(1);
  await page.keyboard.press('Enter');
  await expect(page.locator('.unit-card[data-order="focus"]')).toHaveCount(5);
  await expect(act(page,'pause')).toBeFocused();
  await expect(page.locator('#lesson-guide')).toContainText('Resume');
});
test('command trials distinguish mission success from victory and keep the campaign undo stack',async({page})=>{
  test.setTimeout(80_000);
  await choose(page,'new','start');
  const initial=await state(page);
  await choose(page,'research','study/physics');
  const researched=await state(page);
  await choose(page,'menu','skirmish','lobby-scenario/trials','lobby-start');
  await expect(page.locator('#clock')).toHaveText('01:45');
  await choose(page,'trial-hint');
  await expect(page.locator('.trial-clue')).toContainText('Bulwark');
  await choose(page,'close-panel','battle-menu','delegate');
  const result=page.locator('.verdict');
  await expect(result).toContainText('Goal missed');
  await expect(page.locator('.battle-summary')).toContainText('Battle · Victory');
  await choose(page,'trial-help','close-panel','rematch','targets','mark/focus/5','finish-orders');
  await expect(result).toContainText('Trial complete');
  await expect(result).toContainText('Lane cleared at 1:30');
  await choose(page,'trial-original','watch-report','view-replay');
  await expect(page.locator('#highlights')).toContainText('Loom lost');
  await choose(page,'watch-practice','battle-menu','leave-battle','watch-report');
  await expect(result).toContainText('Trial complete');
  await choose(page,'leave-battle');
  await expect(page.locator('.challenge-list')).toContainText('1 of 3 complete');
  await choose(page,'close-panel');
  await expect(act(page,'end-turn')).toBeVisible();
  expect(await state(page)).toEqual(researched);
  await page.keyboard.press('Control+z');
  expect(await state(page)).toEqual(initial);
});

test.describe('command trials on a small phone',()=>{
  test.use({viewport:{width:320,height:568},hasTouch:true,isMobile:process.env.BROWSER!=='firefox'});
  test('one ship and two wings can beat the other trials and earn persistent marks',async({page})=>{
    test.setTimeout(90_000);
    await choose(page,'skirmish','lobby-scenario/trials','lobby-trial/folio','lobby-start');
    await choose(page,'unit/0','command/retreat','finish-orders');
    const result=page.locator('.verdict');
    await expect(result).toContainText('Folio was lost');
    await choose(page,'rematch','unit/0','ability','command/retreat','finish-orders');
    await expect(result).toContainText('Folio escaped with 22 hull. 6/6 crews survived.');
    await expect(act(page,'next-trial')).toBeInViewport({ratio:.95});
    await choose(page,'next-trial','finish-orders');
    await expect(result).toContainText('Goal missed');
    await choose(page,'rematch','ability','groups','pick-wing/0','set-selection','targets','mark/relay/0',
      'groups','pick-wing/1','set-selection','targets','mark/relay/1','finish-orders');
    await expect(result).toContainText('Trial complete');
    await expect(page.locator('.battle-summary')).toContainText('52 — 49 points');
    await choose(page,'leave-battle');
    await expect(act(page,'lobby-trial/signal')).toHaveAttribute('aria-pressed','true');
    await page.reload();
    await choose(page,'skirmish','lobby-scenario/trials');
    await expect(page.locator('.challenge-list')).toContainText('2 of 3 complete');
    await expect(act(page,'lobby-trial/folio')).toContainText('Complete');
    await expect(act(page,'lobby-trial/signal')).toContainText('Complete');
    expect(await state(page)).toBeNull();
  });
});

test('running a campaign plan preserves queued orders and requires confirmation',async({page})=>{
  await choose(page,'new','start',world(page,3),'jump/1/3','command-battle','targets','mark/relay/0');
  const before=await state(page);
  await page.keyboard.press('q');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Enter');
  await expect(page.locator('.unit-card[data-order="move"][data-queued="1"]')).toHaveCount(4);
  await choose(page,'battle-menu','finish-orders','close-panel');
  expect(await state(page)).toEqual(before);
  await choose(page,'finish-orders','run-confirm','view-replay');
  const inputs=(await state(page)).report.replay.inputs;
  expect(inputs.map(i=>i.command)).toEqual(['move','move']);
  expect(inputs[1].tick).toBeGreaterThan(0);
  await page.locator('#highlights').selectOption('end');
  await choose(page,'watch-report');
  await expect(act(page,'after')).toBeVisible();
});
test('a shared custom battle preserves both ordered fleets and works without clipboard access',async({page,baseURL})=>{
  test.setTimeout(60_000);
  await page.evaluate(()=>Object.defineProperty(navigator,'clipboard',{value:undefined,configurable:true}));
  await choose(page,'new','start','menu','skirmish','lobby-scenario/custom');
  const saved=await state(page);
  await page.locator('#arena').selectOption('shadow');
  await page.locator('#opponent').selectOption('3');
  await choose(page,'lobby-plus/blue/colony','lobby-minus/blue/frigate','lobby-plus/red/carrier','share','copy-link');
  await expect(page.locator('.copy-status')).toContainText('selected');
  const url=await page.locator('#share-url').inputValue();
  expect(url).toBe(baseURL+'#battle=custom&field=shadow&rival=3&blue=sfrcsa&red=sfcrfsr');
  expect(await page.locator('#share-url').evaluate(e=>e.selectionEnd-e.selectionStart)).toBe(url.length);
  await choose(page,'close-panel','lobby-start','battle-menu','finish-orders');
  const result=page.locator('.battle-report .twocol');
  const outcome=await result.innerText();
  await choose(page,'leave-battle','menu','title');
  await page.goto(url);
  await expect(act(page,'lobby-scenario/custom')).toHaveAttribute('aria-pressed','true');
  await expect(page.locator('#arena')).toHaveValue('shadow');
  await expect(page.locator('#opponent')).toHaveValue('3');
  await choose(page,'lobby-start','battle-menu','finish-orders');
  await expect(result).toHaveText(outcome,{useInnerText:true});
  expect(await state(page)).toEqual(saved);
  await page.reload();
  await expect(act(page,'continue')).toBeVisible();
  await expect(page.locator('#panel[open]')).toHaveCount(0);
});

test('a shared galaxy opens setup, respects an existing campaign and ignores links during play',async({page,baseURL})=>{
  await choose(page,'new','start','end-turn');
  const saved=await state(page);
  await choose(page,'menu','share');
  await expect(page.locator('#share-url')).toHaveValue(baseURL+'#campaign=ASTERION&admiral=0&level=standard');
  await choose(page,'close-panel','title','new','leader/2');
  const seed='Ηχώ · +#7 & 1';
  await page.locator('#galaxy-seed').fill(seed);
  await page.locator('#difficulty').selectOption('fierce');
  await choose(page,'share');
  const url=await page.locator('#share-url').inputValue();
  await choose(page,'close-panel','close-panel');
  await page.goto(url);
  await expect(page.locator('#galaxy-seed')).toHaveValue(seed);
  await expect(page.locator('#difficulty')).toHaveValue('fierce');
  await expect(act(page,'leader/2')).toHaveAttribute('aria-pressed','true');
  await choose(page,'start');
  await expect(act(page,'confirm-start')).toBeVisible();
  expect(await state(page)).toEqual(saved);
  await choose(page,'close-panel','close-panel','continue');
  await page.evaluate(()=>{location.hash='learn';});
  await expect(page.locator('#toast')).toContainText('new tab');
  await expect(act(page,'end-turn')).toBeVisible();
  expect(await state(page)).toEqual(saved);
});

test.describe('shared trials on a phone',()=>{
  test.use({viewport:{width:320,height:568},hasTouch:true,isMobile:process.env.BROWSER!=='firefox'});
  test('a link opens Flight school, trials can be shared, and bad links stay at the title',async({page,baseURL})=>{
    await page.goto('./#trial=folio');
    await expect(act(page,'lobby-trial/folio')).toHaveAttribute('aria-pressed','true');
    await choose(page,'share');
    await expect(page.locator('#share-url')).toHaveValue(baseURL+'#trial=folio');
    await choose(page,'close-panel','lobby-start');
    await expect(page.locator('#mission-bar')).toContainText('Folio');
    await choose(page,'battle-menu','leave-battle','close-panel');
    await page.goto('./#battle=custom&field=haven&blue=s&red=&rival=2');
    await expect(page.locator('#toast')).toContainText('unrecognized');
    await choose(page,'skirmish','share','toggle-lesson');
    const url=await page.locator('#share-url').inputValue();
    expect(url).toBe(baseURL+'#learn');
    await choose(page,'close-panel','close-panel');
    await page.goto(url);
    await expect(page.locator('#lesson-guide')).toContainText('Daybreak');
    await expect(act(page,'pause')).toContainText('Begin');
    expect(await state(page)).toBeNull();
  });
});
test('saved campaigns retain jobs through a new admiral, file export and deletion',async({page})=>{
  test.setTimeout(90_000);
  await page.setViewportSize({width:1024,height:600});
  await choose(page,'new');
  await expect(page.locator('.seed-preview')).toBeInViewport({ratio:0.95});
  await choose(page,'start','research','study/physics','jobs/0');
  await page.locator('#job-focus').selectOption('growth');
  await choose(page,'staff/0');
  const opening=await state(page);
  await page.keyboard.press('Control+s');
  await choose(page,'slot-save/0');
  const name='Solace <First> & Haven';
  await page.locator('#slot-name').fill(name);
  await page.locator('#slot-name').press('Enter');
  const first=page.locator('[data-slot="0"]');
  await expect(first).toContainText(name);
  await choose(page,'close-panel','end-turn');
  const second=await state(page);
  expect(second.turn).toBe(2);
  await choose(page,'menu','title','new','leader/2','start','before-new');
  await expect(first).toContainText('Turn 01');
  await choose(page,'slot-save/1','slot-confirm');
  await expect(page.locator('[data-slot="1"]')).toContainText('Turn 02');
  await choose(page,'close-panel','confirm-start');
  await expect(act(page,'end-turn')).toBeVisible();
  expect((await state(page)).admiral.id).toBe(2);
  await choose(page,'menu','slots','slot-load/0');
  const download=page.waitForEvent('download');
  await choose(page,'slot-export');
  const file=await download;
  expect(file.suggestedFilename()).toBe('Asterion-turn-1.json');
  await choose(page,'slot-confirm');
  await expect(act(page,'end-turn')).toBeVisible();
  expect(await state(page)).toEqual(opening);
  await expect(act(page,'undo')).toBeDisabled();
  await page.reload();
  await choose(page,'slots','slot-remove/0','close-panel');
  await expect(first).toContainText(name);
  await choose(page,'slot-remove/0','slot-confirm');
  await expect(first).toContainText('Empty slot');
  await page.reload();
  await choose(page,'slots');
  await expect(first).toContainText('Empty slot');
  await choose(page,'slot-load/1','slot-confirm');
  await expect(act(page,'end-turn')).toBeVisible();
  expect(await state(page)).toEqual(second);
  await choose(page,'menu','slots');
  const chooser=page.waitForEvent('filechooser');
  await choose(page,'import');
  await (await chooser).setFiles(await file.path());
  await choose(page,'import-confirm');
  await expect(act(page,'end-turn')).toBeVisible();
  expect(await state(page)).toEqual(opening);
});

test('a stale save dialog cannot erase a newer slot and denied storage leaves files usable',async({page})=>{
  test.setTimeout(90_000);
  await choose(page,'new','start','menu','slots','slot-save/0','slot-confirm');
  await expect(act(page,'slot-load/0')).toBeVisible();
  await choose(page,'slot-remove/0');
  const other=await page.context().newPage();
  await other.goto('./');
  await choose(other,'slots','slot-save/0');
  await other.locator('#slot-name').fill('A second chance');
  await choose(other,'slot-confirm');
  await expect(other.locator('[data-slot="0"]')).toContainText('A second chance');
  await other.close();
  await choose(page,'slot-confirm');
  await expect(page.locator('#toast')).toContainText('another tab');
  await expect(page.locator('[data-slot="0"]')).toContainText('A second chance');
  await choose(page,'close-panel');
  await page.evaluate(()=>Object.defineProperty(window,'indexedDB',{get(){throw new Error('Storage disabled');}}));
  await choose(page,'slots');
  await expect(page.locator('.save-library')).toContainText('unavailable');
  await expect(act(page,'import')).toBeVisible();
  const download=page.waitForEvent('download');
  await choose(page,'export');
  expect((await download).suggestedFilename()).toBe('Asterion-turn-1.json');
  await page.reload();
  await choose(page,'slots');
  await expect(page.locator('[data-slot="0"]')).toContainText('A second chance');
});

test.describe('small screen checkpoints',()=>{
  test.use({viewport:{width:320,height:568},hasTouch:true,isMobile:process.env.BROWSER!=='firefox'});
  test('a pending battle survives a slot replacement and restarts at deployment',async({page})=>{
    test.setTimeout(90_000);
    await choose(page,'new','start','menu','slots','slot-save/2','slot-confirm');
    await expect(act(page,'slot-load/2')).toBeVisible();
    await choose(page,'close-panel','close-panel',world(page,3),'jump/1/3');
    const encounter=await state(page);
    await choose(page,'command-battle','battle-menu','leave-campaign','title','slots','slot-save/2','close-panel');
    await expect(page.locator('[data-slot="2"]')).toContainText('1 colony');
    await choose(page,'slot-save/2','slot-confirm');
    await expect(page.locator('[data-slot="2"]')).toContainText('Battle at Seraph');
    await choose(page,'close-panel','continue','simulate','after','menu','slots','slot-load/2','slot-confirm');
    await expect(act(page,'command-battle')).toBeVisible();
    expect(await state(page)).toEqual(encounter);
    await choose(page,'command-battle');
    await expect(page.locator('.unit-card')).toHaveCount(4);
  });
});

test('a short laptop keeps opening choices, support and the active encounter visible',async({page})=>{
  await page.setViewportSize({width:1280,height:720});
  await choose(page,'new');
  const preview=page.locator('.seed-preview');
  await expect(preview).toBeInViewport({ratio:0.95});
  await page.setViewportSize({width:854,height:480});
  await expect(preview).toBeInViewport({ratio:0.95});
  await page.setViewportSize({width:1024,height:600});
  await choose(page,'start','prospects','jump/2/1','settle/2','settle-as/2/industry','home',world(page,3),'jump/1/3');
  await expect(act(page,'support')).toBeInViewport({ratio:0.95});
  await page.reload();
  await page.setViewportSize({width:854,height:480});
  await expect(act(page,'continue').locator('small')).toBeInViewport({ratio:0.95});
  await expect(act(page,'continue')).toContainText('In battle');
});
test.describe('direct touch orders',()=>{
  test.use({viewport:{width:360,height:740},hasTouch:true,isMobile:process.env.BROWSER!=='firefox'});
  test('dragging an unselected ship previews that ship alone and a cancel keeps the wing',async({page,browserName})=>{
    await choose(page,'skirmish','lobby-scenario/passage','lobby-start','groups','pick-wing/0','set-selection','queue');
    const board=page.locator('#battle-board');
    const label=page.locator('#compact-order');
    const selected=page.locator('.unit-card[aria-pressed=true]');
    const moving=page.locator('.unit-card[data-order="move"]');
    await expect(selected).toHaveCount(4);
    await expect(label).toContainText('Queue');
    const {x,y,width,height}=await board.boundingBox();
    const scale=Math.min((height-35)/1600,(width-7)/1000);
    const point=(a,b)=>({x:Math.round(x+width/2+(b-500)*scale),y:Math.round(y+height/2-(a-800)*scale)});
    const from=point(240,885),to=point(780,710);
    // Playwright exposes native touch drags through Chromium CDP. In
    // other engines dispatch the same PointerEvents to the canvas. A
    // synthetic pointer has no implicit capture to transfer to the board.
    const cdp=browserName==='chromium'?await page.context().newCDPSession(page):null;
    if(!cdp) await board.evaluate(canvas=>{
      const capture=canvas.setPointerCapture.bind(canvas);
      canvas.setPointerCapture=id=>{if(id!==8801)capture(id);};
    });
    const send=(type,p)=>cdp
      ? cdp.send('Input.dispatchTouchEvent',{type,touchPoints:p?[p]:[]})
      : board.evaluate((canvas,{type,pos})=>{
        const event={touchStart:'pointerdown',touchMove:'pointermove',touchEnd:'pointerup',touchCancel:'pointercancel'}[type];
        canvas.dispatchEvent(new PointerEvent(event,{pointerId:8801,pointerType:'touch',bubbles:true,
          clientX:pos.x,clientY:pos.y,buttons:type==='touchEnd'?0:1}));
      },{type,pos:p||to});
    const drag=async()=>{
      await send('touchStart',from);
      await send('touchMove',{x:(from.x+to.x)/2,y:(from.y+to.y)/2});
      await send('touchMove',to);
    };
    await drag();
    await expect(label).toHaveText('Move · Cloudline only');
    await expect(selected).toHaveCount(4);
    await expect(moving).toHaveCount(0);
    await send('touchCancel');
    await expect(label).toContainText('Queue');
    await expect(selected).toHaveCount(4);
    await expect(moving).toHaveCount(0);
    await drag();
    await expect(label).toHaveText('Move · Cloudline only');
    await send('touchEnd');
    await cdp?.detach();
    await expect(selected).toHaveCount(1);
    await expect(moving).toHaveCount(1);
    await expect(moving).toContainText('Cloudline');
    await expect(act(page,'queue')).toHaveAttribute('aria-pressed','false');
    await page.keyboard.press('1');
    await expect(selected).toHaveCount(4);
    await act(page,'command/move').click();
    await expect(label).toContainText('Choose a destination');
    await page.touchscreen.tap(from.x,from.y);
    await expect(selected).toHaveCount(4);
    await expect(moving).toHaveCount(5);
  });
});
test('a second tab can recover a paused autosave without rolling back the other campaign',async({page})=>{
  test.setTimeout(90_000);
  await choose(page,'new','start');
  const other=await page.context().newPage();
  await other.goto('./');
  await choose(other,'continue','end-turn');
  const later=await state(other);
  expect(later.turn).toBe(2);
  await expect(page.locator('body')).toHaveAttribute('data-unsaved','');
  await choose(page,'research','study/physics','menu','slots');
  await expect(page.locator('.slot-autosave')).toContainText('Turn 01');
  expect(await state(page)).toEqual(later);
  await choose(page,'slot-save/0','slot-confirm');
  await expect(page.locator('[data-slot="0"]')).toContainText('Turn 01');
  await choose(page,'slot-resume');
  await expect(page.locator('dialog .snapshot').first()).toContainText('Turn 02');
  await choose(other,'end-turn');
  const latest=await state(other);
  await choose(page,'slot-confirm');
  await expect(act(page,'slot-resume')).toBeVisible();
  expect(await state(page)).toEqual(latest);
  await choose(page,'slot-resume','slot-confirm');
  await expect(page.locator('body')).not.toHaveAttribute('data-unsaved','');
  await expect(page.locator('.slot-autosave')).toContainText('Autosave');
  await expect(other.locator('body')).toHaveAttribute('data-unsaved','');
  await other.close();
  const recovered=await state(page);
  expect(recovered.turn).toBe(1);
  expect(recovered.factions[0].research).toBe('physics');
});

test('a blocked autosave stays marked through redraws and can be rescued from a slot',async({page})=>{
  await page.evaluate(()=>Object.defineProperty(window,'localStorage',{get(){throw new Error('Storage disabled');}}));
  await choose(page,'new','start',world(page,1),'home');
  await expect(page.locator('.local-status')).toBeHidden();
  await expect(page.locator('.chart-caption .save-alert')).toBeVisible();
  await choose(page,'menu','slots');
  await expect(page.locator('.save-library')).toContainText('Autosave unavailable');
  await choose(page,'slot-save/0','slot-confirm');
  await expect(act(page,'slot-load/0')).toBeVisible();
  await page.reload();
  expect(await state(page)).toBeNull();
  await choose(page,'slots','slot-load/0','slot-confirm');
  await expect(act(page,'end-turn')).toBeVisible();
  await expect(page.locator('.local-status')).toContainText('Autosaved');
  await expect(page.locator('.local-status')).toBeVisible();
  expect((await state(page)).turn).toBe(1);
});
test('Flight school can hand a distressed scout back to its captain while everyone else keeps Focus',async({page})=>{
  test.setTimeout(75_000);
  await choose(page,'skirmish','lobby-learn','unit/1','targets','mark/relay/0','ability',
    'unit/2','command/escort','unit/1','pause');
  const lesson=page.locator('#lesson-guide');
  await expect(lesson).toContainText('Select Fleet',{timeout:15_000});
  await choose(page,'wing/all','targets','mark/focus/5');
  await expect(lesson).toContainText('replaces the escort');
  await choose(page,'pause');
  await expect(act(page,'distress')).toContainText('Daybreak',{timeout:15_000});
  await expect(lesson).toContainText('hull alert');
  await choose(page,'distress');
  await expect(lesson).toContainText('Try Auto');
  await choose(page,'command/auto');
  await expect(lesson).toContainText('others keep their orders');
  await expect(page.locator('.unit-card[data-order="focus"]')).toHaveCount(4);
  await expect(act(page,'unit/1')).toHaveAttribute('data-order','auto');
  await choose(page,'battle-menu','finish-orders');
  await expect(page.locator('.outcome-ship').filter({hasText:'Daybreak'})).not.toHaveClass(/lost/);
  await expect(page.locator('.outcome-ship').filter({hasText:'Daybreak'})).toContainText(' / ');
});

test('one scout can overturn the relay race while the captains fly the other five ships',async({page})=>{
  await choose(page,'skirmish','lobby-scenario/divide','lobby-start','unit/5','targets','mark/relay/2');
  await expect(page.locator('#battle-notice')).toContainText('abilities');
  await expect(page.locator('.unit-card[data-order="auto"]')).toHaveCount(5);
  await expect(page.locator('.unit-card[data-order="move"]')).toContainText('Wanderer');
  await choose(page,'battle-menu','finish-orders');
  await expect(page.locator('#panel-title')).toContainText('Victory');
  await expect(page.locator('.battle-summary')).toContainText('70');
  await expect(page.locator('.battle-summary')).toContainText('11');
});
test('First watch can leave a live encounter, retry and finish without spending the campaign undo',async({page})=>{
  test.setTimeout(90_000);
  await choose(page,'new','start');
  const initial=await state(page);
  await choose(page,'research','study/drive');
  const active=await state(page);
  await choose(page,'menu','scenarios','briefing/seraph','scenario-play/seraph');
  await expect(page.locator('.chart-caption')).toContainText('Practice');
  await expect(act(page,'skirmish')).toHaveCount(0);
  await choose(page,world(page,3),'jump/1/3','command-battle','battle-menu');
  await expect(act(page,'leave-campaign')).toHaveText('Leave scenario');
  await choose(page,'leave-campaign','scenario-leave');
  expect(await state(page)).toEqual(active);
  await choose(page,'guide','scenarios','briefing/seraph','scenario-play/seraph');
  await page.keyboard.press('Control+s');
  await choose(page,'prospects','jump/2/1','settle/2','settle-as/2/industry','home',world(page,3),'jump/1/3');
  await choose(page,'support',page.locator('.support-check:has(input[value="3"])'),'support-preview','command-battle');
  await expect(page.locator('.unit-card')).toHaveCount(5);
  await choose(page,'battle-menu','delegate','delegate-confirm');
  await expect(act(page,'after')).toContainText('Continue scenario');
  expect(await state(page)).toEqual(active);
  await choose(page,'after','end-turn');
  await expect(page.locator('#panel-title')).toHaveText('With distinction');
  await choose(page,'scenario-leave');
  await expect(page.locator('.chart-caption')).toContainText('Autosaved');
  expect(await state(page)).toEqual(active);
  await choose(page,'undo');
  expect(await state(page)).toEqual(initial);
});
test.describe('Battle detail on a high-density phone',()=>{
  test.use({viewport:{width:390,height:844},deviceScaleFactor:2,hasTouch:true,isMobile:process.env.BROWSER!=='firefox'});
  test('Smooth keeps touch orders aligned and restores sharp detail when play or replay pauses',async({page})=>{
    test.setTimeout(65000);
    await choose(page,'settings');
    const setting=page.getByRole('combobox',{name:'Battle detail'});
    await expect(setting).toHaveValue('auto');
    await page.setViewportSize({width:320,height:568});
    await setting.selectOption('smooth');
    for (const combo of [setting,page.getByRole('combobox',{name:'Motion'})]) {
      const rect=await combo.boundingBox();
      expect(rect.width).toBeGreaterThanOrEqual(105);
      expect(rect.x+rect.width).toBeLessThanOrEqual(320);
    }
    await page.setViewportSize({width:390,height:844});
    await page.reload();
    await choose(page,'settings');
    await expect(setting).toHaveValue('smooth');
    await choose(page,'close-panel','skirmish','lobby-start','wing/all','command/hold');
    const detail=(id,value)=>expect.poll(()=>page.locator(id).evaluate(c=>Math.round(100*c.width/c.getBoundingClientRect().width))).toBe(value);
    const board=page.locator('#battle-board');
    await detail('#battle-board',200);
    const rect=await board.boundingBox();
    await choose(page,'pause');
    await detail('#battle-board',125);
    await choose(page,'unit/1','command/move');
    await page.touchscreen.tap(rect.x+rect.width/2,rect.y+rect.height/2);
    await expect(act(page,'unit/1')).toHaveAttribute('data-order','move');
    await expect(page.locator('.unit-card[data-order="hold"]')).toHaveCount(4);
    await choose(page,'pause');
    await detail('#battle-board',200);
    expect(await board.boundingBox()).toEqual(rect);
    await choose(page,'battle-menu','delegate','view-replay');
    await detail('#replay-board',125);
    await choose(page,'watch-toggle');
    await detail('#replay-board',200);
    await choose(page,'watch-toggle');
    await detail('#replay-board',125);
    await page.locator('#scrubber').fill('30');
    await detail('#replay-board',200);
  });
});
