// Exercise the running game through ordinary visible controls. No save injection.
import { chromium } from '@playwright/test'
import assert from 'node:assert/strict'
import { mkdir, readdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { playBeacons } from './beacons.mjs'

const output = join(tmpdir(), 'galaxy-review')
await mkdir(output, {recursive:true})
const screens = {
  desktop: [1440, 900], laptop:[1280,720],
  portrait:[390,844], landscape:[844,390], compact:[320,568], small:[667,375]
}
const detour = process.argv.includes('--detour')
const beacons = process.argv.includes('--beacons')
const level = process.argv.includes('--standard') ? 'standard' : 'calm'
const story = process.argv.includes('--story')
const survey = process.argv.includes('--survey') || story
const selected = process.argv.slice(2).filter(name=>!name.startsWith('--'))
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH}).catch(async error => {
  if (process.env.CHROMIUM_PATH || !error.message.includes("Executable doesn't exist")) throw error
  const cache = resolve(chromium.executablePath(), '../../..')
  const installed = (await readdir(cache)).find(d => d.startsWith('chromium_headless_shell-'))
  if (!installed) throw error
  return chromium.launch({executablePath:join(cache,installed,'chrome-headless-shell-linux64','chrome-headless-shell')})
})
console.log('Chromium', browser.version())
try {
  for (const [name,[width,height]] of Object.entries(screens)) {
    if (selected.length && !selected.includes(name)) continue
    const mobile = width <= 860
    const page = await browser.newPage({viewport:{width,height},isMobile:mobile,hasTouch:mobile})
    page.setDefaultTimeout(3000)
    page.on('pageerror', e => { console.error(name,e.message); process.exitCode=1 })
    const locate = act => page.locator(`:is(dialog[open], body:not(:has(dialog[open]))) button[data-act="${act}"]:visible`).first()
    let last
    const press = async target => {
      last = String(target)
      const el = typeof target === 'string' ? locate(target) : target
      if (mobile) await el.tap()
      else await el.click()
    }
    const snap = async label => {
      await page.waitForTimeout(label === 'title' ? 980 : 210)
      const stamp = beacons ? name+'-'+level : name
      await page.screenshot({path:join(output,stamp+'-'+label+'.png')})
    }
    const boardPoint = async (x,y)=>{
      const board = await page.locator('#battle-board').boundingBox()
      const p = [board.x+board.width*x, board.y+board.height*y]
      if (mobile) await page.touchscreen.tap(...p)
      else await page.mouse.click(...p)
    }
    const orders = () => page.locator('.unit-card').evaluateAll(nodes=>nodes.map(n=>n.dataset.order))
    const mapStatus = async label=>{
      const status = await page.evaluate(()=>({
        turn:document.querySelector('.turn-button small')?.innerText,
        orders:document.querySelector('.resources button:last-child b')?.innerText,
        undo:!document.querySelector('[data-act="undo"]')?.disabled,
        fleet:document.querySelector('.fleet-card.active')?.innerText,
        prompt:document.querySelector('.mobile-brief')?.innerText,
        dialog:document.querySelector('#panel-title')?.innerText
      }))
      console.log(name,label,status)
    }
    const system = id=>page.locator('.world-node[data-world="'+id+'"]')
    const pan = async (distanceX,distanceY) => {
      const box=await page.locator('.sky').boundingBox()
      const points=Array.from({length:11},(_,i)=>({
        x:box.x + box.width*(.68+distanceX*i/10),
        y:box.y + box.height*(.71+distanceY*i/10)
      }))
      if (mobile) {
        const cdp=await page.context().newCDPSession(page)
        const touch=(type,touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints})
        await touch('touchStart',points.slice(0,1))
        for(const point of points.slice(1)) await touch('touchMove',[point])
        await touch('touchEnd',[])
        await cdp.detach()
      } else {
        await page.mouse.move(points[0].x,points[0].y)
        await page.mouse.down()
        for(const {x,y} of points.slice(1)) await page.mouse.move(x,y)
        await page.mouse.up()
      }
    }
    try {
      await page.goto('http://127.0.0.1:5181/')
      await page.evaluate(() => document.fonts.ready)
      await snap('title')
      await press('new')
      if (beacons) {
        await press('leader/1')
        await page.locator('#difficulty').selectOption(level)
      }
      await snap('setup')
      await press('start')
      await locate('prospects').waitFor()
      await snap('map')
      console.log(name,await page.locator('.world-node:visible').evaluateAll(nodes=>nodes.map(n=>{
        const r=n.getBoundingClientRect()
        const x=Math.round(r.x+r.width/2), y=Math.round(r.y+r.height/2)
        return [n.dataset.world, n.getAttribute('aria-label'),x,y,n.contains(document.elementFromPoint(x,y))]
      })))
      if (beacons) {
        await playBeacons({name:name+' '+level,level,page,press,snap,locate,system})
        continue
      }
      if (survey) {
        const target = story ? 27 : 25
        await press(page.locator('.fleet-card[data-act="fleet/3"]'))
        await pan(story?-.15:-.34,story?-.5:-.33)
        await snap('panned')
        await press(system(target))
        await snap('course')
        await press('jump/3/'+target)
        await snap('waypoint')
        await mapStatus('waypoint')
        await press('jump/3/'+target)
        await snap('survey')
        await mapStatus('survey')
        const signal=page.locator('button[data-act^="resolve/"]:enabled').first()
        if (story) await signal.waitFor()
        if(await signal.count()) {
          await press('close-panel')
          await snap('signal-deferred')
          await press('signal/'+target)
          await press(signal)
          await snap('investigated')
        }
        await press('diplomacy')
        await snap('contact')
        await press('close-panel')
        await press('zoom-fit')
        await page.waitForTimeout(510)
        await snap('overview')
        if(mobile) {
          await page.setViewportSize({width:height,height:width})
          await snap('rotated')
          await page.setViewportSize({width,height})
        }
        await press('home')
        await page.waitForTimeout(510)
        await press('prospects')
        await press('jump/2/2')
        await press('settle/2')
        await press('settle-as/2/industry')
        await press('end-turn')
        if (story) {
          // Follow research, promotions and intercepted battles until the verdict.
          let battles=0, turns=1
          const firstButton=prefix=>page.locator('button[data-act^="'+prefix+'/"]:enabled:visible').first()
          for (let step=0;step<100;step++) {
            if(await page.locator('.win-paths:visible').count()) break
            if(await locate('simulate').count()) {
              if (!battles) await snap('intercept')
              await press('simulate')
              if (!battles) await snap('delegated')
              battles++
              continue
            }
            if(await locate('after').count()) {
              await press('after')
              continue
            }
            if (await page.locator('.officer.marked').count()) {
              await press('rank')
              await press(firstButton('promote'))
            }
            if (await page.locator('.nav-item.marked[data-act="research"]').count()) {
              await press('research')
              await press(firstButton('study'))
            }
            if (turns===4 && await locate('tide').count()) {
              await press('tide')
              await snap('tide')
              await press('close-panel')
            }
            if ([3,9,19,29,38].includes(turns)) {
              await press('diplomacy')
              await snap('diplomacy-'+(turns+1))
              const trade=page.locator('button[data-act^="deal/"][data-act$="/trade"]:enabled:visible').first()
              if(await trade.count()) await press(trade)
              await press('close-panel')
              await press('zoom-fit')
              await page.waitForTimeout(500)
              await snap('turn-'+(turns+1))
              await press('victory')
              await snap('ranking-'+(turns+1))
              await press('close-panel')
            }
            await press('end-turn')
            turns++
          }
          await page.locator('.win-paths:visible').waitFor()
          await snap('verdict')
          console.log(name,turns,'turns',battles,'encounters',await page.locator('.lead').innerText())
          await page.reload()
          await press('continue')
          await page.locator('.win-paths:visible').waitFor()
          await snap('final-reload')
          continue
        }
        await press('fleets')
        await snap('registry')
        await press('manage/1')
        await snap('manage')
        await press('rename/1')
        await page.keyboard.type('Sails & Stars')
        await press('name/1/0')
        await snap('renamed')
        await press(page.locator('input[type="checkbox"]:visible').last())
        await press('detach/1')
        await snap('detached')
        await mapStatus('detached')
        await press('undo')
        await snap('rejoined')
        continue
      }
      if (detour) {
        await press('prospects')
        await press('jump/2/1')
        await press('end-turn')
        await press('prospects')
        await snap('reroute')
        await press('jump/2/2')
        await page.waitForTimeout(650)
        await snap('via')
        await mapStatus('via')
        await press('undo')
        await press('settle/2')
        await press('settle-as/2/industry')
        await press(system(3))
        await snap('direct')
        await mapStatus('before engagement')
        await press('jump/1/3')
        await snap('withdrawal')
        await press('withdraw')
        await snap('after-withdrawal')
        await mapStatus('after withdrawal')
        await press(system(3))
        await snap('spent')
        if (await locate('expand').count()) {
          await press('expand')
          await snap('expanded')
          await press('expand')
        }
        if (!mobile) {
          for(let i=0;i<45;i++){
            if (await page.locator('.nav-item[data-act="research"]:focus').count()) break
            await page.keyboard.press('Tab')
          }
          assert.equal(await page.locator('.nav-item[data-act="research"]:focus').count(),1)
          await snap('research-focused')
          const turn=await page.locator('.turn-button small').innerText()
          await page.keyboard.press('Space')
          await snap('space')
          await mapStatus('Space on Research')
          assert.equal(await page.locator('.turn-button small').innerText(),turn)
          assert.equal(await page.locator('#panel-title').innerText(),'Research')
        }
        continue
      }
      await press('prospects')
      await snap('prospects')
      await press('jump/2/1')
      await snap('arrived')
      await press('settle/2')
      await snap('settle')
      await press('settle-as/2/industry')
      await snap('settled')
      await press('research')
      await snap('research')
      await press('study/drive')
      await snap('study')
      await press('build/1')
      await snap('construction')
      await press('commission/1/lab')
      await snap('placed')
      await press('undo')
      await press('build/1')
      await press('commission/1/lab')
      await press('goto/3')
      await page.waitForTimeout(480)
      await snap('gate')
      await press('jump/1/3')
      await snap('encounter')
      await press('command-battle')
      await locate('pause').waitFor()
      await snap('deploy')
      const clock = await page.locator('#clock').innerText()
      await press('command/attackMove')
      await boardPoint(.5,.5)
      await snap('advance')
      const fleetCommand = await orders()
      await press('unit/3')
      await press('command/move')
      await boardPoint(.35,.50)
      await snap('scout')
      const override=await orders()
      console.log(name,'orders',fleetCommand,override)
      assert.deepEqual(fleetCommand,Array(4).fill('attackMove'))
      assert.deepEqual(override,['attackMove','attackMove','attackMove','move'])
      assert.equal(clock,await page.locator('#clock').innerText())
      await press('wing/all')
      await press('command/auto')
      await press('pause')
      await page.waitForTimeout(950)
      await press('pause')
      await snap('paused')
      await press('battle-menu')
      await press('delegate')
      await press('delegate-confirm')
      await locate('after').waitFor()
      await snap('report')
      console.log(name,'outcome',await page.locator('#panel-title').innerText(),await page.locator('.battle-summary').innerText())
      await press('after')
      await snap('return')
      await press('rank')
      await snap('admiral')
      if (await locate('promote/medic').count() && await locate('promote/medic').isEnabled()) await press('promote/medic')
      else await press('close-panel')
      await press('end-turn')
      await snap('turn2')
      await press('colonies')
      await snap('colonies')
      await press('close-panel')
      await press('log')
      await press('log/battles')
      await snap('archive')
      await press('record/0')
      await snap('record')
      await press('close-panel')
      await press('victory')
      await snap('victory')
      await press('close-panel')
      await press('end-turn')
      await snap('turn3')
      await press('end-turn')
      await snap('turn4')
      await page.reload()
      await press('continue')
      await locate('end-turn').waitFor()
      await snap('reload')
      console.log(name,'finished')
    } catch (error) {
      console.error(name,last,error.message)
      await snap('error')
      process.exitCode=1
    } finally {
      await page.close()
    }
  }
} finally {
  await browser.close()
}
