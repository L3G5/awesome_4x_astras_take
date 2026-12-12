import assert from 'node:assert/strict';

export async function groups({battle,hit,state,action,screen,out}) {
  for (const [width,height,touch] of [[320,568,true],[844,390,true],[1366,768,false]]) {
    const p = await battle(width,height,touch,'passage');
    const check = async id=>{
      const label = p.locator('.ship-check').filter({has:p.locator('input[value="'+id+'"]')});
      if (touch) await label.tap(); else await label.click();
    };
    const before = await state(p);
    await hit(p,'groups');
    await screen(p,'groups-start');
    await hit(p,'uncheck');
    assert.equal(await action(p,'save-wing').isDisabled(),true);
    assert.equal(await action(p,'set-selection').isDisabled(),true);
    await check(0);
    await check(11);
    await hit(p,'close-panel');
    assert.deepEqual((await state(p)).selected, before.selected);
    await hit(p,'groups');
    await hit(p,'uncheck');
    await check(0);
    await check(11);
    await p.locator('#slot').selectOption('8');
    await screen(p,'groups-two');
    await hit(p,'save-wing');
    assert.deepEqual((await state(p)).selected,[0,11]);
    await hit(p,'command/hold');
    await hit(p,'wing/all');
    await hit(p,'wing/8');
    const recalled = await state(p);
    assert.deepEqual(recalled.selected,[0,11]);
    assert.deepEqual(recalled.orders.map((o,i)=>o==='hold'?i:null).filter(v=>v!==null),[0,11]);
    await screen(p,'groups-recall');
    await hit(p,'pause');
    await hit(p,'groups');
    const paused = await state(p);
    await p.waitForTimeout(1150);
    assert.equal((await state(p)).time,paused.time);
    await hit(p,'pick-wing/1');
    await hit(p,'set-selection');
    const resumed = await state(p);
    assert.deepEqual(resumed.selected,[4,5,6,7]);
    out('group-check',{ width,height, saved:recalled.selected, active:resumed.selected, timeHeld:paused.time, playing:resumed.pause });
    await p.close();
  }
}
