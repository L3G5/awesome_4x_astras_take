import { boardPoint } from './desktop.mjs';

// Playwright's Touchscreen supplies single taps. Chromium's device protocol
// adds continuous swipes and pinches with the same touch pointer events.
async function swipe(p, pairs) {
  const session = await p.context().newCDPSession(p);
  const emit = (type, fraction) => session.send('Input.dispatchTouchEvent', {
    type,
    touchPoints: type==='touchEnd' ? [] : pairs.map(([[x,y],[x2,y2]],id) => ({
      id, x:x+(x2-x)*fraction, y:y+(y2-y)*fraction,
    })),
  });
  await emit('touchStart', 0);
  for (let i = 1; i <= 10; ++i) {
    await emit('touchMove', i/10);
    await p.waitForTimeout(12);
  }
  await emit('touchEnd',1);
  await session.detach();
  await p.waitForTimeout(250);
}

export async function touch({ battle, hit, state, screen, out, engine, layout }) {
  const p = await battle(390,844,true);
  const pick = async value => p.touchscreen.tap(...await boardPoint(p,value));
  const summary = async name => out(name, await state(p));
  await pick(1);
  await summary('tap-friendly');
  await pick({x:730,y:620});
  await summary('tap-empty');
  await hit(p,'wing/0');
  await hit(p,'command/attackMove');
  await screen(p,'touch-advance');
  await summary('advance-pending');
  if (engine === 'chromium') {
    const from = await boardPoint(p,1), to = await boardPoint(p,{x:740,y:500});
    await swipe(p, [[from,to]]);
    await summary('drag-after-advance');
    await screen(p,'touch-drag');
    await swipe(p, [[[150,360],[75,360]],[[240,360],[315,360]]]);
    await summary('pinch');
    await screen(p,'touch-pinch');
    await hit(p,'b-home');
  }
  await hit(p,'wing/all');
  await hit(p,'formation');
  await screen(p,'touch-layout');
  await hit(p,'layout/loose');
  await hit(p,'command/attackMove');
  await pick({x:810,y:480});
  await summary('advance-group');
  await hit(p,'unit/0');
  await hit(p,'command/escort');
  await hit(p,'unit/2');
  await summary('escort-by-roster');
  await hit(p,'ability');
  await screen(p,'touch-ability');
  await hit(p,'unit/1');
  await hit(p,'command/focus');
  await pick(6);
  await summary('focus');
  await hit(p,'speed/4');
  await hit(p,'pause');
  await p.waitForTimeout(1000);
  await hit(p,'battle-menu');
  await screen(p,'touch-menu');
  await hit(p,'guide/2');
  await screen(p,'touch-guide');
  await hit(p,'close-panel');
  await hit(p,'delegate');
  await screen(p,'touch-report');
  await hit(p,'rematch');
  await p.waitForSelector('#battle-board');
  await p.setViewportSize({width:844,height:390});
  await p.waitForTimeout(200);
  await pick(1);
  await summary('rotation');
  out('rotated-layout',await layout(p));
  await p.close();
}

export async function large({ open, lobby, deploy, hit, state, action, layout, screen, out, engine }) {
  const p = await open(320,568,true);
  await lobby(p,'custom');
  await screen(p,'custom');
  await p.locator('#arena').selectOption('shadow');
  await p.locator('#opponent').selectOption('4');
  for (const side of ['blue','red']) {
    const plus = 'lobby-plus/'+side+'/'+(side === 'blue' ? 'frigate' : 'cruiser');
    for (let i = 0; i < 12; ++i) await hit(p, plus);
    out('limit-'+side,await action(p, plus).isDisabled());
  }
  await screen(p,'custom-full');
  await deploy(p);
  out('custom-deploy', await layout(p));
  await screen(p,'large-start');
  out('roster-names',await p.locator('.unit-label').allTextContents());
  if (engine === 'chromium') {
    for (const [selector,vertical] of [['.wings',true],['.units',false]]) {
      const row = p.locator(selector);
      if (!await row.evaluate(el=>el.scrollWidth>el.clientWidth || el.scrollHeight>el.clientHeight)) continue;
      const {x,y,width,height} = await row.boundingBox();
      const from = [x+width*.87,y+height*.87];
      const to = vertical ? [from[0],y+height*.08] : [x+width*.06,from[1]];
      await swipe(p,[[from,to]]);
      out('swiped-'+selector,await row.evaluate(el=>[el.scrollLeft,el.scrollTop,el.scrollWidth,el.scrollHeight]));
    }
    await screen(p,'large-scroll');
  }
  await hit(p,'wing/4');
  out('last-wing',await state(p));
  await hit(p,'formation');
  await hit(p,'layout/wedge');
  await hit(p,'command/attackMove');
  await p.touchscreen.tap(...await boardPoint(p,{x:800,y:110}));
  await hit(p,'unit/17');
  await hit(p,'command/retreat');
  out('last-order',await state(p));
  await screen(p,'large-order');
  await hit(p,'speed/4');
  await hit(p,'pause');
  await p.waitForTimeout(2000);
  await screen(p,'large-combat');
  out('large-combat',await state(p));
  if (await action(p,'distress').isVisible()) {
    await p.waitForTimeout(2850);
    await hit(p,'distress');
    out('select-damaged',await state(p));
    await screen(p,'select-damaged');
  }
  await hit(p,'battle-menu');
  await hit(p,'delegate');
  await screen(p,'large-report');
  out('large-report',await p.locator('.battle-summary').innerText());
  await hit(p,'another');
  await hit(p,'lobby-scenario/custom');
  out('custom-on-reopen',await p.locator('.custom-team h4').allTextContents());
  await p.close();
}

export async function precision({ battle,hit,state,screen,out }) {
  const p = await battle(390,844,true);
  const [x,y] = await boardPoint(p,5);
  for (const distance of [25,21]) {
    await hit(p,'wing/0');
    await hit(p,'command/move');
    await p.touchscreen.tap(Math.round(x),Math.round(y+distance));
    out('near-enemy-'+distance,await state(p));
    await screen(p,'near-enemy-'+distance);
  }
  await hit(p,'wing/all');
  await hit(p,'command/auto');
  await hit(p,'b-zoom-in');
  await hit(p,'b-zoom-in');
  await screen(p,'radar');
  const box = await p.locator('#battle-board').boundingBox();
  const radarCenter = [Math.round(box.x+41),Math.round(box.y+box.height-58)];
  await p.touchscreen.tap(...radarCenter);
  out('tap-radar',{radarCenter,...await state(p)});
  await screen(p,'radar-tap');
  await p.close();

  const q = await battle(320,568,true,'passage');
  const spots = await Promise.all(Array.from({length:24},(_,i)=>boardPoint(q,i,'passage')));
  const blocked = await q.evaluate(positions => positions.flatMap(([x,y],i)=>{
    const node = document.elementFromPoint(Math.round(x),Math.round(y));
    if (node?.id==='battle-board') return [];
    return [{id:i,x:Math.round(x),y:Math.round(y),button:node?.closest('button')?.dataset.act}];
  }),spots);
  out('covered-centers',blocked);
  await hit(q,'wing/2');
  const fullyInView = await q.evaluate(() => {
    const b=document.querySelector('.units').getBoundingClientRect();
    return Array.from(document.querySelectorAll('.unit-card[aria-pressed=true]'))
      .filter(el=>el.getBoundingClientRect().left>=b.left && el.getBoundingClientRect().right<=b.right)
      .map(el=>el.innerText);
  });
  out('charlie', { ...await state(q), rosterSelectionInView:fullyInView });
  await screen(q,'charlie');
  if (blocked.length) {
    await hit(q,'command/focus');
    await q.touchscreen.tap(blocked[0].x,blocked[0].y);
    out('tap-covered',await state(q));
    await screen(q,'covered');
  }
  await q.close();
}
