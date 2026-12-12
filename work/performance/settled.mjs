import assert from 'node:assert/strict';
import {browser,open,revision,screens,errors} from './bench.mjs';

// The main test samples immediately after pausing. Here wait for transient
// camera shake to settle and measure a fixed view with no input.
console.log(JSON.stringify({revision,chromium:browser.version()}));
try {
  for(const screen of Object.keys(screens)) {
    const {page,hit,take,contact,replay}=await open(screen,'custom');
    try {
      await contact();
      await hit('pause');
      await page.waitForTimeout(650);
      await take('paused',0,1200);
      await replay();
      await page.locator('#scrubber').fill('210');
      await page.waitForTimeout(650);
      await take('replay-paused',0,1200);
    } finally {
      await page.close();
    }
  }
} finally {
  await browser.close();
  assert.deepEqual(errors,[]);
}
