// Bundle into memory and intercept the fixture origin with Playwright.
// No server, production build, game saves or network connection needed.
import { chromium } from 'playwright';
import { build } from 'vite';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { extname } from 'node:path';
import { DRILLS } from './drills.js';

const root=fileURLToPath(new URL('../../',import.meta.url));
const {output}=await build({root,configFile:false,base:'./',cacheDir:'work/drills/local/cache',
  logLevel:'error',build:{target:'es2022',outDir:'work/drills/local/build',write:false,copyPublicDir:false,
    rollupOptions:{input:root+'work/drills/touch-entry.js'},assetsInlineLimit:0}});
const files=new Map(output.map(o=>[o.fileName,o.type==='chunk'?o.code:o.source]));
const entry=output.find(o=>o.type==='chunk' && o.isEntry).fileName;
const styles=output.filter(o=>o.fileName.endsWith('.css')).map(o=>'<link rel="stylesheet" href="'+o.fileName+'">').join('');
files.set('index.html','<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1">'+styles+
  '<body data-screen="battle"><main id="app"></main><div id="overlays"></div><div id="toast"></div>'+
  '<script type="module" src="'+entry+'"></script>');
for(const name of readdirSync(root+'public/art').filter(name=>name.endsWith('.webp')))
  files.set('art/'+name,readFileSync(root+'public/art/'+name));
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.woff2':'font/woff2',
  '.wasm':'application/wasm','.webp':'image/webp'};
const host='https://offline.invalid/';
const browser=await chromium.launch({executablePath:process.env.BROWSER_PATH});
const taps={
  window:['targets','mark/focus/5'],
  folio:['unit/0','ability','command/retreat'],
  signal:['ability','groups','pick-wing/0','set-selection','targets','mark/relay/0',
    'groups','pick-wing/1','set-selection','targets','mark/relay/1'],
};
try {
  for (const {id,tick} of DRILLS) {
    const viewport={width:360,height:740};
    const page=await browser.newPage({viewport,isMobile:true,hasTouch:true,deviceScaleFactor:2});
    page.setDefaultTimeout(8000);
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.route('**/*',route=>{
      const url=route.request().url(), key=url.slice(host.length).split('#')[0];
      if(!url.startsWith(host) || !files.has(key))return route.abort();
      return route.fulfill({contentType:types[extname(key)],body:files.get(key)});
    });
    const hit=async key=>page.locator('[data-act="'+key+'"]').filter({visible:true}).first().tap();
    await page.goto(host+'index.html#'+id);
    await page.locator('#battle-board').waitFor();
    const startClock=await page.locator('#clock').innerText();
    for (const key of taps[id])await hit(key);
    assert.equal(await page.evaluate(()=>window.drillCheck().tick),tick);
    await hit('speed-menu');await hit('speed/4');await hit('pause');
    let alerts=0;
    for(;;) {
      await page.waitForFunction(()=>{const s=window.drillCheck();return s.grade||s.alert;},null,{timeout:20000});
      const state=await page.evaluate(()=>window.drillCheck());
      if (state.grade) {
        assert(state.grade.passed);
        assert.deepEqual(errors,[]);
        console.log(JSON.stringify({id,viewport,orders:taps[id],startClock,alerts,...state}));
        break;
      }
      assert(++alerts<=6);
      await hit('pause');
    }
    await page.close();
  }
} finally {await browser.close();}
