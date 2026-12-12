import assert from 'node:assert/strict';
import {browser,open,cases,revision,errors} from '../bench.mjs';

// Give each encounter the same CPU constraint after setup. Let the game
// choose frames normally, and count the ticks in the real simulator.
console.log(JSON.stringify({revision,chromium:browser.version(),rate:4}));
try {
  for (const scenario of Object.keys(cases)) {
    const {page,cdp,hit,take,contact,replay}=await open('phone',scenario);
    try {
      await cdp.send('Emulation.setCPUThrottlingRate',{rate:4});
      await take('deployment',0,800);
      await contact();
      await take('battle',1,3200);
      await hit('speed/4');
      await take('battle',4,3500);
      await hit('pause');
      await take('paused',0,850);
      await replay();
      await take('replay',1,2750);
      await page.locator('#watch-speed').selectOption('4');
      await take('replay',4,2750);
      await hit('watch-toggle');
      await take('replay-paused',0,1000);
    } finally {
      await page.close();
    }
  }
} finally {
  await browser.close();
  assert.deepEqual(errors,[]);
}
