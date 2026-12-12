import { chromium } from 'playwright'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'

const ids = 'click hover open close error select confirm turn jump survey build research reward warning alert deploy order ability shot hit destroy capture win lose'.split(' ')
const origin = 'http://127.0.0.1:48321'
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH})
const errors = []
const report = {browser:browser.version()}
try {
  const page = await browser.newPage()
  page.on('pageerror', e => errors.push(e.message))
  await page.route('**/*', route => {
    const path = new URL(route.request().url()).pathname.slice(1)
    if (!path) return route.fulfill({contentType:'text/html', body:`<button>Begin</button>
      <script type="module">
        import {sound} from './audio.js'
        window.sound = sound
        sound.scene('title')
        sound.play('turn')
        document.querySelector('button').onclick = () => {
          const start = performance.now()
          sound.unlock()
          window.cost = performance.now() - start
        }
      </script>`})
    if (!['audio.js','voices.js','score.js','effects.js'].includes(path)) return route.abort()
    return route.fulfill({contentType:'text/javascript', body:readFileSync(new URL(path, import.meta.url))})
  })
  await page.addInitScript(() => {
    window.counts = {contexts:0, created:0, active:0, maximum:0}
    const Native = window.AudioContext
    window.AudioContext = class extends Native {
      constructor() {
        super()
        counts.contexts++
        window.device = this
      }
    }
    for (const C of [OscillatorNode, AudioBufferSourceNode]) {
      const start = C.prototype.start
      C.prototype.start = function(...args) {
        if (this.context === window.device) {
          counts.created++
          counts.maximum = Math.max(++counts.active, counts.maximum)
          this.addEventListener('ended', () => counts.active--, {once:true})
        }
        return start.apply(this, args)
      }
    }
    window.hiddenTab = hidden => {
      Object.defineProperty(document, 'hidden', {configurable:true, value:hidden})
      document.dispatchEvent(new Event('visibilitychange'))
    }
  })
  await page.goto(origin)
  await page.waitForFunction(() => window.sound)
  assert.equal(await page.evaluate(() => counts.contexts), 0)
  await page.click('button')
  await page.waitForFunction(() => device.state === 'running' && counts.active > 0)
  report.setupMs = +(await page.evaluate(() => cost)).toFixed(2)
  report.sampleRate = await page.evaluate(() => device.sampleRate)
  await page.evaluate(() => {
    for (let i = 0; i < 60; i++) {sound.unlock(); sound.scene('title')}
    sound.play('not-a-cue')
    sound.play('hover',{level:0})
    sound.play('click',{pan:-1,level:1})
    hiddenTab(true)
  })
  await page.waitForFunction(() => device.state === 'suspended')
  const frozen = await page.evaluate(() => device.currentTime)
  await page.waitForTimeout(260)
  assert.equal(await page.evaluate(() => device.currentTime), frozen)
  await page.evaluate(() => hiddenTab(false))
  await page.waitForFunction(() => device.state === 'running')
  await page.evaluate(() => sound.volume(0,0))
  await page.waitForFunction(() => device.state === 'suspended')
  await page.evaluate(() => {
    sound.volume(.5,.65)
    sound.scene('map')
  })
  await page.waitForFunction(() => device.state === 'running')
  await page.waitForTimeout(500)
  const resumed = await page.evaluate(() => {
    sound.volume(0,0)
    sound.volume(.5,.65)
    hiddenTab(true)
    hiddenTab(false)
    return device.currentTime
  })
  await page.waitForFunction(t => device.state === 'running' && device.currentTime > t + .2, resumed)

  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Performance.enable')
  const taskSeconds = async () => (await cdp.send('Performance.getMetrics')).metrics.find(m => m.name === 'TaskDuration').value
  const before = await taskSeconds()
  const stress = await page.evaluate(() => new Promise(resolve => {
    sound.scene('battle')
    const start = performance.now()
    let requests = 0
    const timer = setInterval(() => {
      for (let i = 0; i < 75; i++) {
        sound.play('shot',{pan:-.9})
        sound.play('hit',{pan:.65})
        sound.play('destroy')
        requests += 3
      }
      sound.play('order')
      requests++
      const ms = performance.now() - start
      if (ms > 3600) {
        clearInterval(timer)
        resolve({ms, requests, ...counts, state:device.state})
      }
    },16)
  }))
  report.live = {...stress, mainThreadTaskPct:+(100000 * (await taskSeconds() - before) / stress.ms).toFixed(2)}
  assert.equal(stress.contexts,1)
  assert.equal(stress.state,'running')
  assert(stress.maximum <= 36)
  assert(stress.created < 600)
  await page.evaluate(() => {
    for (const key of ['victory','defeat','battle','map','silent']) sound.scene(key)
    sound.volume(.5,0)
  })
  await page.waitForTimeout(1300)
  assert.equal(await page.evaluate(() => counts.active), 0)
  await page.evaluate(async () => {
    sound.volume(0,0)
    for (const mode of ['absent','denied']) {
      window.AudioContext = mode === 'absent' ? undefined : class { constructor() {throw Error('device denied')} }
      const mod = await import('./audio.js?' + mode)
      mod.sound.scene('map')
      mod.sound.unlock()
      mod.sound.play('click')
      mod.sound.volume(.2,0)
      mod.sound.scene('battle')
    }
  })
  const preview = process.env.AUDIO_PREVIEW
  if (preview) await page.exposeFunction('audition', pcm => {
    const wav = Buffer.alloc(44 + 2 * pcm.length)
    wav.write('RIFF',0)
    wav.writeUInt32LE(wav.length - 8,4)
    wav.write('WAVEfmt ',8)
    wav.writeUInt32LE(16,16)
    wav.writeUInt16LE(1,20)
    wav.writeUInt16LE(1,22)
    wav.writeUInt32LE(24000,24)
    wav.writeUInt32LE(48000,28)
    wav.writeUInt16LE(2,32)
    wav.writeUInt16LE(16,34)
    wav.write('data',36)
    wav.writeUInt32LE(wav.length - 44,40)
    pcm.forEach((value, i) => wav.writeInt16LE(value, 44 + i * 2))
    process.stdout.write(wav)
  })
  report.mix = await page.evaluate(async ({ids,preview}) => {
    const {createMixer} = await import('./voices.js')
    const {compose, tempos} = await import('./score.js')
    const {effectPlayer} = await import('./effects.js')
    const rate = 24000
    const db = amplitude => +(20 * Math.log10(Math.max(1e-9, amplitude))).toFixed(2)
    function measure(buffer, from, to) {
      const l = buffer.getChannelData(0), r = buffer.getChannelData(1)
      let peak = 0, energy = 0, stereo = 0
      const begin = Math.floor(from * rate), end = Math.min(l.length, Math.floor(to * rate))
      for (let i = begin; i < end; i++) {
        peak = Math.max(peak, Math.abs(l[i]), Math.abs(r[i]))
        energy += (l[i] ** 2 + r[i] ** 2) / 2
        stereo += Math.abs(l[i] - r[i])
      }
      return {peak:db(peak), rms:db(Math.sqrt(energy / (end - begin))), stereo:stereo > .1}
    }
    async function render(scene, bars, combat = false) {
      const fx = scene === 'effects'
      const beat = fx ? 0 : 60 / tempos[scene]
      const length = fx ? ids.length * 2.5 : bars * beat * 4
      const ctx = new OfflineAudioContext(2, Math.ceil((length + 1) * rate), rate)
      const mixer = createMixer(ctx)
      mixer.volume(1,1)
      const play = effectPlayer(mixer)
      const queue = []
      if (fx) {
        ids.forEach((id, i) => queue.push({time:i * 2.5 + .1, id, pan: i % 2 ? .8 : -.8}))
      } else {
        for (let bar = 0; bar < bars; bar++) {
          for (const note of compose(scene,bar) || []) queue.push({time:(bar * 4 + note.at) * beat, note})
        }
      }
      if (combat) {
        for (let time = .1; time < length; time += .04) {
          for (const id of ['shot','hit','destroy','order']) queue.push({time,id,pan:.6*Math.sin(time)})
        }
      }
      queue.sort((a,b) => a.time - b.time)
      let i = 0
      function enqueue(until) {
        while (i < queue.length && queue[i].time < until) {
          const {time,note,id,pan} = queue[i++]
          if (note) mixer.note(note,time,beat,scene === 'battle')
          else play(id,time,pan,1)
        }
      }
      const steps = []
      for (let t = .25; t < length; t += .25) {
        steps.push(ctx.suspend(t).then(() => {
          enqueue(t + .34)
          return ctx.resume()
        }))
      }
      enqueue(.34)
      const data = await ctx.startRendering()
      await Promise.all(steps)
      const mix = measure(data,0,length)
      if (fx) mix.cues = Object.fromEntries(ids.map((id,i) => [id,measure(data,i * 2.5,(i+1) * 2.5).peak]))
      if ((combat ? 'combat' : scene) === preview) {
        const left = data.getChannelData(0), right = data.getChannelData(1)
        const pcm = Array.from(left.subarray(0,rate * 12), (x,i) => Math.round((x + right[i]) * 16383))
        await window.audition(pcm)
      }
      return mix
    }
    return {title:await render('title',16),map:await render('map',16),
      battle:await render('battle',16), combat:await render('battle',8,true),
      victory:await render('victory',5),defeat:await render('defeat',5), effects:await render('effects')}
  }, {ids,preview})
  if (!preview) console.log(JSON.stringify(report,null,2))
  for (const mix of Object.values(report.mix)) {
    assert(mix.peak < -.2 && mix.peak > -40 && mix.stereo)
    assert(mix.rms > -56)
  }
  for (const peak of Object.values(report.mix.effects.cues)) assert(peak > -46)
  assert.deepEqual(errors,[])
} finally {
  await browser.close()
}
