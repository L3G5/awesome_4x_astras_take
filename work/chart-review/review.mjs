import {readFileSync,writeFileSync,existsSync,mkdirSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createServer} from 'node:http'
import {fileURLToPath} from 'node:url'
import {join,extname} from 'node:path'
import {homedir} from 'node:os'
import {chromium} from 'playwright'
import {sensor,hostile} from '../../src/campaign/state.js'
const here=new URL('.',import.meta.url)
const live=process.argv.includes('--game')
const dist=fileURLToPath(new URL(live?'../../dist/':'dist/',here))
const prototype=process.argv.includes('--prototype')
const output=fileURLToPath(new URL(live?'dist/updated/':prototype?'dist/trial/':'dist/screens/',here))
mkdirSync(output,{recursive:true})
const saves=JSON.parse(gunzipSync(readFileSync(new URL('../treaties/saves.json.gz',here)))).saved
const load=n=>saves[n]||JSON.parse(readFileSync(new URL('../../tests/fixtures/'+n+'.json',here)))
const mime={'.js':'text/javascript','.html':'text/html','.css':'text/css','.wasm':'application/wasm','.svg':'image/svg+xml','.woff2':'font/woff2','.webp':'image/webp','.json':'application/json'}
const host=createServer((req,res)=>{
  const path=new URL(req.url,'http://127.0.0.1').pathname
  const f=join(dist,path==='/'?'index.html':path.slice(1))
  if(!f.startsWith(dist)||!existsSync(f)||!mime[extname(f)]){res.writeHead(404).end();return}
  res.writeHead(200,{'Content-Type':mime[extname(f)]})
  res.end(readFileSync(f))
})
await new Promise(done=>host.listen(0,'127.0.0.1',done))
const address='http://127.0.0.1:'+host.address().port
const shell=homedir()+'/.cache/ms-playwright/chromium_headless_shell-1223/chrome-headless-shell-linux64/chrome-headless-shell'
const browser=await chromium.launch({executablePath:process.env.BROWSER_PATH||(existsSync(shell)?shell:undefined),headless:true})
const evidence={build:JSON.parse(readFileSync(dist+'build-info.json')),reports:[],errors:[]}
function read(){
  const q=id=>document.querySelector(id)
  const nodes=[...document.querySelectorAll('.world-node')].filter(el=>!el.hidden)
  const rect=el=>el?.getBoundingClientRect()
  const screen=rect(q('.world-layer'))
  const visible=el=>el&&rect(el).width>0&&rect(el).height>0
  const ids=css=>nodes.filter(n=>visible(n.querySelector(css))).map(n=>Number(n.dataset.world))
  const covers=[]
  const blocked=nodes.filter(n=>{
    const b=rect(n),x=b.x+b.width/2,y=b.y+b.height/2
    const point=document.elementFromPoint(x,y)
    if(point?.closest('.world-node')===n)return false
    if(x>=screen.left&&x<=screen.right&&y>=screen.top&&y<=screen.bottom)
      covers.push({world:+n.dataset.world,x,y,blockedBy:point?.closest('.world-node')?.getAttribute('aria-label')||point?.tagName,element:point?.getAttribute('class')})
    return true
  })
  const clipped=[]
  for(const n of nodes) {
    const el=n.querySelector('.node-name')
    if(!visible(el))continue
    const box=rect(el)
    if(box.y<screen.y||box.bottom>screen.bottom||box.x<screen.x||box.right>screen.right)clipped.push(+n.dataset.world)
  }
  const overlap=[]
  for(const n of nodes)for(const m of nodes.filter(k=>+k.dataset.world>+n.dataset.world)){
    const a=rect(n.querySelector('.node-name')),b=rect(m.querySelector('.node-name'))
    if(a.width && b.width&&Math.min(a.right,b.right)>Math.max(a.left,b.left)&&Math.min(a.bottom,b.bottom)>Math.max(a.top,b.top))overlap.push([+n.dataset.world,+m.dataset.world])
  }
  const txt=css=>q(css)?.innerText?.replace(/\s+/g,' ').trim()
  return {mode:q('.world-layer').className,chart:[screen.width,screen.height],directive:txt('.directive'),
    visible:nodes.length,labels:ids('.node-name').length,owner:ids('.node-detail'),beacons:[...new Set([...ids('.i-beacon'),...ids('.site-gem')])],pips:nodes.filter(n=>getComputedStyle(n.querySelector('.node-body'),'::after').content!=='none').length,ownShips:ids('.node-stack'),otherShips:ids('.node-threat'),
    marks:nodes.filter(n=>n.querySelector('.node-threat')&&getComputedStyle(n.querySelector('.node-body'),'::before').content!=='none').map(n=>+n.dataset.world),
    covers,blocked:blocked.map(n=>+n.dataset.world),clipped,overlap,selected:txt('.sheet-title'),brief:txt('.mobile-brief')}
}
async function scenario(name,phone,size=null){
 const s=load(name)
 const id=size?size.width+'x'+size.height:phone?'phone':'desktop'
 const context=await browser.newContext({viewport:size||(phone?{width:390,height:844}:{width:1440,height:900}),hasTouch:phone,isMobile:phone,deviceScaleFactor:1})
 await context.route('**/*',r=>r.request().url().startsWith(address+'/')?r.continue():r.abort())
 const page=await context.newPage()
 page.setDefaultTimeout(4200)
 page.on('pageerror',e=>evidence.errors.push(e.message))
 page.on('response',r=>{if(r.status()>=400)evidence.errors.push(r.url())})
 const act=key=>page.locator(':is(dialog[open],body:not(:has(dialog[open])) main) [data-act="'+key+'"]:visible').first()
 const click=async key=>await (phone?act(key).tap():act(key).click())
 const seen=s.fleets.filter(f=>f.owner>0&&f.owner<4&&sensor(s,f.at)).map(f=>({id:f.at,name:s.worlds[f.at].name,owner:f.owner,war:hostile(s,0,f.owner)}))
 const report={id,name,turn:s.turn,known:s.factions[0].known.length,beacons:s.worlds.filter(w=>w.buildings.includes('beacon')).map(w=>w.id),seen,views:{}}
 evidence.reports.push(report)
 const snap=async tag=>{
  await page.waitForTimeout(320)
  const d=await page.evaluate(read)
  report.views[tag]=d
  console.log(id,name,tag,[d.visible,d.labels,d.owner.length,d.beacons.length,d.otherShips.length,d.marks.length,d.blocked.length,d.overlap.length].join('/'),d.directive)
  await page.screenshot({path:output+id+'-'+name+'-'+tag+'.png'})
 }
 try{
  await page.addInitScript(({s})=>{
   localStorage.setItem('tide.campaign',JSON.stringify(s))
   localStorage.setItem('tide.preferences',JSON.stringify({music:0,effects:0,reduced:true}))
  },{s})
  await page.goto(address)
  await click('continue')
  await page.waitForSelector('.world-node:visible')
  await page.evaluate(()=>document.fonts.ready)
  await snap('start')
  await click('zoom-fit')
  if(prototype){
    await page.addStyleTag({content:readFileSync(new URL('prototype.css',here),'utf8')})
    await page.evaluate(({publicFacts,seen})=>{
      for(const node of document.querySelectorAll('.world-node')){
        const w=publicFacts[node.dataset.world]
        if(w?.owned)node.classList.add('has-owner')
        if(w?.site)node.classList.add('public-site')
        if(seen.some(f=>f.id===+node.dataset.world)&&!seen.some(f=>f.id===+node.dataset.world&&f.war))node.classList.add('visitor')
      }
    },{publicFacts:s.worlds.map(w=>s.factions[0].known.includes(w.id)?{owned:w.owner>=0,site:w.buildings.includes('beacon')}:null),seen})
  }
  await snap('fit')
  if(phone&&(report.views.fit.covers.length||prototype||live)){
    const tap=await page.locator('[data-world="2"]').evaluate(el=>{const b=el.getBoundingClientRect();return {x:b.x+b.width/2,y:b.y+b.height/2,world:2}})
    const checks=live ? await page.locator('.world-node:not([hidden])').evaluateAll(nodes=>nodes.map(n=>{
      const b=n.getBoundingClientRect()
      return {x:b.x+b.width/2,y:b.y+b.height/2,world:+n.dataset.world}
    })):report.views.fit.covers.length?report.views.fit.covers:[tap]
    report.taps=[]
    for(const item of checks){
      await page.touchscreen.tap(item.x,item.y)
      const actual=await page.locator('.world-node.selected').getAttribute('aria-label')
      report.taps.push({intended:s.worlds[item.world].name,actual})
      if(!live || !actual.startsWith(s.worlds[item.world].name+','))console.log(id,name,'Tapped',s.worlds[item.world].name,'selected',actual)
      if(prototype||(!live && size))return
      if(await page.locator('.sheet-title[aria-expanded="true"]').isVisible())await click('expand')
      await click('zoom-fit')
      if(!live)break
    }
  }
  if(size||prototype)return
  if(name==='pressure'){await click('colonies/beacon');await snap('sites')}
  if(name==='spread'){await click('fleets');await click('fleet/27');await snap('border');await click('zoom-fit');await snap('course')}
  if(['normal','lastChance','peace'].includes(name)){
    await click('victory');await snap('victory')
    const target=s.worlds.find(w=>w.owner===3&&w.home<0&&w.buildings.includes('beacon'))
    await click('goto/'+target.id);await snap('goal')
    if(phone){await click('expand');await snap('details')}
  }
 }catch(e){
   evidence.errors.push([id,name,e.message.slice(0,350)])
   console.error(id,name,e.message.slice(0,180))
   await page.screenshot({path:output+id+'-'+name+'-error.png'})
 }finally{await context.close()}
}
try{
 const names=process.argv.slice(2).filter(arg=>!arg.startsWith('--'))
 for(const name of (names.length?names:['normal','pressure','spread','lastChance','guard','peace','travel'])){
    await Promise.all([false,true].map(phone=>scenario(name,phone)))
 }
 if(!names.length)for(const [width,height] of [[320,640],[430,932],[844,390],[1280,720]])await scenario('normal',width<900,{width,height})
}finally{
 writeFileSync(new URL(live?'game.json':prototype?'prototype.json':'counts.json',here),JSON.stringify(evidence,null,1))
 await browser.close()
 host.close()
}
