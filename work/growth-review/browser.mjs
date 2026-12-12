import {readFileSync,writeFileSync,existsSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {join,extname} from 'node:path'
import {homedir} from 'node:os'
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
const dist=fileURLToPath(new URL('dist/',import.meta.url)),site=dist+'site/'
const mime={'.js':'text/javascript','.html':'text/html','.css':'text/css','.wasm':'application/wasm','.svg':'image/svg+xml','.woff2':'font/woff2','.webp':'image/webp','.json':'application/json'}
const address='http://127.0.0.1'
const shell=homedir()+'/.cache/ms-playwright/chromium_headless_shell-1223/chrome-headless-shell-linux64/chrome-headless-shell'
const browser=await chromium.launch({executablePath:process.env.BROWSER_PATH||(existsSync(shell)?shell:undefined),headless:true})
const evidence={reports:[],errors:[]}
async function scenario(name,phone){
 const s=JSON.parse(readFileSync(dist+(name==='payroll'?'payroll':'../opening')+'.json'))
 const viewport=phone?{width:390,height:844}:{width:1440,height:900}
 const context=await browser.newContext({viewport,hasTouch:phone,isMobile:phone,deviceScaleFactor:1})
 await context.route('**/*',async route=>{
   const url=new URL(route.request().url()),path=url.pathname
   const file=join(site,path==='/'?'index.html':path.slice(1))
   if(url.origin!==address||!file.startsWith(site)||!existsSync(file)||!mime[extname(file)])return route.abort()
   return route.fulfill({contentType:mime[extname(file)],path:file})
 })
 const page=await context.newPage()
 page.setDefaultTimeout(4200)
 page.on('pageerror',e=>evidence.errors.push(e.message))
 page.on('response',r=>{if(r.status()>=400)evidence.errors.push(r.url())})
 const out={viewport,name,seed:s.seed,turn:s.turn,actions:[]}
 const act=key=>page.locator(':is(dialog[open],body:not(:has(dialog[open])) main) [data-act="'+key+'"]:visible').first()
 const click=async key=>{
   await (phone?act(key).tap():act(key).click())
   out.actions.push(key)
 }
 const choose=async (key,value)=>{
   await page.locator('#'+key).selectOption(value)
   out.actions.push(key+'='+value)
 }
 const text=async css=>(await page.locator(css).first().innerText()).replace(/\s+/g,' ').trim()
 const state=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('tide.campaign')))
 const snap=part=>page.screenshot({path:dist+name+'-'+viewport.width+'-'+part+'.png'})
 try{
  await page.addInitScript(({s})=>{
   localStorage.setItem('tide.campaign',JSON.stringify(s))
   localStorage.setItem('tide.preferences',JSON.stringify({music:0,effects:0,reduced:true}))
  },{s})
  await page.goto(address)
  await click('continue')
  await page.waitForSelector('.world-node:visible')
  await page.evaluate(()=>document.fonts.ready)
  out.actions.length=0
  if(name==='payroll'){
    out.directive=await text('.directive')
    await click('end-turn')
    out.warning=await text('#panel')
    await snap('warning')
    await click('jobs/0')
    await choose('job-focus','credits')
    out.rescue=await text('.pay-summary')
    await click('staff/0')
    await click('end-turn')
    const now=await state()
    assert.equal(now.turn,s.turn+1)
    assert(!now.history.some(e=>e.text.startsWith('Unpaid crew.')))
  }else{
    const jobs=async()=>({target:await text('.growth-target'),message:await text('.staff-note'),eta:await text('.job-outlook')})
    await click('colonies')
    await click('build/0')
    await choose('replace','market')
    out.hint=await text('label.replace + small')
    out.card=await text('[data-act="commission/0/lab"]')
    out.delta=await page.locator('[data-act="commission/0/lab"] .job-impact b').evaluateAll(els=>els.map(el=>el.getAttribute('aria-label')))
    await snap('plan')
    await click('commission/0/lab')
    await click('jobs/0')
    out.growth=await jobs()
    await snap('growth')
    await choose('job-focus','balanced')
    out.balanced=await jobs()
    await snap('balanced')
    if(name==='balanced')await click('staff/0')
    else await click('close-panel')
    await click('close-panel')
    await click('end-turn')
    await click('end-turn')
    const now=await state()
    assert.equal(now.turn,5)
    out.final=now.worlds[0].buildings
    assert.equal(out.final.includes('market'),name==='growth')
    assert(out.final.includes('lab'))
    out.notice=await text('#toast')
    await click('colonies')
    out.colony=await text('[data-site="0"]')
    await snap('resolved')
  }
  console.log(name,viewport.width,out.final||out.rescue)
  evidence.reports.push(out)
 }catch(e){console.error(out,await text('body'));throw e}
 finally{await context.close()}
}
try{
 for(const phone of [false,true])for(const name of ['growth','balanced','payroll'])await scenario(name,phone)
 assert.deepEqual(evidence.errors,[])
 writeFileSync(dist+'../browser.json',JSON.stringify(evidence,null,2)+'\n')
}finally{await browser.close()}
