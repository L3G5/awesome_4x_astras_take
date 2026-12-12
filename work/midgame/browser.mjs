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
const scenarios=['pressure','races','fleet','spread','relations','lost','epilogue','intercept','delegated','funding','peace','counter','promise']
const source={counter:'peace',delegated:'intercept'}
const screens={portrait:[390,844],desktop:[1366,768],landscape:[844,390]}
const selected=process.argv.slice(2)
const reports=[]
async function play(screen,scenario) {
  const [width,height]=screens[screen], mobile=screen!=='desktop'
  const page=await browser.newPage({viewport:{width,height},isMobile:mobile,hasTouch:mobile})
  page.setDefaultTimeout(3500)
  const name=screen+'-'+scenario
  const save=file('.cache/'+(source[scenario]||scenario)+'.json')
  const state=JSON.parse(await readFile(save))
  const log={screen,scenario,seed:state.seed,turn:state.turn}
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  const active=act=>page.locator(`:is(dialog[open], body:not(:has(dialog[open]))) button[data-act="${act}"]:visible`).first()
  const snapshot=async (label,delay=120)=>{
    await page.waitForTimeout(delay)
    await page.screenshot({path:file('.cache/'+name+'-'+label+'.jpg'),quality:86})
  }
  let clicks=0
  const press=async act=>{
    const button=typeof act==='string'?active(act):act
    await (mobile?button.tap():button.click())
    clicks++
  }
  const shown = async (outer,selector)=>page.locator(outer).evaluate((el,selector)=>{
    const bounds=el.getBoundingClientRect()
    const rows=Array.from(el.querySelectorAll(selector))
    const visible=rows.filter(n=>{
      const r=n.getBoundingClientRect()
      return r.width>0 && r.height>0 && r.x>=bounds.x-1 && r.y>=bounds.y-1 && r.right<=bounds.right+1 && r.bottom<=bounds.bottom+1
    })
    return [visible.length,rows.length]
  },selector)
  const close=()=>press('close-panel')
  const balances=()=>page.locator('.resources b').allTextContents()
  const dialog=page.locator('dialog[open] .panel-content')
  try {
    await page.route('**/*',route=>{
      const path=new URL(route.request().url()).pathname
      const body=content.get(path)
      return body ? route.fulfill({body,contentType:types[extname(path)]}) : route.abort()
    })
    await page.goto('http://localhost/index.html')
    await page.evaluate(()=>document.fonts.ready)
    if(scenario==='delegated') {
      await press('settings')
      await press(page.locator('[data-pref=autoMinor]'))
      await close()
    }
    const chooser=page.waitForEvent('filechooser')
    await press('import')
    await (await chooser).setFiles(save)
    await press('import-confirm')
    await page.locator('.directive').waitFor({state:'attached'})
    await snapshot('start',320)
    log.directive=await page.locator('.directive b').innerText()
    log.dock=await shown('.dock-items','.fleet-card')
    if (scenario==='promise') {
      const {world}=JSON.parse(await readFile(file('.cache/current.json'))).checkpoints.promise
      await press('rank')
      await snapshot('admiral')
      await press('voyage')
      await snapshot('active')
      log.links=await dialog.locator('button').evaluateAll(nodes=>nodes.map(n=>n.innerText))
      if (await active('colonies/yard').count()) {
        await press('colonies/yard')
        assert.equal(await page.locator('#compare').inputValue(),'yard')
        await snapshot('shortcut')
      } else {
        await close()
        await press('colonies')
      }
      await press('build/'+world)
      const yard=active('commission/'+world+'/yard')
      log.yard=await yard.innerText()
      await yard.scrollIntoViewIfNeeded()
      await snapshot('build')
      await press(yard)
      if(await dialog.count()) await close()
      for(let turn=0;turn<Number(log.yard.match(/(\d+) turns?/)[1]);turn++) await press('end-turn')
      await snapshot('ready')
      if(!await active('voyage').count()) await press('rank')
      await press('voyage')
      await snapshot('eligible')
      const first=dialog.locator('button[data-act^="appoint/"]').first()
      log.appointment=await first.innerText()
      await press(first)
      await snapshot('appointed')
      log.event=await dialog.locator('.service-events').allTextContents()
    } else if (scenario==='peace'||scenario==='counter') {
      // Start both trials from the exact same moment. Only the first order changes.
      if (scenario==='peace') {
        await press('diplomacy')
        await press('diplomacy/3')
        await snapshot('terms')
        log.terms=await dialog.innerText()
        await press('deal/3/peace')
        await snapshot('signed')
        await close()
      } else {
        await press('victory')
        await snapshot('sites')
        await press('goto/2')
        await snapshot('target',480)
        await press('jump/1/2')
        await snapshot('preview')
        await press('simulate')
        await snapshot('report')
        log.report=await page.locator('#panel-title').innerText()
        await press('after')
      }
      log.outcomes=[]
      for (let t=state.turn+1;t<=22;t++) {
        await press('end-turn')
        while(await active('simulate').count()) {
          await press('simulate')
          await press('after')
        }
        const over=await page.locator('dialog .win-paths').count()
        if (!over) await press('victory')
        const line=over?await page.locator('dialog .lead').innerText():await dialog.innerText()
        log.outcomes.push({turn:t,line})
        if(t===19 || t===22 || over) await snapshot('turn-'+t)
        if(over) break
        await close()
      }
    } else if(scenario==='pressure') {
      const starting=await balances()
      if(await active('colonies/beacon').count()) {
        await press('colonies/beacon')
        assert.equal(await page.locator('#compare').inputValue(),'beacon')
        await snapshot('shortcut')
        await close()
      }
      await press('colonies')
      log.colonyRows=await shown('.panel-content','.registry-row')
      await snapshot('holdings')
      const compare=page.locator('#compare')
      if(await compare.count()) {
        await compare.selectOption('beacon')
        await snapshot('times')
        log.comparison=await dialog.locator('.site-key').innerText()
        log.fastest=await dialog.locator('[data-site]').first().innerText()
        const best=dialog.locator('[data-site] [data-act^="build/"]').first()
        const site=(await best.getAttribute('data-act')).split('/')[1]
        await press(best)
        await snapshot('recommended')
        log.highlightVisible=await shown('.panel-content','.recommended')
        await press('commission/'+site+'/beacon')
        await snapshot('committed')
        assert.equal(await compare.inputValue(),'beacon')
        assert.notDeepEqual(await balances(),starting)
        await close()
        await press('undo')
        assert.deepEqual(await balances(),starting)
        await press('colonies')
      }
      const holdings=await dialog.locator('[data-act^="build/"]').evaluateAll(nodes=>nodes.map(n=>n.dataset.act))
      log.builds=[]
      const start=clicks-1
      for (const [i,button] of holdings.entries()) {
        if (i && !await dialog.count()) await press('colonies')
        await press(button)
        const opt=active('commission/'+button.split('/')[1]+'/beacon')
        const label=await page.locator('#panel-title').innerText()
        log.builds.push([label,(await opt.innerText()).match(/\d+ turns?/)?.[0],await opt.isEnabled()])
        if(i===0) await snapshot('building')
        if(i<holdings.length-1) await close()
      }
      log.unfilteredClicks=clicks-start
      await close()
      if(await dialog.count()) await close()
      await press('victory')
      await snapshot('standing')
      await close()
      await press('log')
      await snapshot('dispatches')
    } else if(scenario==='fleet'||scenario==='spread') {
      await press('fleets')
      log.rosterRows=await shown('.panel-content','.registry-row')
      await snapshot('roster')
      const route=state.fleets.filter(f=>f.owner===0&&f.destination!==null).at(-1)
      assert(route)
      log.route=[route.name,state.worlds[route.at].name,state.worlds[route.destination].name]
      const row=dialog.locator(`.registry-row:has(button[data-act="fleet/${route.id}"])`)
      log.row=await row.innerText()
      await press('fleet/'+route.id)
      await snapshot('selected',460)
      log.mobile=await page.locator('.mobile-brief').innerText()
      if(await active('expand').count() && screen==='portrait') {
        await press('expand')
        await snapshot('detail')
        await press('expand')
      }
      const jump='jump/'+route.id+'/'+route.destination
      if(await active(jump).count() && await active(jump).isEnabled()) {
        await press(jump)
        await snapshot('next',450)
      } else if (scenario==='spread' && await active('diplomacy/2').count()) {
        await press('diplomacy/2')
        await snapshot('border')
        await press('deal/2/trade')
        await close()
        assert(await active(jump).isEnabled())
        await press(jump)
        await snapshot('arrived',540)
        assert.equal(await page.locator('.fleet-card.active small').innerText(),log.route[2])
      }
    } else if(scenario==='races'||scenario==='relations') {
      await press('victory')
      log.rankingRows=await shown('.panel-content','.ranking-row')
      await snapshot('standings')
      const beacon=state.worlds.find(w=>w.owner===3 && w.buildings.includes('beacon'))
      await press('goto/'+beacon.id)
      await snapshot('focus',520)
      await press('diplomacy')
      await snapshot('default-contact')
      await press('diplomacy/3')
      await snapshot('partner')
      log.partner=await dialog.innerText()
      if(scenario==='races' && await active('deal/3/endTrade').isEnabled()) {
        await press('deal/3/endTrade')
        await snapshot('cancelled')
        log.canDeclare=await active('deal/3/war').isEnabled()
        await close()
        await press('undo')
        await press('end-turn')
        await snapshot('verdict')
      }
    } else if(scenario==='lost') {
      await press('rank')
      await snapshot('admiral')
      await press('voyage')
      await snapshot('voyage')
      log.voyage=await dialog.innerText()
    } else if(scenario==='epilogue') {
      await press('log')
      await press('log/battles')
      await snapshot('battles')
      await close()
      await press('record/0')
      await snapshot('record')
    } else if(scenario==='intercept'||scenario==='delegated') {
      let fights=0
      if (scenario==='delegated') {
        const title=await page.locator('#panel-title').innerText()
        await page.reload()
        await press('continue')
        assert.equal(await page.locator('#panel-title').innerText(),title)
      }
      while (await active('simulate').count() && fights<8) {
        await press('simulate')
        await snapshot('report-'+fights)
        await press('after')
        fights++
      }
      log.fights=fights
      await snapshot('resumed')
      log.logMarked=await page.locator('[data-act=log].marked').count()
      log.toast=await page.locator('#toast').innerText()
      if (scenario==='delegated') {
        assert.equal(log.logMarked,1)
        assert(log.toast.includes('Sundrift') && log.toast.includes('Lumen'))
      }
      await press('log')
      await snapshot('losses')
      log.history=await dialog.locator('.dispatch').allTextContents().then(rows=>rows.slice(0,6))
      if (scenario==='delegated') {
        assert(log.history.some(n=>n.includes('Sundrift')))
        await close()
        await page.reload()
        await press('continue')
        await page.locator('.directive').waitFor()
        assert.equal(await active('log/battles').count(),0)
      }
    } else if(scenario==='funding') {
      await press('victory')
      await snapshot('standings')
      await close()
      await press('end-turn')
      await snapshot('result')
    }
    assert.deepEqual(errors,[])
    await writeFile(file('.cache/'+name+'.json'),JSON.stringify(log,null,2))
    reports.push(log)
    const {mobile:brief,partner,row,voyage,outcomes,terms,...summary}=log
    console.log(JSON.stringify(summary))
  } catch(e) {
    console.error(name,e.message,errors)
    await snapshot('error')
    process.exitCode=1
  } finally {
    await page.close()
  }
}
try {
  console.log('App',version,'Chromium',browser.version())
  for(const screen of Object.keys(screens)) {
    if(selected.some(k=>k in screens) && !selected.includes(screen)) continue
    for(const scenario of scenarios) {
      if(selected.some(k=>scenarios.includes(k)) && !selected.includes(scenario)) continue
      await play(screen,scenario)
    }
    await writeFile(file('.cache/'+screen+'.json'),JSON.stringify(reports.filter(l=>l.screen===screen),null,2))
  }
} finally {
  await browser.close()
}
