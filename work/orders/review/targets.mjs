import assert from 'node:assert/strict';
import { browser,battle,revision,errors } from './browser.mjs';
console.log('bundle',revision);

async function check(w,h) {
  const {page,label,shot,button,hit,state,touch}=await battle(w,h,w<1000,'passage');
  const key=k=>page.keyboard.press(k);
  const open=()=>touch?hit('targets'):key('v');
  const labelOf=key=>button(key).locator('b').innerText();
  const log=(stage,data)=>console.log(label,stage,JSON.stringify(data));
  const depth=async()=> (await state()).depth.slice(0,4);
  try {
    await hit('wing/0');
    await open();
    assert.equal(await labelOf('mark/relay/0'),'Move');
    if(touch)await hit('mark/relay/0');
    else {
      assert.equal(await page.evaluate(()=>document.activeElement.dataset.act),'mark/relay/0');
      await key('Enter');
    }
    assert.deepEqual((await state()).orders.slice(0,4),['move','move','move','move']);
    await hit('unit/2','queue','command/attackMove');
    await open();
    assert.equal(await labelOf('mark/relay/1'),'Queue Advance');
    assert.equal(await labelOf('mark/focus/20'),'Queue Focus');
    assert.equal(await labelOf('mark/select/0'),'Select');
    const boxes=await page.evaluate(()=>{
      const buttons=[...document.querySelectorAll('.target-list .mark')];
      const clipped=buttons.filter(el=>el.scrollWidth>el.clientWidth+1 ||
        el.getBoundingClientRect().right>innerWidth+1 || el.getBoundingClientRect().left<0);
      return {count:buttons.length,clipped:clipped.map(b=>b.dataset.act),
        shortest:Math.round(Math.min(...buttons.map(b=>b.getBoundingClientRect().height)))};
    });
    log('list',boxes);
    await shot('target-list');
    if(!touch) {
      await key('ArrowDown');
      assert.equal(await page.evaluate(()=>document.activeElement.dataset.act),'mark/relay/1');
      await key('Enter');
    } else await hit('mark/relay/1');
    assert.deepEqual(await depth(),[0,0,1,0]);

    // Friendly rows select a new ship without replacing anyone's active route.
    await hit('queue','targets','mark/select/1');
    assert.deepEqual((await state()).selected,[1]);
    assert.deepEqual(await depth(),[0,0,1,0]);
    assert.equal((await state()).queue,'false');

    await hit('wing/0','queue');
    await open();
    await hit('mark/focus/20');
    assert.deepEqual(await depth(),[1,1,2,1]);
    assert.equal((await state()).queue,'disabled');
    log('joint-focus',await state());
    await shot('target-mixed');

    // Escort is an ordinary override. The protected ship keeps its route.
    await hit('unit/1','command/escort','targets');
    assert.ok(await button('mark/escort/1').isDisabled());
    assert.equal(await labelOf('mark/escort/2'),'Escort');
    await shot('target-escort');
    await hit('mark/escort/2');
    assert.equal((await state()).orders[1],'escort');
    assert.deepEqual(await depth(),[1,0,2,1]);
    log('escort',await state());

    // Opening Targets in a live fight pauses it. Back resumes with the same
    // one-shot Queue, and a later selection dispatches through the recorder.
    await hit('unit/4','targets','mark/relay/1','pause','queue','targets');
    const clock=(await state()).clock;
    await page.waitForTimeout(1150);
    assert.equal((await state()).clock,clock);
    await hit('close-panel');
    assert.equal((await state()).queue,'true');
    assert.equal(await page.locator('.combat').evaluate(el=>el.classList.contains('paused')),false);
    await hit('targets','mark/focus/18');
    const live=await state();
    assert.equal(live.orders[4],'move');
    assert.equal(live.depth[4],1);
    assert.equal(await page.locator('.combat').evaluate(el=>el.classList.contains('paused')),false);
    log('live',live);
    await hit('pause','battle-menu','delegate','view-replay');
    await page.waitForSelector('#replay-board');
    await page.locator('#highlights').selectOption('end');
    assert.equal(await page.locator('#moment').innerText(),'Replay complete');
    await hit('watch-report');
    log('report',await page.locator('.battle-summary').innerText());
  } catch (err) {
    await shot('target-failed');
    throw err;
  } finally {
    await page.close();
  }
}
const devices={desktop:[1366,768],small:[320,568],phone:[390,844],wide:[568,320]};
try {
  const names=process.argv.slice(2);
  for (const size of names.length?names:Object.keys(devices)) {
    await check(...devices[size]).catch(err=>{console.error(size,'FAILED',err.message);process.exitCode=1;});
  }
} finally {
  await browser.close();
  assert.deepEqual(errors,[]);
}
