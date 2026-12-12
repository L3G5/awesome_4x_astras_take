// End-to-end battle probes. All commands run through visible game controls.
import { chromium, firefox } from 'playwright';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { desktop } from './desktop.mjs';
import { touch, large, precision } from './touch.mjs';
import { keyboard } from './keyboard.mjs';
import { campaign } from './campaign.mjs';
import { profile } from './profile.mjs';
import { relay } from './relay.mjs';
import { groups } from './groups.mjs';

const scenarios = process.argv.slice(2);
const engine = process.env.BROWSER ?? 'chromium';
const captureDir = process.env.CAPTURE_DIR;
if (captureDir) await mkdir(captureDir, { recursive: true });
const browser = await ({ chromium, firefox })[engine].launch({ executablePath: process.env.BROWSER_PATH });
const baseURL = process.env.GAME_URL ?? 'http://127.0.0.1:5181/';
const errors = [];
const out = (key, data) => console.log(key, JSON.stringify(data));
const action = (page, key) => page.locator(`[data-act="${key}"]`).filter({visible: true}).first();
const hit = async (page, key) => {
  const node = action(page, key);
  if (!await node.isVisible() && key.startsWith('speed/')) await hit(page,'speed-menu');
  if (!await node.isVisible() && key.startsWith('wing/')) {
    await hit(page,'groups');
    await hit(page,'pick-'+key);
    return hit(page,'set-selection');
  }
  return page.touch ? node.tap() : node.click();
};
const state = page => page.evaluate(() => ({
  selected: Array.from(document.querySelectorAll('.unit-card[aria-pressed=true]'), el => +el.dataset.unit),
  orders: Array.from(document.querySelectorAll('.unit-card'), el => el.disabled ? el.innerText : el.dataset.order),
  hint: document.querySelector('#compact-order')?.offsetWidth ?
    document.querySelector('#compact-order').innerText : document.querySelector('#b-hint')?.innerText,
  time: document.querySelector('#clock')?.textContent,
  notice: document.querySelector('#battle-notice.show')?.innerText,
  alarm: document.querySelector('#hull-alarm:not([hidden])')?.innerText,
  pause: document.querySelector('#pause')?.title,
  formation: document.querySelector('#formation')?.innerText,
  panel: document.querySelector('dialog[open]')?.innerText?.split('\n').slice(0,3),
}));
async function screen(page, tag) {
  if (!captureDir) return;
  await page.waitForTimeout(240);
  const { width, height } = page.viewportSize();
  await page.screenshot({path:path.join(captureDir,`${engine}-${width}x${height}-${tag}.png`), animations:'disabled'});
}
async function open(width, height, touch = false, ratio = Number(process.env.PIXEL_RATIO ?? 1)) {
  const page = await browser.newPage({
    baseURL, viewport: { width, height }, isMobile: engine !== 'firefox' && touch, hasTouch: touch,
    deviceScaleFactor: ratio,
  });
  page.touch = touch;
  page.setDefaultTimeout(6000);
  // A developer saving a source file during a probe must not reset its battle.
  if (process.env.WATCH_EDITS !== '1') {
    await page.routeWebSocket(baseURL.replace(/^http/, 'ws') + '**', () => {});
  }
  page.on('pageerror', err => errors.push(err.message));
  page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
  await page.goto('./', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('[data-act="skirmish"]');
  await page.evaluate(() => document.fonts.ready);
  return page;
}
async function lobby(page, key) {
  await hit(page, 'skirmish');
  if (key && key !== 'first') await hit(page,'lobby-scenario/'+key);
}
async function deploy(page) {
  await hit(page, 'lobby-start');
  await page.waitForSelector('#battle-board');
  await page.waitForTimeout(180);
}
async function battle(width, height, touch, key = 'first', ratio) {
  const page = await open(width, height, touch, ratio);
  await lobby(page,key);
  await deploy(page);
  return page;
}
async function layout(page) {
  return page.evaluate(() => {
    const round = n => Math.round(n);
    const dims = el => {
      const { x,y,width,height }= el.getBoundingClientRect();
      return [x,y,width,height].map(round);
    };
    const visible = selector => Array.from(document.querySelectorAll(selector)).filter(el => {
      const b = el.getBoundingClientRect();
      return b.width && b.height;
    });
    const inventory = selector => {
      const strip = document.querySelector(selector);
      const box = strip.getBoundingClientRect();
      const entries = visible(selector+' button');
      return {
        total: entries.length,
        visible: entries.filter(el => {
          const b = el.getBoundingClientRect();
          return b.x>=box.x-1 && b.y>=box.y-1 && b.right<=box.right+1 && b.bottom<=box.bottom+1;
        }).length,
        scroll: [strip.scrollWidth-strip.clientWidth,strip.scrollHeight-strip.clientHeight],
      };
    };
    const controls = visible('.combat-header button, .b-command button, .b-camera button');
    const clipped = controls.filter(el => {
      const b=el.getBoundingClientRect();
      return b.right>innerWidth+1 || b.bottom>innerHeight+1 || b.x<0 || b.y<0 ||
        el.scrollWidth>el.clientWidth+1 || el.scrollHeight>el.clientHeight+1;
    });
    return {
      board: dims(document.querySelector('#battle-board')),
      visibleHint: visible('#b-hint span, #compact-order').map(el => el.innerText),
      roster: inventory('.units'), wings: inventory('.wings'),
      clipped: clipped.map(el => el.dataset.act),
      smallest: Math.min(...controls.map(el=>Math.min(...dims(el).slice(2)))),
      viewport: [innerWidth,innerHeight], pageWidth:document.body.scrollWidth,
    };
  });
}
async function layouts() {
  for (const [w,h] of [[1440,900],[1024,768],[390,844],[375,667],[320,568],[844,390],[667,375],[568,320]]) {
    const p = await open(w,h,w<900);
    await lobby(p,'passage');
    if ([375,1440,568].includes(w)) await screen(p,'lobby');
    await deploy(p);
    out('passage',await layout(p));
    await screen(p,'deploy');
    await hit(p,'unit/1');
    await hit(p,'command/escort');
    if ([375,1440,568].includes(w)) await screen(p,'escort');
    await p.close();
  }
}
const tools = { battle, hit, action, out, state, screen, layout, lobby, deploy, open, engine };
const jobs = { layouts, desktop, touch, large, precision, groups, keyboard, campaign, profile, relay };
try {
  const requested = !scenarios.length || scenarios.includes('all') ? Object.keys(jobs) : scenarios;
  for (const scenario of requested) {
    if (!Object.hasOwn(jobs,scenario)) throw new Error('Unknown probe '+scenario);
    await jobs[scenario](tools);
  }
} finally {
  await browser.close();
  out('browser-errors', errors);
  if (errors.length) process.exitCode = 1;
}
