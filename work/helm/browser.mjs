// Serve an in-memory Vite bundle at a simulated Pages subpath, then compare
// the browser's tactical state with Node. Requires the root dev dependencies.
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';
import { chromium } from '@playwright/test';
import { createBattle } from './helm.js';
import { skirmish } from '../../src/battle/scenarios.js';

const { output } = await build({
  configFile: false, base: './',
  build: {
    write: false, target: 'es2022', assetsInlineLimit: 0,
    rollupOptions: {
      input: fileURLToPath(new URL('helm.js', import.meta.url)),
      preserveEntrySignatures: 'strict',
    },
  },
});
const entry = output.find(asset => asset.isEntry).fileName;
const subpath = 'https://preview.invalid/example-game/';
const config = skirmish('first');
const native = await createBattle(config);
native.resolve();
const expected = { ships: native.ships, time: native.time, winner: native.winner };

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
try {
  for (const isMobile of [false, true]) {
    const viewport = isMobile ? { width: 375, height: 667 } : { width: 1440, height: 900 };
    const page = await browser.newPage({ viewport, isMobile, hasTouch: isMobile });
    let requests = 0;
    await page.route('**/*', route => {
      const url = route.request().url();
      if (url === subpath) return route.fulfill({ contentType: 'text/html', body: '<main></main>' });
      const asset = output.find(item => url === subpath+item.fileName);
      if (!asset) return route.abort();
      if (asset.type === 'chunk') return route.fulfill({ contentType: 'text/javascript', body: asset.code });
      ++requests;
      return route.fulfill({ contentType: 'application/wasm', body: Buffer.from(asset.source) });
    });
    await page.goto(subpath);
    const actual = await page.evaluate(async ({ entry, config }) => {
      const { createBattle } = await import('./'+entry);
      const encounter = await createBattle(config);
      encounter.resolve();
      return { ships: encounter.ships, time: encounter.time, winner: encounter.winner };
    }, { entry, config });
    assert.deepEqual(actual, expected);
    assert.equal(requests, 1);
    await page.close();
    console.log('Browser matches Node at', viewport);
  }
} finally {
  await browser.close();
}
