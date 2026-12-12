import { skirmish } from '../../src/battle/scenarios.js';
import { boardPoint } from './desktop.mjs';

// Same encounter with a single opening wing command. A one-pixel offset
// estimates the sensitivity of a near-center tap on a small touch screen.
export async function relay({battle,hit,screen,state,out}) {
  const p = await battle(390,844,true,'passage');
  await hit(p,'battle-menu');
  await hit(p,'settings');
  await p.locator('[data-pref="autoPause"]').uncheck();
  await hit(p,'close-panel');
  await hit(p,'delegate');
  await p.waitForSelector('.battle-report');
  const outcome = async () => ({
    title:await p.locator('#panel-title').innerText(),
    detail:await p.locator('.battle-summary').innerText(),
  });
  out('delegated',await outcome());
  for (const offset of [0,1]) {
    await hit(p,'rematch');
    await p.waitForSelector('#battle-board');
    await hit(p,'wing/0');
    await hit(p,'command/move');
    const [x,y] = await boardPoint(p, skirmish('passage').points[0]);
    const tap = [Math.round(x)+offset,Math.round(y)];
    await p.touchscreen.tap(...tap);
    out('opening',{tap,...await state(p)});
    await hit(p,'speed/4');
    await screen(p,'relay-opening-'+offset);
    await hit(p,'pause');
    await p.waitForTimeout(7000);
    await screen(p,'relay-fight-'+offset);
    await p.waitForSelector('.battle-report',{timeout:45000});
    await screen(p,'relay-end-'+offset);
    out('manual-'+offset,await outcome());
  }
  await p.close();
}
