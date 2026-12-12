// Observe input capture and the end of the first canvas drawing callback.
// The microtask measures command submission, ahead of physical presentation.
import assert from 'node:assert/strict';
import {browser,open,revision,screens,errors} from './bench.mjs';
console.log(JSON.stringify({revision,chromium:browser.version()}));

function observeInput() {
  let arm,record;
  const proto=CanvasRenderingContext2D.prototype;
  const clear=proto.clearRect, draw=proto.drawImage;
  const active=canvas=>arm && arm.start!=null && canvas.id===arm.canvas &&
    (arm.event!=='resize' || canvas.width!==arm.initialWidth);
  proto.clearRect=function(...args) {
    // A regular animation frame can run before the ResizeObserver updates
    // the canvas. Count the first frame at the new size.
    if(active(this.canvas)) {
      const pending=arm;
      queueMicrotask(()=>{
        if(arm!==pending)return;
        const ms=performance.now()-pending.start;
        record={ms:Math.round(ms*10)/10,matrix:pending.matrix,tick:window.timingProbe.tick()};
        arm=null;
      });
    }
    return clear.apply(this,args);
  };
  // The first asteroid is a stationary landmark for camera measurements.
  proto.drawImage=function(source,...args) {
    if(active(this.canvas) && !arm.matrix && source.width===300) {
      const m=this.getTransform();
      arm.matrix=[Math.hypot(m.a,m.b),m.e,m.f].map(n=>Math.round(n*1000)/1000);
    }
    return draw.call(this,source,...args);
  };
  window.inputProbe={
    listen({event,canvas}) {
      record=null;
      arm={canvas,event,initialWidth:document.getElementById(canvas).width};
      window.addEventListener(event,()=>{arm.start=performance.now();},{capture:true,once:true});
    },
    read(){return record;},
  };
}

async function run(screen) {
  const {page,cdp,hit}=await open(screen,'first');
  const phone=screen==='phone';
  await page.evaluate(observeInput);
  await page.evaluate(()=>{
    window.recentInputs=[];
    for (const key of ['pointerdown','pointerup','touchend','click','pointercancel']) {
      window.addEventListener(key,e=>window.recentInputs.push([key,e.target.id||e.target.closest('button')?.dataset.act,e.pointerId]),true);
    }
  });
  const cells=[];
  let canvas='battle-board';
  async function trigger(action,event,perform) {
    await page.evaluate(spec=>window.inputProbe.listen(spec),{event,canvas});
    await perform();
    await page.waitForFunction(()=>window.inputProbe.read(),null,{timeout:1500});
    const data=await page.evaluate(()=>window.inputProbe.read());
    assert.ok(data.matrix,'Expected the first asteroid transform');
    cells.push({canvas,action,...data});
    return data;
  }
  const control=(name)=>trigger(name,'click',()=>hit(name));
  const tap=(x,y)=>phone?page.touchscreen.tap(x,y):page.mouse.click(x,y);
  const box=()=>page.locator('#'+canvas).boundingBox();
  async function pickShip() {
    // Daybreak starts at (256,368) in First contact.
    const {x,y,width:w,height:h}=await box();
    const pad=w<530?7:12,tall=h>w;
    const scale=tall?Math.min((h-35)/1600,(w-pad)/1000):Math.min((w-pad)/1600,(h-pad)/1000);
    const dx=(256-800)*scale,dy=(368-500)*scale;
    const p=[x+w/2+(tall?dy:dx),y+h/2+(tall?-dx:dy)];
    if (!phone) await trigger('hover','pointermove',()=>page.mouse.move(...p));
    return trigger('inspect','pointerup',()=>tap(...p));
  }
  async function camera() {
    const replay=canvas==='replay-board';
    const baseline=await pickShip();
    if(replay) assert.match(await page.locator('#inspection').innerText(),/Daybreak/);
    else assert.equal(await page.locator('[data-unit="1"]').getAttribute('aria-pressed'),'true');
    const zoom=await control(replay?'watch-zoom':'b-zoom-in');
    assert.ok(zoom.matrix[0]>baseline.matrix[0]);
    const b=await box(),x=b.x+b.width/2,y=b.y+b.height/2;
    const input=(type,x,y)=>cdp.send('Input.dispatchTouchEvent',{
      type,touchPoints:type==='touchEnd'?[]:[{x,y,id:0}],
    });
    if(phone)await input('touchStart',x,y);
    else {await page.mouse.move(x,y);await page.mouse.down({button:'middle'});}
    const pan=await trigger('pan','pointermove',()=>phone?input('touchMove',x+23,y+20):page.mouse.move(x+45,y+40));
    if(phone) {
      for(const offset of [30,36,40,43,45]){
        await page.waitForTimeout(28);
        await input('touchMove',x+offset,y+offset-5);
      }
      await page.waitForTimeout(130);
      await input('touchEnd');
      // Let Chromium finish a synthetic swipe before dispatching the tap.
      await page.waitForTimeout(320);
    } else await page.mouse.up({button:'middle'});
    assert.notDeepEqual(pan.matrix.slice(1),zoom.matrix.slice(1));
    const home=await control(replay?'watch-fit':'b-home');
    assert.deepEqual(home.matrix,baseline.matrix);
  }
  try {
    await camera();
    const b=await box();
    await trigger('move','pointerup',()=>tap(b.x+b.width/2,b.y+b.height/2));
    await control('queue');
    await trigger('append','pointerup',()=>tap(b.x+b.width*.6,b.y+b.height*.6));
    assert.equal(await page.locator('[data-unit="1"]').getAttribute('data-queued'),'1');
    await control('clear-queue');
    assert.equal(await page.locator('[data-unit="1"]').getAttribute('data-queued'),'0');
    await hit('battle-menu','delegate','view-replay');
    canvas='replay-board';
    await page.waitForSelector('#'+canvas);
    await hit('watch-toggle');
    await control('watch-start');
    await page.waitForTimeout(300);
    assert.equal(await page.evaluate(()=>window.timingProbe.tick()),0);
    await camera();
    for(const t of [150,420,70,0]) {
      const result=await trigger('seek-'+t,'input',()=>page.locator('#scrubber').fill(String(t)));
      assert.equal(result.tick,t);
    }
    const next=await control('watch-next');
    assert.ok(next.tick>0);
    const target=phone?{width:844,height:390}:{width:1180,height:740};
    const resize=await trigger('resize','resize',()=>page.setViewportSize(target));
    assert.notDeepEqual(resize.matrix,next.matrix);
    const samples=cells.map(d=>d.ms).sort((a,b)=>a-b);
    console.log(JSON.stringify({screen,count:cells.length,medianMs:samples[Math.floor(samples.length/2)],
      maxMs:samples.at(-1),cells}));
  } catch(error) {
    console.error(screen,cells,await page.evaluate(()=>window.recentInputs.slice(-15)));
    throw error;
  } finally {
    await page.close();
  }
}
try {
  for(const screen of Object.keys(screens))if(!process.env.SCREEN||screen===process.env.SCREEN)await run(screen);
} finally {
  await browser.close();
  assert.deepEqual(errors,[]);
}
