import assert from 'node:assert/strict';
import { browser,battle,revision,errors } from './browser.mjs';
const devices={desktop:[1366,768],touch:[390,844,true],small:[320,568,true],wide:[844,390,true],narrow:[568,320,true]};
async function probe(device) {
  const ui=await battle(...device);
  const {page,label,hit,button,shot,state,layout,place,touch}=ui;
  const log=(name,value)=>console.log(label,name,JSON.stringify(value));
  try {
    await hit('wing/0','command/move');
    await place({x:400,y:320});
    const first=await state();
    assert.deepEqual(first.selected,[0,1,2]);
    assert.deepEqual(first.orders.slice(0,3),['move','move','move']);
    if(touch) {
      await hit('queue','command/attackMove');
      await place({x:405,y:535});
    } else {
      await page.keyboard.press('x');
      await place({x:405,y:535},true,{x:510,y:635});
    }
    log('queued-advance',await state());
    assert.deepEqual((await state()).depth,[1,1,1,0,0]);
    if(touch) await hit('queue','command/focus');
    await place(7,!touch);
    log('queued-focus',await state());
    const geometry=await layout();
    log('layout',geometry);
    assert.ok(geometry.spacing>=0);
    await shot('queued-focus');
    assert.deepEqual((await state()).depth,[2,2,2,0,0]);
    assert.equal((await state()).queue,'disabled');
    if(!touch) {
      await place({x:760,y:200},true);
      assert.match((await state()).notice,/Focus/);
    }
    await hit('unit/1');
    await place({x:610,y:865});
    log('replacement',await state());
    assert.equal((await state()).notice,undefined);
    assert.deepEqual((await state()).depth,[2,0,2,0,0]);
    await hit('queue');
    assert.equal((await state()).queue,'true');
    await hit('wing/1');
    assert.equal((await state()).queue,'false');
    await hit('wing/0');
    await shot('partial-group');
    await hit('speed/4','pause');
    await page.waitForFunction(()=>[0,2].every(id=>document.querySelector('[data-unit="'+id+'"]').dataset.order==='focus'),
      null,{timeout:9000});
    // Leave more than one scrub sample between Focus and Delegate.
    await page.waitForTimeout(325);
    await hit('pause');
    log('live-focus',await state());
    await shot('focus-under-way');
    await hit('battle-menu','delegate');
    await page.waitForSelector('.battle-report');
    const report=await page.locator('.battle-report').innerText();
    await hit('view-replay');
    await page.waitForSelector('#replay-board');
    await hit('watch-start');
    const captions=new Set();
    const scrub=page.locator('#scrubber');
    for(let tick=0;tick<=360;tick+=10) {
      await scrub.fill(String(tick));
      captions.add(await page.locator('#inspection').innerText());
    }
    log('replay', [...captions]);
    assert.ok([...captions].some(text=>text.endsWith('Advance · 2 ships')));
    assert.ok([...captions].some(text=>text.endsWith('Focus · 2 ships')));
    await page.locator('#highlights').selectOption('end');
    assert.equal(await page.locator('#moment').innerText(),'Replay complete');
    await shot('replay');
    const overflow=await page.evaluate(()=>{
      const clipped=[];
      for (const el of document.querySelectorAll('.transport button,.transport select,.transport input,.watch-info span,.watch-info time')) {
        const {x,right}=el.getBoundingClientRect();
        if(x<0||right>innerWidth)clipped.push([el.dataset.act || el.id || el.tagName,Math.round(x),Math.round(right)]);
      }
      return clipped;
    });
    log('transport',overflow);
    assert.deepEqual(overflow,[]);
    await hit('watch-report');
    assert.equal(await page.locator('.battle-report').innerText(),report);
    log('report',report.split('\n').slice(0,6));
  } catch (err) {
    await shot('failure');
    throw err;
  } finally {
    await page.close();
  }
}
console.log('bundle',revision);
const names=process.argv.slice(2);
try {
  for (const name of names.length ? names : Object.keys(devices)) {
    await probe(devices[name]).catch(err=>{console.error(name,'FAILED',err.message);process.exitCode=1;});
  }
} finally {
  await browser.close();
  console.log('errors',errors);
  assert.deepEqual(errors,[]);
}
