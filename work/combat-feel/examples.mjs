import {browser,battle} from './browser.mjs';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
const crop={pc:{x:486,y:116,width:480,height:540},phone:{x:35,y:141,width:290,height:282}};
try {
  for(const screen of ['pc','phone']) {
    for(const tag of ['original','candidate']) {
      const f=await battle(tag,screen,'custom');
      try {
        await f.hit('wing/0','pause');
        await f.advance(165);
        await f.hit('pause');
        if(f.touch) {
          await f.hit('formation','layout/wedge','command/move');
          await f.at(1090,236);
        }
        await f.advance(0);
        const state=await f.state();
        assert.equal(state.tick,165);
        assert.deepEqual(state.selected,[0,1,2,3]);
        const path=fileURLToPath(new URL('./'+screen+'-'+tag+'.jpg',import.meta.url));
        await f.page.screenshot({path,scale:'css',clip:crop[screen],type:'jpeg',quality:95});
      } finally {await f.close();}
    }
  }
} finally {await browser.close();}
