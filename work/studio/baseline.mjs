import { chromium } from 'playwright';
import { existsSync } from 'node:fs';
const executablePath = process.env.CHROME || (existsSync('' + process.env.HOME + '/.cache/ms-playwright/chromium_headless_shell-1223/chrome-headless-shell-linux64/chrome-headless-shell') ? '' + process.env.HOME + '/.cache/ms-playwright/chromium_headless_shell-1223/chrome-headless-shell-linux64/chrome-headless-shell' : undefined);
const browser = await chromium.launch({executablePath, args:['--enable-unsafe-swiftshader']});
const page = await browser.newPage({viewport:{width:1440,height:900}});
page.on('pageerror', console.error);
try {
  await page.route('http://127.0.0.1:4179/**', route => { const name=new URL(route.request().url()).pathname; return route.fulfill({path:(process.env.BASELINE_DIST || '/tmp/astra-4x-baseline/dist') + (name === '/' ? '/index.html' : name)}); });
  await page.goto('http://127.0.0.1:4179/', {waitUntil:'networkidle'});
  console.log((await page.locator('body').innerText()).slice(-2450));
  await page.screenshot({path:'/tmp/asterion-baseline.png'});
  const actions = JSON.parse(process.argv[2] || '[]');
  for (const action of actions) {
    await page.locator(action).first().click({timeout:4500});
    console.log((await page.locator('body').innerText()).slice(-1280));
  }
  if (actions.length) await page.screenshot({path:'/tmp/asterion-baseline-play.png'});
} finally { await browser.close(); }
