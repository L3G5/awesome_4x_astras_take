import {chromium} from '@playwright/test'
import {build} from 'vite'
import {readFile, readdir, writeFile} from 'node:fs/promises'
import {join, resolve, extname} from 'node:path'
import {fileURLToPath} from 'node:url'
import assert from 'node:assert/strict'

const file = name=>fileURLToPath(new URL(name,import.meta.url))
const root = file('../../')
const version = JSON.parse(await readFile(join(root,'package.json'))).version
const result = await build({
  root,configFile:false,base:'./',logLevel:'error',cacheDir:file('.cache/vite'),
  define:{__VERSION__:JSON.stringify(version)},
  build:{target:'es2022',assetsInlineLimit:0,write:false},
})
// Serve a private build in memory, keeping browser trials independent of dev-server reloads.
const content = new Map(result.output.map(e=>['/'+e.fileName,e.type==='asset'?e.source:e.code]))
for(const key of await readdir(join(root,'public'),{recursive:true,withFileTypes:true})) {
  if(!key.isFile()) continue
  const path=join(key.parentPath,key.name)
  content.set(path.slice(join(root,'public').length),await readFile(path))
}
const types={'.wasm':'application/wasm','.js':'text/javascript','.html':'text/html','.css':'text/css',
  '.webp':'image/webp','.svg':'image/svg+xml','.woff2':'font/woff2'}
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH}).catch(async error=>{
  if(process.env.CHROMIUM_PATH || !error.message.includes("Executable doesn't exist")) throw error
  const cache=resolve(chromium.executablePath(),'../../..')
  const shell=(await readdir(cache)).find(n=>n.startsWith('chromium_headless_shell-'))
  if(!shell) throw error
  return chromium.launch({executablePath:join(cache,shell,'chrome-headless-shell-linux64','chrome-headless-shell')})
})
const observations={version}
async function browse(name,run) {
  const page=await browser.newPage({viewport:{width:1366,height:768},reducedMotion:'reduce'})
  page.setDefaultTimeout(3500)
  const errors=[]
  page.on('pageerror',err=>errors.push(err.message))
  const button=act=>page.locator(`:is(dialog[open], body:not(:has(dialog[open]))) button[data-act="${act}"]:visible`).first()
  const click=act=>button(act).click()
  const log=observations[name]={}
  const shot=async label=>{
    await page.waitForTimeout(180)
    await page.screenshot({path:file('.cache/'+name+'-'+label+'.jpg'),quality:86})
    log[label]=await page.locator('dialog[open]').count()?await page.locator('dialog[open]').innerText():await page.locator('body').innerText()
  }
  const load=async save=>{
    const chooser=page.waitForEvent('filechooser')
    await click('import')
    await (await chooser).setFiles(file('.cache/'+save+'.json'))
    await click('import-confirm')
    await page.locator('#empire-dock').waitFor({state:'attached'})
  }
  try {
    await page.route('**/*',route=>{
      const path=new URL(route.request().url()).pathname
      const body=content.get(path)
      return body ? route.fulfill({body,contentType:types[extname(path)]}) : route.abort()
    })
    await page.goto('http://localhost/index.html')
    await page.evaluate(()=>document.fonts.ready)
    await run({page,load,click,shot,log})
    assert.deepEqual(errors,[])
  } catch(error) {
    await shot('interrupted')
    throw error
  } finally {
    await writeFile(file('.cache/screens.json'),JSON.stringify(observations,null,2)+'\n')
    await page.close()
  }
}
try {
  await browse('opening',async({page,click,shot,log})=>{
    await shot('title')
    await click('new')
    await shot('setup')
    log.seed=await page.locator('#galaxy-seed').inputValue()
    await click('leader/1')
    await click('start')
    await shot('map')
    await click('research')
    await click('study/physics')
    await click('fleet/2')
    await page.locator('button[data-world="1"]').click()
    await click('jump/2/1')
    await click('settle/2')
    await click('settle-as/2/learning')
    await shot('charter')
    await click('end-turn')
    await shot('turn2')
  })
  await browse('finish',async({page,click,load,shot,log})=>{
    await load('coast')
    await shot('race')
    for(let i=0;i<4;i++) await click('end-turn')
    await shot('win')
    await click('title')
    await shot('title')
    await click('new')
    log.seed=await page.locator('#galaxy-seed').inputValue()
    log.difficulty=await page.locator('#difficulty').inputValue()
    await shot('setup')
  })
  for(const name of ['old','dominion','tie','near']) {
    await browse(name,async({load,shot,log,page,click})=>{
      await load(name)
      await shot('end')
      log.actions=await page.locator('dialog[open] button').evaluateAll(nodes=>nodes.map(n=>n.dataset.act))
      await click('title')
      await click('new')
      log.seed=await page.locator('#galaxy-seed').inputValue()
    })
  }
  for(const name of ['nearBefore','beforeDominion']) {
    await browse(name,async({load,shot,click})=>{
      await load(name)
      await shot('start')
      await click('victory')
      await shot('paths')
    })
  }
  for(const intervene of [false,true]) {
    await browse(intervene?'counter':'wait',async({load,shot,click,page,log})=>{
      await load('win-voyage-3')
      await shot('turn17')
      if(intervene) {
        await click('diplomacy')
        await click('diplomacy/1')
        await click('deal/1/endTrade')
        await click('close-panel')
        await click('end-turn')
        await click('diplomacy')
        await click('diplomacy/1')
        await click('deal/1/war')
        await click('declare/1')
        await click('fleet/1')
        await click('zoom-fit')
        await page.waitForTimeout(400)
        await page.locator('button[data-world="14"]').click()
        await shot('route')
        await click('jump/1/14')
        await click('jump/1/14')
        await shot('kharos')
        await click('simulate')
        await shot('result')
        await click('after')
      }
      for(let i=0;i<3;i++) await click('end-turn')
      await shot('ending')
      assert.match(log.ending,intervene?/Concord achieved Alignment on turn 21/:/Veyr Consortium achieved Dominion on turn 19/)
    })
  }
} finally { await browser.close() }
