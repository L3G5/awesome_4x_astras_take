import assert from 'node:assert/strict';
import {browser,open,revision,errors} from './bench.mjs';

// Bound the potential savings when no input arrives. This diagnostic delays
// the game's pending animation-frame callback only during an idle pause.
// The clock reader samples with its own native frame callback throughout.
console.log(JSON.stringify({revision,chromium:browser.version()}));
try {
  const {page,hit,take,contact,replay}=await open('phone','custom');
  async function sample(mode) {
    await page.waitForTimeout(180);
    await take(mode+'-stock',0,1100);
    await page.evaluate(()=>{
      const request=window.requestAnimationFrame;
      let last=0;
      window.requestAnimationFrame=callback=>request(function defer(now) {
        if(now-last<80)return request(defer);
        last=now;
        callback.call(window,now);
      });
      window.restoreFrame=()=>{window.requestAnimationFrame=request;};
    });
    await page.waitForTimeout(180);
    await take(mode+'-12hz',0,1100);
    await page.evaluate(()=>window.restoreFrame());
    await page.waitForTimeout(220);
    await take(mode+'-restored',0,1100);
  }
  await contact();
  await hit('pause');
  await sample('paused');
  await replay();
  await hit('watch-toggle');
  await sample('replay-paused');
  await page.close();
} finally {
  await browser.close();
  assert.deepEqual(errors,[]);
}
