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
 const s=JSON.parse(readFileSync(dist+'../kharos.json'))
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
  if(name!=='idle'){
   await click('diplomacy')
   out.cancel=await text('[data-act="deal/1/endTrade"]')
   await click('deal/1/endTrade')
   await click('close-panel')
  }
  await click('end-turn')
  if(name==='kharos'){
   await click('diplomacy')
   await click('deal/1/war')
   await click('declare/1')
   await click('victory')
   out.watch=await text('[data-dominion="1"]')
   await snap('watch')
   await click('goto/14')
   out.first=await text(phone?'.mobile-brief':'.flight-card')
   await snap('first')
   await click('jump/1/14')
   out.second=await text(phone?'.mobile-brief':'.flight-card')
   await snap('second')
   await click('jump/1/14')
   await click('simulate')
   out.encounter=await text('.panel-head')
   await click('after')
  }
  for(let i=0;i<(name==='idle'?2:3);i++)await click('end-turn')
  const final=await state()
  out.end=final.victory
  out.kharos=final.worlds[14].owner
  out.title=await text('.panel-head')
  await snap('outcome')
  assert.equal(out.end.winner,name==='idle'?1:0)
  assert.equal(out.kharos,name==='kharos'?0:1)
  evidence.reports.push(out)
  console.log(name,viewport.width,out.actions.length,out.end)
 }catch(error){console.error(out,await text('body'));throw error}
 finally{await context.close()}
}
try{
 for(const name of ['idle','divert','kharos'])await scenario(name,true)
 assert.deepEqual(evidence.errors,[])
 writeFileSync(dist+'../browser.json',JSON.stringify(evidence,null,2)+'\n')
}finally{await browser.close()}
