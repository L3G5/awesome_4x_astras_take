import assert from 'node:assert/strict';
import {browser,open,screens,revision,errors} from './bench.mjs';

// Repeat the same replay from 5s. One local style disables background blur
// in the player. No game source, bundle, simulation or recording changes.
console.log(JSON.stringify({revision,chromium:browser.version(),screens}));
try {
  for(const screen of Object.keys(screens)){
    const {page,hit,take,replay}=await open(screen,'custom');
    try {
      await replay();
      await page.locator('#watch-speed').selectOption('4');
      for (const [index,variant] of ['normal','unblurred','normal'].entries()) {
        await page.locator('#scrubber').fill('150');
        const style=variant==='unblurred'?await page.addStyleTag({
          content:'#panel.watch::backdrop{backdrop-filter:none}',
        }):null;
        await page.waitForTimeout(200);
        const backdrop=await page.evaluate(()=>getComputedStyle(document.querySelector('#panel'),'::backdrop').backdropFilter);
        console.log(JSON.stringify({screen,index,backdrop}));
        await hit('watch-toggle');
        await take('replay-'+variant,4,1700);
        if(index<2){
          await hit('watch-toggle');
          await take('replay-paused-'+variant,0,850);
        }
        if(style)await style.evaluate(el=>el.remove());
      }
    } finally {
      await page.close();
    }
  }
} finally {
  await browser.close();
  assert.deepEqual(errors,[]);
}
