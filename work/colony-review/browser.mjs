import {readFileSync,writeFileSync,existsSync} from 'node:fs'
import {createServer} from 'node:http'
import {fileURLToPath} from 'node:url'
import {join,extname} from 'node:path'
import {homedir} from 'node:os'
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
const dist=fileURLToPath(new URL('dist/',import.meta.url)),site=dist+'site/'
const {fixtures}=JSON.parse(readFileSync(dist+'../evidence.json'))
const mime={'.js':'text/javascript','.html':'text/html','.css':'text/css','.wasm':'application/wasm','.svg':'image/svg+xml','.woff2':'font/woff2','.webp':'image/webp','.json':'application/json'}
const host=createServer((req,res)=>{
  const path=new URL(req.url,'http://127.0.0.1').pathname
  const f=join(site,path==='/'?'index.html':path.slice(1))
  if(!f.startsWith(site)||!existsSync(f)||!mime[extname(f)]){res.writeHead(404).end();return}
  res.writeHead(200,{'Content-Type':mime[extname(f)]})
  res.end(readFileSync(f))
})
await new Promise(done=>host.listen(0,'127.0.0.1',done))
const address='http://127.0.0.1:'+host.address().port
const shell=homedir()+'/.cache/ms-playwright/chromium_headless_shell-1223/chrome-headless-shell-linux64/chrome-headless-shell'
const browser=await chromium.launch({executablePath:process.env.BROWSER_PATH||(existsSync(shell)?shell:undefined),headless:true})
const evidence={reports:[],errors:[]}
async function scenario(name,phone){
 const s=JSON.parse(readFileSync(dist+name+'.json'))
 const viewport=phone?{width:390,height:844}:{width:1440,height:900}
 const context=await browser.newContext({viewport,hasTouch:phone,isMobile:phone,deviceScaleFactor:1})
 await context.route('**/*',r=>r.request().url().startsWith(address+'/')?r.continue():r.abort())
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
 const viewable=async node=>await node.evaluate(el=>{
    const b=el.getBoundingClientRect(),p=el.closest('.panel-content')?.getBoundingClientRect()
    return b.y>=Math.max(0,p?.y??0) && b.bottom<=Math.min(innerHeight,p?.bottom??innerHeight)
 })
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
  if(name==='study'){
    await click('end-turn')
    await page.waitForTimeout(200)
    out.toast=await text('#toast')
    out.directive=await text('.directive')
    out.colonyNav=await act('colonies').getAttribute('class')
    out.logNav=await act('log').getAttribute('class')
    const now=await state()
    assert.equal(now.turn,s.turn+1)
    const done=now.history.filter(e=>e.turn===now.turn&&e.kind==='build')
    assert.equal(done.length,fixtures[name].done.length)
    await snap('announcements')
    await click('colonies')
    out.head=await text('.panel-head')
    const joined=fixtures[name].done.find(d=>d.joined)
    out.row=await text('[data-site="'+joined.world+'"]')
    await snap('colonies')
    await click('close-panel')
    await click('log')
    out.dispatches=await page.locator('.dispatch').evaluateAll((items,lines)=>items
       .filter(el=>Number(el.querySelector('.tiny').innerText)===lines.turn&&lines.texts.includes(el.querySelector('.grow').innerText))
       .map(el=>[el.dataset.act,el.querySelector('.grow').innerText]),{turn:now.turn,texts:done.map(d=>d.text)})
    assert.equal(out.dispatches.length,done.length)
    assert(now.fleets.some(team=>team.name===joined.fleet&&team.ships.some(u=>u.name===joined.name)))
    await snap('log')
  }else{
    await click('colonies')
    await choose('compare','frigate')
    out.queued=[]
    await snap('compare')
    for(let i=0;i<2;i++){
      const row=page.locator('.site:has(.site-actions [data-act^="build/"])').first()
      const id=Number(await row.getAttribute('data-site'))
      const choice='commission/'+id+'/frigate'
      const position={id,site:s.worlds[id].name,rowVisible:await viewable(row)}
      await click('build/'+id)
      await page.waitForTimeout(130)
      position.visible=await viewable(act(choice))
      position.preview=await text('.recommended')
      if(!i)await snap('review')
      await click(choice)
      assert.equal(await page.locator('#compare').inputValue(),'frigate')
      const now=await state()
      assert.equal(now.worlds[id].project.key,'frigate')
      position.ordersLeft=now.factions[0].orders
      out.queued.push(position)
    }
    await click('close-panel')
    out.serialOrderActions=out.actions.length
    await click('colonies')
    out.reopensWith=await page.locator('#compare').inputValue()
    const id=out.queued[0].id
    await click('jobs/'+id)
    await choose('job-focus','work')
    out.jobs={preview:await text('.job-rates'),outlook:await text('.job-outlook'),pay:await text('.pay-summary')}
    await snap('priority')
    await click('staff/'+id)
    const now=await state()
    assert.equal(now.worlds[id].staff.focus,'work')
    assert.equal(now.factions[0].orders,out.queued[1].ordersLeft)
  }
  console.log(name,viewport.width,out.toast||out.queued)
  evidence.reports.push(out)
 }catch(e){console.error(out,await text('body'));throw e}
 finally{await context.close()}
}
try{
 for(const phone of [false,true])for(const name of ['study','yards'])await scenario(name,phone)
 assert.deepEqual(evidence.errors,[])
 writeFileSync(dist+'../browser.json',JSON.stringify(evidence,null,2)+'\n')
}finally{await browser.close();host.close()}
