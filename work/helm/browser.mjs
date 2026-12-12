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
const ids = [0, 1, 2];
const start = { x: 420, y: 60, formation: 'wedge', heading: 0.35 };
const action = { x: 800, y: 500, formation: 'line' };
const advanced = await createBattle(config);
const plan = advanced.preview(ids, 'deploy', start);
assert.equal(plan.length, ids.length);
assert.equal(advanced.deploy(ids, start), ids.length);
const goals = advanced.preview(ids, 'attackMove', action);
advanced.order(ids, 'attackMove', action);
advanced.step(2);
advanced.resolve();
const expected = {
  ships: native.ships, time: native.time, winner: native.winner, plan, goals,
  replay: advanced.ships, score: advanced.score, end: advanced.time,
};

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
    const actual = await page.evaluate(async ({ entry, config, ids, start, action }) => {
      const { createBattle } = await import('./'+entry);
      const encounter = await createBattle(config);
      encounter.resolve();
      const replay = await createBattle(config);
      const plan = replay.preview(ids, 'deploy', start);
      replay.deploy(ids, start);
      const goals = replay.preview(ids, 'attackMove', action);
      replay.order(ids, 'attackMove', action);
      replay.step(2);
      replay.delegate();
      replay.step(replay.duration);
      return {
        ships: encounter.ships, time: encounter.time, winner: encounter.winner, plan, goals,
        replay: replay.ships, score: replay.score, end: replay.time,
      };
    }, { entry, config, ids, start, action });
    assert.deepEqual(actual, expected);
    assert.equal(requests, 1);
    await page.close();
    console.log('Browser matches Node at', viewport);
  }
} finally {
  await browser.close();
}
