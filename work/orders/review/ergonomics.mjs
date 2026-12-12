import assert from 'node:assert/strict';
import { browser,battle,revision,errors } from './browser.mjs';
console.log('bundle',revision);

// Repeating Queue by muscle memory should not hit a destructive control.
async function repeat(width,height) {
  const {page,hit,label,button,place,state,shot}=await battle(width,height,true);
  const center=async()=>{
    const {x,y,width,height}=await button('queue').boundingBox();
    return [Math.round(x+width/2),Math.round(y+height/2)];
  };
  await hit('unit/1','command/move');
  await place({x:520,y:530});
  const old=await center();
  await page.touchscreen.tap(...old);
  await place({x:820,y:750});
  assert.equal((await state()).depth[1],1);
  const current=await center();
  const repeats=await page.evaluate(([x,y])=>document.elementFromPoint(x,y).closest('button')?.dataset.act,old);
  await page.touchscreen.tap(...old);
  const after=await state();
  console.log(label,'repeated Queue',JSON.stringify({old,current,repeats,depth:after.depth[1],notice:after.notice}));
  await shot('repeat');
  assert.deepEqual(old,current);
  assert.equal(repeats,'queue');
  assert.equal(after.depth[1],1);
  assert.equal(after.queue,'true');
  await page.close();
}

async function sequence(){
  const {page,hit,place,state,shot}=await battle(1366,768);
  const key=k=>page.keyboard.press(k);
  await hit('wing/0');
  await place({x:445,y:380});
  await hit('unit/2');
  await place({x:540,y:740},true);
  await hit('wing/0');
  await place({x:1170,y:600},true);
  const mixed=await state();
  assert.deepEqual(mixed.depth,[1,1,2,0,0]);
  console.log('mixed-depth',JSON.stringify(mixed));
  await shot('mixed');
  await hit('unit/2');
  await shot('individual');
  await key('Backspace');
  assert.deepEqual((await state()).depth,[1,1,0,0,0]);
  await key('q');
  assert.equal((await state()).queue,'true');
  await key('Escape');
  assert.equal((await state()).queue,'false');
  for(let i=0;i<6;i++) await place({x:460+i*124,y:i%2?200:830},true);
  assert.equal((await state()).depth[2],6);
  assert.equal((await state()).queue,'disabled');
  await key('q');
  console.log('full-key',JSON.stringify(await state()));
  assert.match((await state()).notice,/Route full/);
  await shot('full');
  await place({x:430,y:140},true);
  assert.equal((await state()).depth[2],6);
  console.log('full-pointer',JSON.stringify(await state()));
  await key('Backspace');
  assert.deepEqual((await state()).depth,[1,1,0,0,0]);
  await hit('wing/0','clear-queue');
  assert.deepEqual((await state()).depth,[0,0,0,0,0]);
  assert.deepEqual((await state()).orders,['move','move','move','auto','auto']);
  await page.close();
}

try {
  for(const width of [320,360,375,390,414]) await repeat(width, width===320?568:844);
  await sequence();
} finally {
  await browser.close();
  assert.deepEqual(errors,[]);
}
