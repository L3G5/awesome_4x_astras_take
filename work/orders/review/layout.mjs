// The replay grid should constrain the transport and the board to the same
// width, even when the highlights select contains a long event name.
import { browser,battle,revision,errors } from './browser.mjs';
import assert from 'node:assert/strict';

console.log('bundle',revision);
const {page,hit}=await battle(320,568,true);
try {
  await hit('battle-menu','delegate','view-replay');
  await page.waitForSelector('#replay-board');
  for(const width of [320,360,375,390,414,430,545]) {
    await page.setViewportSize({width,height:740});
    await page.waitForTimeout(150);
    const rects=await page.evaluate(()=>{
      const items=document.querySelectorAll('.watch .panel-content,.transport,.watch .theatre,#replay-board,'+
        '.transport button,.transport select,.transport input,.watch-info span,.watch-info time');
      return Object.fromEntries([...items].map(el=>{
        const b=el.getBoundingClientRect();
        const label=el.dataset.act||el.id||el.classList[0]||el.tagName;
        return [label,[b.left,b.right].map(Math.round)];
      }));
    });
    console.log(width,JSON.stringify({board:rects['replay-board'],time:rects.TIME,report:rects['watch-report']}));
    assert.deepEqual(rects['replay-board'],[0,width]);
    for (const [name,[left,right]] of Object.entries(rects)) {
      assert.ok(left>=0 && right<=width && right>left,name+' extends past the viewport');
    }
  }
} finally {
  await browser.close();
  assert.deepEqual(errors,[]);
}
