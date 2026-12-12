// Winter crossing uses twelve ships per side. Check crowded deployment and
// cancellation while preserving a wing's remaining queued orders.
import assert from 'node:assert/strict';
import { browser,battle,revision,errors } from './browser.mjs';
console.log('bundle',revision);
const devices=[[320,568],[390,844],[568,320],[844,390]];
for (const [w,h] of devices) {
  const {page,hit,state,shot,config,place,layout,label}=await battle(w,h,true,'passage');
  try {
    await hit('wing/2','command/move');
    await place(config.points[1]);
    const wing=[8,9,10,11];
    assert.deepEqual((await state()).selected,wing);
    await hit('queue','command/attackMove');
    await place(config.points[0]);
    assert.deepEqual((await state()).depth.slice(8),[1,1,1,1]);
    const {covered,clipped,spacing,obstacles}=await layout();
    console.log(label,'approach',JSON.stringify({covered,clipped,spacing,obstacles}));
    assert.deepEqual(covered,[]);
    assert.deepEqual(clipped,[]);
    assert.ok(spacing>=0);
    await hit('queue','command/focus');
    await place(20);
    await shot('wing');
    const queued=await state();
    console.log(label,'marked',JSON.stringify(queued));
    assert.deepEqual(queued.depth.slice(8),[2,2,2,2]);
    await hit('unit/9','command/retreat');
    assert.deepEqual((await state()).depth.slice(8),[2,0,2,2]);
    await hit('wing/2','clear-queue');
    const cleared=await state();
    assert.deepEqual(cleared.depth.slice(8),[0,0,0,0]);
    assert.deepEqual(cleared.orders.slice(8),['move','retreat','move','move']);
    await hit('queue');
    await place({x:650,y:500});
    assert.deepEqual((await state()).depth.slice(8),[1,0,1,1]);
    await hit('speed/4','pause');
    await page.waitForTimeout(1300);
    await hit('pause');
    console.log(label,'after-retreat',JSON.stringify(await state()));
    await shot('retreat');
  } catch(err) {
    console.error(label,err.message);
    process.exitCode=1;
    await shot('crowded-failure');
  } finally {
    await page.close();
  }
}
await browser.close();
assert.deepEqual(errors,[]);
