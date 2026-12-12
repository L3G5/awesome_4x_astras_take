// Run after npm run build, with CURRENT_BUILD=1. Pick each preference
// through Settings in a fresh browser context. Test combat and replay.
import assert from 'node:assert/strict';
import {browser,open,revision,errors} from '../bench.mjs';

const rate=Number(process.env.CPU_RATE)||4;
const modes=['high','auto','smooth','auto','high'];
console.log(JSON.stringify({revision,chromium:browser.version(),rate,modes}));
try {
  for(const mode of modes) {
    const {page,cdp,hit,replay}=await open('phone','custom');
    try {
      await hit('battle-menu','settings');
      await page.getByRole('combobox',{name:'Battle detail'}).selectOption(mode);
      await hit('close-panel','close-panel');
      const sample=async isReplay=>{
        const toggle=isReplay?'watch-toggle':'pause';
        const selector=isReplay?'#replay-board':'#battle-board';
        const dimensions=()=>page.locator(selector).evaluate(c=>[c.width,c.getBoundingClientRect().width]);
        const initial=await dimensions();
        assert.equal(initial[0],Math.round(initial[1]*2));
        await cdp.send('Emulation.setCPUThrottlingRate',{rate});
        await hit(toggle);
        const reading=await page.evaluate(async target=>{
          const canvas=document.querySelector(target);
          const tick=window.timingProbe.tick;
          const frame=()=>new Promise(requestAnimationFrame);
          const start=await frame(),first=tick();
          const windows=[];
          let now=start,frames=0;
          for(let i=0;i<6;i++) {
            const from=now;
            let count=0;
            while(now-from<1250) {now=await frame();count++;}
            windows.push({fps:Math.round(count*1000/(now-from)),width:canvas.width});
            frames+=count;
          }
          const seconds=(now-start)/1000;
          return {first,last:tick(),fps:+(frames/seconds).toFixed(1),rate:+((tick()-first)/30/seconds).toFixed(3),windows};
        },selector);
        await hit(toggle);
        await page.waitForFunction(id=>{const c=document.querySelector(id);return c.width===Math.round(c.getBoundingClientRect().width*2);},selector,{timeout:3000});
        const paused=await dimensions();
        await cdp.send('Emulation.setCPUThrottlingRate',{rate:1});
        assert.deepEqual(paused,initial);
        if(mode!=='auto')for(const sample of reading.windows) {
          assert.equal(sample.width,Math.round(initial[1]*(mode==='high'?2:1.25)));
        }
        console.log(JSON.stringify({mode,scene:isReplay?'replay':'battle',...reading,pausedWidth:paused[0]}));
      };
      await sample(false);
      await replay();
      await hit('watch-toggle');
      await page.locator('#scrubber').fill('120');
      await sample(true);
    } finally {await page.close();}
  }
} finally {
  await browser.close();
  assert.deepEqual(errors,[]);
}
