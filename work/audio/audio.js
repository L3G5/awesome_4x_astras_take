import { compose, tempos } from './score.js'
import { createMixer } from './voices.js'
import { effectPlayer } from './effects.js'

const bounded = (n, fallback, min = 0) => Number.isFinite(n) ? Math.max(min, Math.min(1, n)) : fallback
let ctx, mixer, effects, clock
let scene = 'silent', music = .5, sfx = .65
let cursor, pageAway = false, failed = false, suspending = false
const resumeAt = {title:0, map:0}
const asleep = () => pageAway || globalThis.document?.hidden || (!music && !sfx)
const ready = () => ctx?.state === 'running' && !asleep() && !failed

function stopClock() {
  if (clock != null) clearInterval(clock)
  clock = undefined
}

function silence() {
  stopClock()
  failed = true
  ctx?.close?.()?.catch?.(() => {})
}

// A small lookahead keeps notes on the hardware clock between animation frames.
// Late background work is dropped rather than played as a burst on the next frame.
function tick() {
  try {
    if (!ready() || !music || scene === 'silent' || cursor?.done) return stopClock()
    const now = ctx.currentTime
    const beat = 60 / tempos[scene]
    const width = beat * 4
    cursor ??= {start:now + .045, bar:resumeAt[scene] ?? 0}
    while (cursor.start < now + .29) {
      if (now > cursor.start + width) {
        const missed = Math.floor((now - cursor.start) / width)
        cursor = {bar:cursor.bar + missed, start:cursor.start + width * missed}
      }
      if (!cursor.notes) {
        cursor.notes = compose(scene, cursor.bar)
        if (!cursor.notes) {
          cursor.done = true
          return stopClock()
        }
        if (Object.hasOwn(resumeAt, scene)) resumeAt[scene] = cursor.bar + 1
        cursor.index = 0
      }
      while (cursor.index < cursor.notes.length) {
        const event = cursor.notes[cursor.index]
        const at = cursor.start + event.at * beat
        if (at >= now + .29) return
        if (at > now - .095) mixer.note(event, Math.max(now + .003, at), beat, scene === 'battle')
        cursor.index++
      }
      cursor = {bar:cursor.bar + 1, start:cursor.start + width}
    }
  } catch {
    silence()
  }
}

function schedule() {
  if (!ready() || !music || scene === 'silent' || cursor?.done) return stopClock()
  if (clock == null) {
    clock = setInterval(tick, 100)
    tick()
  }
}

function refresh() {
  if (!ctx || failed) return
  if (asleep()) {
    stopClock()
    if (suspending || ctx.state === 'suspended') return
    suspending = true
    ctx.suspend().catch(() => {}).then(() => {
      suspending = false
      // A rapid unmute can arrive before the device finishes suspending.
      if (!asleep() && ctx.state === 'suspended') refresh()
    })
  } else {
    // The browser can require another trusted gesture after an interruption.
    if (ctx.state !== 'running') ctx.resume().then(schedule).catch(() => {})
    schedule()
  }
}

// Call from a trusted gesture. Scene selection and volume changes alone do
// not allocate an audio device, even on platforms without autoplay blocking.
function unlock() {
  if (failed || asleep()) return
  if (!ctx) {
    const Device = globalThis.AudioContext || globalThis.webkitAudioContext
    if (!Device || globalThis.navigator?.userActivation?.hasBeenActive === false) return
    try {
      ctx = new Device()
      mixer = createMixer(ctx)
      mixer.volume(music, sfx)
      effects = effectPlayer(mixer)
      ctx.onstatechange = () => asleep() && ctx.state === 'running' ? refresh() : schedule()
      globalThis.document?.addEventListener('visibilitychange', refresh)
      globalThis.addEventListener?.('pagehide', () => { pageAway = true; refresh() })
      globalThis.addEventListener?.('pageshow', () => { pageAway = false; refresh() })
    } catch {
      return silence()
    }
  }
  if (ctx.state !== 'running') refresh()
  else schedule()
}

function setScene(next) {
  if (next === scene || (next !== 'silent' && !Object.hasOwn(tempos, next))) return
  scene = next
  cursor = undefined
  if (!mixer || failed) return
  stopClock()
  mixer.fadeMusic(next === 'silent' ? .19 : next === 'battle' ? .34 : .85)
  schedule()
}

function volume(m, e) {
  const nextMusic = bounded(m, music)
  const nextFX = bounded(e, sfx)
  if (nextMusic === music && nextFX === sfx) return
  music = nextMusic
  sfx = nextFX
  if (!mixer || failed) return
  mixer.volume(music, sfx)
  if (!music) {
    cursor = undefined
    mixer.fadeMusic(.05)
  }
  refresh()
}

function play(id, options) {
  if (!ready() || !sfx) return
  const pan = bounded(options?.pan, 0, -1)
  const level = bounded(options?.level, 1)
  try { effects(id, ctx.currentTime, pan, level) } catch { silence() }
}

export const sound = {unlock, scene:setScene, get current(){return scene}, play, volume}
