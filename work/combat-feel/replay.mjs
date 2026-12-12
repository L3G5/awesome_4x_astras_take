import {browser,battle} from './browser.mjs';
import assert from 'node:assert/strict';
try {
  for(const screen of ['pc','phone']) {
    const f=await battle('candidate',screen,'custom',{reduced:screen==='phone'});
    try {
      await f.hit('wing/0','formation','layout/wedge','command/move');await f.at(545,234);
      await f.hit('queue','command/move');await f.at(809,500);
      const depth=await f.page.locator('.unit-card[aria-pressed=true]').evaluateAll(els=>els.map(el=>+el.dataset.queued));
      assert.deepEqual(depth,[1,1,1,1]);
      await f.hit('ability','pause');await f.advance(120);
      const live=await f.state();
      assert.equal(live.tick,120);
      await f.advance(45);
      await f.hit('battle-menu','delegate','view-replay');
      const board=f.page.locator('#replay-board'), slider=f.page.locator('#scrubber');
      await board.waitFor();
      async function seek() {
        await slider.fill('120');
        await f.advance(0);
        const ships=await f.page.evaluate(()=>window.check.units());
        assert.deepEqual(ships,live.ships);
      }
      await seek();
      const {width:w,height:h,x,y}=await board.boundingBox();
      const tall=h>w,pad=w<530?7:12;
      const k=tall?Math.min((h-35)/1600,(w-pad)/1000):Math.min((w-pad)/1600,(h-pad)/1000);
      const u=live.ships[22],dx=(u.x-800)*k,dy=(u.y-500)*k;
      const target=[x+w/2+(tall?dy:dx),y+h/2+(tall?-dx:dy)];
      if(f.touch)await f.page.touchscreen.tap(...target);else await f.page.mouse.click(...target);
      await f.advance(0);
      const inspected=await f.page.locator('#inspection').innerText();
      assert(inspected.includes('hull'));
      await f.hit('watch-zoom','watch-toggle');
      await f.advance(60);
      const end=Number(await slider.inputValue());
      assert(end>=179);
      await f.shot('replay');
      await seek();
      console.log(JSON.stringify({screen,reduced:live.reduced,selected:live.selected,depth,inspected,end,
        exactOnFirstSeekAndRewind:true,checkedShips:live.ships.length}));
    } finally {await f.close();}
  }
} finally {await browser.close();}
