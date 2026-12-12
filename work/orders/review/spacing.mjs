import { browser,battle,revision,errors } from './browser.mjs';
import assert from 'node:assert/strict';
console.log('bundle',revision);
const sizes=[[320,568],[320,640],[360,640],[375,667],[375,812],[390,844],[412,915],[430,932],[568,320],[667,375],[844,390]];
const {page,hit,config,place,layout,point,shot,state}=await battle(390,844,true,'passage');
try {
  if(process.env.TRIAL) {
    console.log('Temporary bottom alignment for successful order notices');
    await page.addStyleTag({content:'@media(max-width:430px) and (orientation:portrait){#deploy-tools:not([hidden])+.instant-message.show.good{top:auto;bottom:4px}}'});
  }
  await hit('wing/0','command/move');
  await place(config.points[1]);
  for (const [width,height] of sizes) {
    await page.setViewportSize({width,height});
    await page.waitForTimeout(125);
    await hit('queue','command/attackMove');
    await place(config.points[0]);
    const {spacing,notice,buttons,covered,clipped,obstacles}=await layout();
    const [x,y,w,h]=notice;
    const centers=[];
    for(const id of obstacles) {
      const [a,b]=await point(id);
      if(a>=x && a<=x+w && b>=y && b<=y+h) centers.push(id);
    }
    const queue=buttons.find(b=>b[0]==='queue');
    const rectangle=queue.slice(3);
    console.log(width+'x'+height,JSON.stringify({rectangle,spacing,notice,obstacles,centers,covered,clipped}));
    assert.ok(spacing>=0);
    assert.deepEqual(covered,[]);
    assert.deepEqual(clipped,[]);
    if(centers.length)await shot('spacing-'+width+'x'+height);
    await hit('queue');
    assert.equal((await state()).notice,undefined);
    await hit('command/focus');
    await place(centers[0]??20);
    const result=await state();
    assert.deepEqual(result.depth.slice(0,4),[2,2,2,2]);
    assert.equal(result.queue,'disabled');
    await hit('clear-queue');
  }
} finally {
  await browser.close();
  assert.deepEqual(errors,[]);
}
