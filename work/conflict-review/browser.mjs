// Use the repository's installed Vite and Playwright, with a disposable cache.
import {load,root} from './core.mjs'
import {reach} from './fixture.mjs'
import {createServer} from 'vite'
import {chromium} from 'playwright'
import {homedir} from 'node:os'
import {existsSync,mkdtempSync,rmSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import assert from 'node:assert/strict'
const a=await load()
const local=homedir()+'/.cache/ms-playwright/chromium_headless_shell-1223/chrome-headless-shell-linux64/chrome-headless-shell'
const cacheDir=mkdtempSync(fileURLToPath(new URL('.review-',import.meta.url)))
let vite,browser
const evidence={errors:[],results:[]}
try {
  vite=await createServer({configFile:false,root:fileURLToPath(root),cacheDir,logLevel:'error',
    server:{host:'127.0.0.1',port:0,hmr:false,watch:null},optimizeDeps:{noDiscovery:true}})
  await vite.listen()
  browser=await chromium.launch({executablePath:process.env.BROWSER_PATH||(existsSync(local)?local:undefined)})
  evidence.browser=browser.version()
  for(const width of [1280,390])for(const name of ['drawHeld','visitor','joint','closedStart']) {
    const page=await browser.newPage({viewport:{width,height:810}})
    page.on('pageerror',e=>evidence.errors.push(e.message))
    await page.route('**/probe.html',route=>route.fulfill({contentType:'text/html',body:'<!doctype html><meta name="viewport" content="width=device-width"><main id="app"></main><div id="overlays"></div><div id="toast"></div>'}))
    await page.goto(vite.resolvedUrls.local[0]+'probe.html')
    const test=await page.evaluate(async s=>{
      await import('/src/ui/base.css')
      const {initHelm}=await import('/work/helm/helm.js')
      await initHelm()
      const panels=await import('/src/galaxy/panels.js')
      const {battleReport}=await import('/src/battle/report.js')
      const {autoConflict}=await import('/src/campaign/conflict.js')
      const find=sel=>document.querySelector(sel)
      const text=sel=>find(sel)?.textContent?.trim()
      const width=()=>find('.panel-content').scrollWidth-find('.panel-content').clientWidth
      panels.confrontation(s)
      const brief=text('.battle-intel .lead')
      const forecast=text('.battle-intel .tiny')
      const briefingOverflow=width()
      const r=autoConflict(s)
      panels.logbook(s,'battles')
      const log=text('.dispatch b')
      battleReport(r,{campaign:s})
      const title=text('#panel-title')
      const story=text('.result-story')
      const summary=text('.battle-summary .tag:last-of-type')
      const team=text('.outcome-side .row-label b')
      const reportOverflow=width()
      find('[data-act="view-replay"]').click()
      await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))
      return {brief,forecast,log,title,team,story,summary,briefingOverflow,reportOverflow,replay:text('.watch-score .cyan')}
    },reach(a,name))
    await page.close()
    assert.equal(test.log,test.title)
    assert(test.replay.includes(test.team))
    if(name==='drawHeld')assert(test.log.startsWith('Draw'))
    if(name==='visitor'){
      assert.equal(test.team,'Coalition')
      assert(test.story.includes('Choir'))
      assert(!test.brief.includes('your colony'))
    }
    if(name==='joint')assert.equal(test.summary,'Local defense')
    evidence.results.push({width,name,...test})
  }
  assert.deepEqual(evidence.errors,[])
  console.error('Passed',evidence.results.length,'browser cases')
  console.log(JSON.stringify(evidence,null,2))
} finally {
  await browser?.close()
  await vite?.close()
  rmSync(cacheDir,{recursive:true,force:true})
}
