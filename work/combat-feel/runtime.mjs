import {browser,battle} from './browser.mjs';
import assert from 'node:assert/strict';

try {
  for(const screen of ['pc','phone']) {
    for(const reduced of [false,true]) {
      const versions=reduced?['candidate','original']:['original','candidate'];
      for(const tag of versions) {
        const f=await battle(tag,screen,'custom',{fixed:false,reduced});
        try {
          await f.hit('wing/0','pause');
          await f.page.waitForFunction(()=>window.check.tick()>=115);
          const record={tag,screen,reduced,revision:f.revision};
          for(const speed of [1,4]){
            if(speed!==1)await f.hit('speed/'+speed);
            const measure=await f.page.evaluate(()=>window.check.sample(1850));
            assert(measure.ticks>0);
            console.log(JSON.stringify({...record,speed,...measure}));
          }
          await f.hit('pause');
          const s=await f.state();
          assert(s.tick>=300);
          assert.equal(s.reduced,reduced);
          await f.hit('wing/1','command/move');
          await f.at(733,170);
          const next=await f.state();
          assert.equal(next.tick,s.tick);
          assert(next.selected.every(id=>next.ships[id].order===1));
        } finally {await f.close();}
      }
    }
  }
} finally {await browser.close();}
