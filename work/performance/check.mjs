import assert from 'node:assert/strict';
import {browser,open,cases,screens,revision,errors} from './bench.mjs';

console.log(JSON.stringify({revision,chromium:browser.version(),screens}));
try {
  for (const screen of Object.keys(screens)) {
    for(const scenario of Object.keys(cases)) {
      const {page,hit,take,contact,replay}=await open(screen,scenario);
      try {
        await take('deployment',0,850);
        await contact();
        await take('battle',1,2250);
        await hit('speed/4');
        await take('battle',4,2250);
        await hit('pause');
        await take('paused',0,1000);
        await replay();
        await take('replay',1,1800);
        await page.locator('#watch-speed').selectOption('4');
        await take('replay',4,1800);
        await hit('watch-toggle');
        await take('replay-paused',0,1000);
      } finally {
        await page.close();
      }
    }
  }
} finally {
  await browser.close();
  assert.deepEqual(errors,[]);
}
