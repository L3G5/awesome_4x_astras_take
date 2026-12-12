// Read the frozen production bundle directly. Serve all requests from memory
// so other development servers, builds and service workers cannot affect it.
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';
import { readFileSync,readdirSync } from 'node:fs';
import { extname } from 'node:path';
import assert from 'node:assert/strict';

const snapshot=process.env.CURRENT_BUILD ? '../../dist/' : process.env.AFTER ? './after/dist/' : './dist/';
const root=fileURLToPath(new URL(snapshot,import.meta.url));
const types={'.html':'text/html','.js':'application/javascript','.css':'text/css','.woff2':'font/woff2',
  '.wasm':'application/wasm','.svg':'image/svg+xml','.webp':'image/webp'};
const assets=new Map();
for(const path of readdirSync(root,{recursive:true})) {
  if(types[extname(path)])assets.set(path,readFileSync(root+path));
}
const host='https://preview.invalid/game/';
export const revision=assets.get('index.html').toString().match(/assets\/index-[\w-]+\.js/)[0];
export const browser=await chromium.launch({executablePath:process.env.BROWSER_PATH});
export const cases={first:5,passage:12,custom:18};
export const screens={
  pc:{viewport:{width:1440,height:900},deviceScaleFactor:1},
  phone:{viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true},
};
export const errors=[];

function instrument() {
  let helm;
  // Observe the current instance's tick reader. The app still receives the
  // native instance, exports, memory and unmodified simulation functions.
  WebAssembly.Instance=new Proxy(WebAssembly.Instance,{
    construct(target,args) {
      const instance=Reflect.construct(target,args);
      if (instance.exports.getTime) helm=instance.exports;
      return instance;
    },
  });
  const tick=()=>helm?.getTime();
  const originalFrame=requestAnimationFrame.bind(window);
  let cost=0,draws=0;
  const clear=CanvasRenderingContext2D.prototype.clearRect;
  CanvasRenderingContext2D.prototype.clearRect=function(...args) {
    if(this.canvas.id==='battle-board'||this.canvas.id==='replay-board')++draws;
    return clear.apply(this,args);
  };
  window.requestAnimationFrame=callback=>originalFrame(function(now) {
    const before=performance.now();
    try { return callback.call(this,now); }
    finally { cost+=performance.now()-before; }
  });
  const frame=()=>new Promise(resolve=>originalFrame(resolve));
  async function sample({ms,mode,speed}) {
    const replay=mode.startsWith('replay');
    const canvas=document.querySelector(replay?'#replay-board':'#battle-board');
    const clock=document.querySelector(replay?'#scrubber':'#clock');
    const value=()=>replay?Number(clock.value):clock.textContent;
    if (!helm || !canvas || !clock) throw new Error('Expected simulation and visible clock');
    // Finish the control click and start on a complete frame boundary.
    await frame();
    const first=await frame(), start=performance.now(), startTick=tick(), before=value();
    const drawn=draws, costs=[],gaps=[];
    let previous=first, total=cost;
    while (previous-first<ms) {
      const now=await frame();
      gaps.push(now-previous);
      costs.push(cost-total);
      total=cost;
      previous=now;
    }
    const wall=performance.now()-start, raf=previous-first;
    const ticks=tick()-startTick, sim=ticks/30;
    const pct=(values,quantile)=>[...values].sort((a,b)=>a-b)[Math.floor(values.length*quantile)];
    const round=value=>Math.round(value*1000)/1000;
    return {
      mode,speed,width:canvas.width,height:canvas.height,firstTick:startTick,ticks,
      visibleBefore:before,visibleAfter:value(),ms:round(wall),rafMs:round(raf),simSeconds:round(sim),
      wallRate:round(1000*sim/wall),rafRate:round(1000*sim/raf),
      frames:gaps.length,fps:round(gaps.length*1000/raf),boardHz:round((draws-drawn)*1000/raf),
      p95FrameMs:round(pct(gaps,.95)),maxFrameMs:round(Math.max(...gaps)),
      gapsOver100:gaps.filter(t=>t>100.01).length,
      clampLossMs:round(gaps.reduce((sum,t)=>sum+Math.max(0,t-100),0)),
      callbackMeanMs:round(costs.reduce((sum,v)=>sum+v,0)/costs.length),callbackP95Ms:round(pct(costs,.95)),
      hidden:document.hidden,
    };
  }
  window.timingProbe={sample,tick};
}

export async function open(screen,scenario) {
  const page=await browser.newPage(screens[screen]);
  page.setDefaultTimeout(8000);
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  await page.route('**/*',route=>{
    const url=route.request().url(),file=url===host?'index.html':url.slice(host.length);
    if (!url.startsWith(host)||!assets.has(file))return route.abort();
    return route.fulfill({contentType:types[extname(file)],body:assets.get(file)});
  });
  await page.addInitScript(instrument);
  const cdp=await page.context().newCDPSession(page);
  await cdp.send('Performance.enable');
  const btn=key=>page.locator('[data-act="'+key+'"]').filter({visible:true}).first();
  async function hit(...keys){
    for(const key of keys){
      if(key.startsWith('speed/')&&!await btn(key).isVisible())await hit('speed-menu');
      await (screens[screen].hasTouch?btn(key).tap():btn(key).click());
    }
  }
  await page.goto(host);
  await hit('skirmish');
  if(scenario!=='first')await hit('lobby-scenario/'+scenario);
  if(scenario==='custom') {
    // The custom preset starts at 6 per side. Keep the default arena and
    // use the same Add Frigate button for the other 12 positions on each.
    await page.evaluate(()=>{
      for(const side of ['blue','red'])for(let i=0;i<12;i++)
        document.querySelector('[data-act="lobby-plus/'+side+'/frigate"]').click();
    });
  }
  await hit('lobby-start');
  await page.waitForSelector('#battle-board');
  await page.evaluate(()=>document.fonts.ready);
  await page.waitForTimeout(220);
  assert.equal(await page.locator('.unit-card').count(),cases[scenario]);
  const metrics=async()=>{
    const {metrics}=await cdp.send('Performance.getMetrics');
    return Object.fromEntries(metrics.map(({name,value})=>[name,value]));
  };
  async function take(mode,speed,ms) {
    const start=await metrics();
    const sample=await page.evaluate(spec=>window.timingProbe.sample(spec),{mode,speed,ms});
    const end=await metrics();
    const delta=key=>end[key]-start[key];
    for(const key of ['TaskDuration','ScriptDuration','LayoutDuration','RecalcStyleDuration','ThreadTime']){
      if (Number.isFinite(delta(key)))sample[key+'Pct']=Math.round(delta(key)/delta('Timestamp')*1000)/10;
    }
    assert.equal(sample.hidden,false);
    if(mode.startsWith('replay'))assert.equal(sample.visibleAfter-sample.visibleBefore,sample.ticks);
    if(speed===0)assert.equal(sample.ticks,0);
    console.log(JSON.stringify({screen,scenario,...sample}));
    return sample;
  }
  async function contact() {
    await hit('speed/4','pause');
    await page.waitForFunction(()=>window.timingProbe.tick()>=135);
    await hit('speed/1');
  }
  async function replay() {
    await hit('battle-menu','delegate','view-replay');
    await page.waitForSelector('#replay-board');
    await page.locator('#scrubber').fill('150');
    await hit('watch-toggle');
  }
  return {page,cdp,hit,take,contact,replay,metrics};
}
