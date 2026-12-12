// Create a reproducible sequence of screenshots on a development or release URL.
import { chromium, firefox } from 'playwright';
import { existsSync, mkdirSync } from 'node:fs';
import { homedir } from 'node:os';
const baseURL = process.env.GAME_URL || 'http://127.0.0.1:5181/';
const dir = process.env.CAPTURE_DIR || '/tmp/asterion-evidence';
const viewport = process.argv[2]?.split('x').map(Number) || [1440,900];
const actions = process.argv.slice(3);
const [width,height] = viewport;
const kind = process.env.BROWSER || 'chromium';
const headed = process.env.HEADED === 'true';
const hasTouch = width < 760 || height < 560;
const local = homedir()+'/.cache/ms-playwright/chromium_headless_shell-1223/chrome-headless-shell-linux64/chrome-headless-shell';
const executablePath = process.env.BROWSER_PATH || (kind === 'chromium' && existsSync(local) ? local : undefined);
const browser = await ({ chromium,firefox })[kind].launch({headless:!headed,executablePath});
const page = await browser.newPage({ baseURL, viewport:{width,height}, hasTouch, isMobile:hasTouch && kind !== 'firefox' });
page.setDefaultTimeout(6000);
let errors = 0;
page.on('console',msg=>{ if (msg.type()==='error') { console.error(msg.text());errors++; } });
page.on('pageerror',e=>{ console.error(e);errors++; });
page.on('requestfailed',req=>console.warn(req.url(),req.failure().errorText));
mkdirSync(dir,{recursive:true});
try {
  await page.goto('./',{waitUntil:'domcontentloaded'});
  await page.waitForSelector('.entry');
  await page.evaluate(()=>document.fonts.ready);
  for (const action of actions) {
    if (action.startsWith('@')) {
      await page.waitForTimeout(330);
      const name = dir+'/'+action.slice(1)+'-'+width+'x'+height+'.png';
      await page.screenshot({path:name,animations:'disabled'});
      console.log(name);
    } else if (action.startsWith('~')) await page.waitForTimeout(+action.slice(1));
    else if (action.startsWith('key:')) await page.keyboard.press(action.slice(4));
    else if (action.startsWith('point:')) await page.mouse.click(...action.slice(6).split(',').map(Number));
    else if (action==='reload') await page.reload({waitUntil:'networkidle'});
    else if (action==='debug') console.log(await page.evaluate(()=>document.body.innerText.slice(-2200)));
    else {
      const node = page.locator(action.startsWith('css:') ? action.slice(4) : '[data-act="'+action+'"]').filter({visible:true}).first();
      await (hasTouch ? node.tap() : node.click());
    }
  }
  if (errors) process.exitCode = 1;
} catch (err) {
  console.error(err);
  console.log((await page.locator('body').innerText()).slice(-1900));
  await page.screenshot({path:dir+'/error-'+width+'.png'});
  process.exitCode = 1;
} finally { await browser.close(); }
