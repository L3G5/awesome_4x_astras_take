// Exercise the player-facing UI only. The page has no test hooks.
import assert from 'node:assert/strict';
import {run} from './play.mjs';

const alpha=[0,1,2,3];
await run(async({page,touch,hit,report,shot,drag,point,action})=>{
  if (touch) {
    await hit('wing/0');
    assert.deepEqual((await report('Alpha selected')).selected,alpha);
    await drag(await point(240,885),await point(780,710),'left','preview');
    const after=await report('Dragged unselected Cloudline');
    await shot('drop');
    assert.deepEqual(after.selected,[8]);
    assert.deepEqual(after.orders.Move,[8]);
    await hit('wing/0','formation','layout/wedge');
    // Explicit Move and a drag on a selected member both keep Alpha.
    await hit('command/move');
    await page.touchscreen.tap(...await point(730,230));
    assert.deepEqual((await report('Explicit Move')).selected,alpha);
    await drag(await point(240,115),await point(800,244),'left','alpha-preview');
    const wing=await report('Dragged selected Peregrine');
    assert.deepEqual(wing.selected,alpha);
    assert.deepEqual(wing.orders.Move,[0,1,2,3,8]);
  } else {
    await drag(await point(225,55),await point(330,445),'left','screen');
    assert.deepEqual((await report('Box Alpha')).selected,alpha);
    // Shift-click a nearby escort into a custom group and recall it.
    await page.keyboard.down('Shift');
    await page.mouse.click(...await point(276,500));
    await page.keyboard.up('Shift');
    const screen=[...alpha,4];
    assert.deepEqual((await report('Added Pilgrim')).selected,screen);
    await page.keyboard.press('Control+5');
    await page.keyboard.press('3');
    await page.keyboard.press('5');
    assert.deepEqual((await report('Saved and recalled 5')).selected,screen);
    await hit('formation','layout/wedge');
    await drag(await point(800,244),await point(940,175),'right','facing');
    assert.deepEqual((await report('Wedge to A')).orders.Move,screen);
    await page.keyboard.down('Shift');
    await drag(await point(925,255),await point(1145,255),'right','queued');
    await page.keyboard.up('Shift');
    assert.deepEqual((await report('Queued second leg')).orders['Move +1'],screen);
    await page.keyboard.press('3');
    await drag(await point(800,756),await point(970,792),'right');
  }
  // Open and save a custom squad while paused, then recall it from Groups.
  await hit('groups','uncheck');
  for (const i of [5,6,7]) {
    const input=page.locator('.ship-check').filter({has:page.locator('input[value="'+i+'"]')});
    await (touch?input.tap():input.click());
  }
  await page.locator('#slot').selectOption('7');
  await hit('save-wing');
  assert.deepEqual((await report('Saved 8')).selected,[5,6,7]);
  if (touch) await hit('wing/0','wing/7');
  else await page.keyboard.press('3').then(()=>page.keyboard.press('8'));
  assert.deepEqual((await report('Recalled 8')).selected,[5,6,7]);
  await hit('speed/2','pause');
  await page.waitForTimeout(1300);
  if (touch) await hit('pause');
  else await page.keyboard.press('Space');
  const paused=await report('Paused while approaching');
  assert.match(paused.pause,/Resume/);
  await hit('command/attackMove');
  const aim=await point(805,752);
  if(touch) await page.touchscreen.tap(...aim);
  else await page.mouse.click(...aim);
  await shot('paused');
  const directed=await report('Directed group while paused');
  assert.equal(directed.clock,paused.clock);
  assert.deepEqual(directed.orders.Advance,[5,6,7]);
  await hit('speed/4','pause');
  await page.locator('#hull-alarm').waitFor({state:'visible',timeout:18000});
  const warning=await report('Critical hull auto-pause');
  await shot('distress');
  await hit('distress');
  const vessel=await report('Selected damaged ship');
  assert.equal(vessel.selected.length,1);
  assert.equal(vessel.clock,warning.clock);
  await hit('command/retreat');
  const rescue=await report('Retreat just this ship');
  assert.deepEqual(rescue.orders.Retreat,vessel.selected);
  await shot('rescue');
  await hit('wing/7');
  assert.deepEqual((await report('Regained group 8')).selected,[5,6,7]);
});
