import { chromium } from 'playwright';
import { readFileSync, mkdirSync, readdirSync } from 'node:fs';
import { extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
const folder = fileURLToPath(new URL('./local/', import.meta.url));
const host = 'https://offline.invalid/game/';
const types = { '.html':'text/html', '.js':'application/javascript', '.css':'text/css', '.woff2':'font/woff2',
  '.wasm':'application/wasm', '.svg':'image/svg+xml', '.webp':'image/webp' };
const bundles = new Map();
export function bundle(tag) {
  if (bundles.has(tag)) return bundles.get(tag);
  const files = new Map(), root = folder + tag + '/';
  for (const file of readdirSync(root, { recursive:true })) {
    if (types[extname(file)]) files.set(file, readFileSync(root+file));
  }
  const revision = files.get('index.html').toString().match(/assets\/index-[\w-]+\.js/)[0];
  bundles.set(tag, { files, revision });
  return bundles.get(tag);
}
export const browser = await chromium.launch({ executablePath:process.env.BROWSER_PATH });
export const screens = {
  pc: { viewport:{width:1440,height:900},deviceScaleFactor:1 },
  phone: { viewport:{width:360,height:740},deviceScaleFactor:2,hasTouch:true,isMobile:true },
};
function observe({fixed,n}) {
  // Read public simulation snapshots without replacing the simulation or inputs.
  let core;
  WebAssembly.Instance = new Proxy(WebAssembly.Instance, {
    construct(target,args) {
      const instance = Reflect.construct(target,args);
      if (instance.exports.getTime) core=instance.exports;
      return instance;
    },
  });
  const originalFrame = window.requestAnimationFrame.bind(window);
  let time=5000, costs=0, draws=0;
  const clear = CanvasRenderingContext2D.prototype.clearRect;
  CanvasRenderingContext2D.prototype.clearRect = function(...args) {
    if(this.canvas.id==='battle-board') draws++;
    return clear.apply(this,args);
  };
  window.requestAnimationFrame = cb => originalFrame(t=>{
    const before=performance.now();
    try {return cb(fixed ? time : t);}
    finally {costs+=performance.now()-before;}
  });
  const frame = () => new Promise(resolve=>originalFrame(resolve));
  const tick = () => core?.getTime();
  const units = () => {
    const a = new Float32Array(core.memory.buffer, core.shipData(), 2*n*19);
    return Array.from({length:2*n},(_,id)=>{
      const i=id*19;
      return { id, x:a[i], y:a[i+1], vx:a[i+2], vy:a[i+3], hp:a[i+5], order:a[i+7],
        tx:a[i+8],ty:a[i+9],target:a[i+10],alive:!!a[i+12] };
    });
  };
  async function advance(frames) {
    for(let i=0;i<frames;i+=3){
      time+=1000/30*Math.min(3,frames-i)+.00001;
      await frame();
    }
    await frame();
    return tick();
  }
  async function sample(ms) {
    const start=await frame(), t=tick(), d=draws;
    let last=start, total=costs;
    const times=[], gaps=[];
    while(last-start<ms) {
      const now=await frame();
      times.push(costs-total); gaps.push(now-last);
      last=now;total=costs;
    }
    const rnd=n=>Math.round(n*100)/100;
    const p95=a=>a.sort((a,b)=>a-b)[Math.floor(a.length*.95)];
    return {first:t,ticks:tick()-t,rate:rnd((tick()-t)*1000/30/(last-start)),boardHz:rnd((draws-d)*1000/(last-start)),
      frameP95:rnd(p95(gaps)),callbackP95:rnd(p95(times)),callbackMean:rnd(times.reduce((x,y)=>x+y,0)/times.length)};
  }
  window.check={advance,tick,units,sample};
}
export async function battle(tag='original',screen='pc',scenario='custom',{reduced=false,fixed=true}={}) {
  const {files,revision}=bundle(tag);
  const touch=screen==='phone';
  const page=await browser.newPage({...screens[screen],reducedMotion:reduced?'reduce':'no-preference'});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  page.setDefaultTimeout(5000);
  await page.route('**/*',route=>{
    const url=route.request().url(), file=url===host?'index.html':url.slice(host.length);
    if (!url.startsWith(host)||!files.has(file))return route.abort();
    return route.fulfill({contentType:types[extname(file)],body:files.get(file)});
  });
  const n={custom:18,passage:12,divide:6}[scenario];
  await page.addInitScript(observe,{fixed,n});
  const button=key=>page.locator('[data-act="'+key+'"]').filter({visible:true}).first();
  async function hit(...keys) {
    for (const key of keys) {
      const node=button(key);
      if(!await node.isVisible() && key.startsWith('wing/')) {
        await hit('groups','pick-'+key,'set-selection');
        continue;
      }
      if(!await node.isVisible() && key.startsWith('speed/')) await hit('speed-menu');
      await (touch ? node.tap() : node.click());
    }
  }
  await page.goto(host);
  await hit('skirmish','lobby-scenario/'+scenario);
  if(scenario==='custom') await page.evaluate(()=>{
    for(const side of ['blue','red'])for(let i=0;i<12;i++)
      document.querySelector('[data-act="lobby-plus/'+side+'/frigate"]').click();
  });
  await hit('lobby-start');
  const canvas=page.locator('#battle-board');
  await canvas.waitFor();
  await page.evaluate(()=>document.fonts.ready);
  await page.waitForTimeout(130);
  assert.equal(await page.locator('.unit-card').count(),n);
  const box=await canvas.boundingBox();
  const {width:w,height:h}=box, tall=h>w,pad=w<530?7:12;
  const scale=tall ? Math.min((h-35)/1600,(w-pad)/1000) : Math.min((w-pad)/1600,(h-pad)/1000);
  function point(x,y) {
    const dx=(x-800)*scale,dy=(y-500)*scale;
    return [box.x+w/2+(tall?dy:dx),box.y+h/2+(tall?-dx:dy)].map(Math.round);
  }
  const at=(x,y)=>touch?page.touchscreen.tap(...point(x,y)):page.mouse.click(...point(x,y));
  const advance=frames=>page.evaluate(n=>window.check.advance(n),frames);
  const state=()=>page.evaluate(()=>({
    tick:window.check.tick(),ships:window.check.units(),
    selected:[...document.querySelectorAll('.unit-card[aria-pressed=true]')].map(el=>+el.dataset.unit),
    order:document.querySelector('#compact-order').innerText,
    reduced:document.documentElement.classList.contains('reduce'),
  }));
  const shot=async(name,options={})=>{
    await advance(0);
    const dir=folder+'shots/'+tag;
    mkdirSync(dir,{recursive:true});
    const label=[screen,scenario,reduced?'reduced':'normal',name].join('-');
    await page.screenshot({path:dir+'/'+label+'.png',scale:'css',...options});
  };
  const close=async()=>{ await page.close();assert.deepEqual(errors,[]); };
  return { page,revision,canvas,advance,close,state,point,hit,at,shot,button,scale,box,tall,n,touch };
}
