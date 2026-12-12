// Articulation, mixing and original sample synthesis. All buffers are built
// once, in memory. Recurrence avoids doing trigonometry for every sample.
const rate = 16000
const hz = key => 440 * 2 ** ((key - 69) / 12)
const tau = 2 * Math.PI

function partial(data, frequency, level, phase = 0, decay = 0) {
  const angle = tau * frequency / rate
  const damp = Math.exp(-decay / rate)
  const a = Math.cos(angle) * damp, b = Math.sin(angle) * damp
  let x = level * Math.cos(phase), y = level * Math.sin(phase)
  for (let i = 0; i < data.length; i++) {
    data[i] += y
    const newX = x * a - y * b
    y = x * b + y * a
    x = newX
  }
}

function instruments(ctx) {
  const buffer = (seconds, channels = 1) => ctx.createBuffer(channels, rate * seconds, rate)
  const bow = buffer(2.5, 2)
  for (let channel = 0; channel < 2; channel++) {
    const data = bow.getChannelData(channel)
    const side = channel ? 1 : -1
    // Each frequency occupies an exact number of cycles in the loop.
    partial(data, 220, .37)
    partial(data, 220 + side * .4, .16, .4)
    partial(data, 220 - side * .8, .11, 1.3)
    partial(data, 440 - side * .4, .13, .6)
    partial(data, 660 + side * 1.2, .095, 2.1)
    partial(data, 880 - side * .8, .055, 1.7)
    partial(data, 1100 + side * 2.4, .03, .3)
    partial(data, 1540 + side * 2, .019, 2.8)
    partial(data, 1760 - side * .8, .013, 4.3)
    partial(data, 1320 - side * 1.6, .023, 2.4)
    partial(data, 2200 - side * 3.6, .014, 3.1)
    partial(data, 2420 + side * 3.2, .011, .3)
  }
  const felt = buffer(4, 2)
  const wire = felt.getChannelData(0)
  // The attack has a short, bright transient. Higher partials of a struck
  // string are a little sharp and die away faster than the fundamental.
  partial(wire, 330, .54, 0, .83)
  partial(wire, 330.71, .17, 0, 1.34)
  partial(wire, 660.3, .23, .32, 2.24)
  partial(wire, 991.6, .12, 2.8, 3.8)
  partial(wire, 1323, .07, .14, 5.8)
  partial(wire, 1656.5, .045, 2.4, 11)
  partial(wire, 2313.4, .023, 1.7, 16)
  felt.getChannelData(1).set(wire)
  for (let channel = 0; channel < 2; channel++) {
    const data = felt.getChannelData(channel)
    const side = channel ? 1 : -1
    // Diffuse off-axis reflections without a continuous convolution stage.
    for (let i = 0; i < 4; i++) {
      const tail = data.subarray(720 + i * 849 + channel * 253)
      partial(tail, 330 + side * (i + .4) * .67, .058 - i * .009, .08, 1.4)
      partial(tail, 660 - side * (i + .6) * .85, .027, .04, 2.2)
    }
    for (let i = data.length - 800; i < data.length; i++) data[i] *= (data.length - i) / 800
  }

  const bass = buffer(1)
  const reed = bass.getChannelData(0)
  partial(reed, 110, .66)
  partial(reed, 220, .24, .41)
  partial(reed, 330, .105)
  partial(reed, 440, .034, .6)

  const noise = buffer(1.25), brush = buffer(1.25)
  const dust = noise.getChannelData(0), air = brush.getChannelData(0)
  let seed = 123614, fast = 0, mid = 0, slow = 0
  for (let i = 0; i < dust.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    const white = seed / 2147483648 - 1
    fast += .57 * (white - fast)
    mid += .16 * (fast - mid)
    slow += .022 * (mid - slow)
    dust[i] = (mid - slow) * 1.7
    air[i] = (fast - mid) * .86
  }
  const drum = buffer(1)
  const skin = drum.getChannelData(0)
  for (let i = 0; i < skin.length; i++) {
    const t = i / rate
    const phase = tau * (73.4 * t + 1.72 * (1 - Math.exp(-53 * t)))
    const shell = .51 * Math.sin(phase) + .24 * Math.sin(1.51 * phase)
    const strike = .13 * Math.sin(2.83 * phase) + .51 * dust[i] + .13 * air[i]
    skin[i] = shell * Math.exp(-5 * t) + strike * Math.exp(-26 * t)
  }
  return { bow, bass, felt, noise, brush, drum }
}

const parts = {
  // sample or oscillator, attack, peak gain, decay
  bow:   ['bow', .88, .13, false],
  bass:  ['bass', .29, .092, false],
  pulse: ['felt', .009, .159, true],
  felt:  ['felt', .012, .17, false],
  brush: ['brush', .006, .063, true],
  drum:  ['drum', .006, .206, false],
  bowing:['bow', .081, .123, false],
}

function bus(ctx, output) {
  const node = ctx.createGain()
  node.connect(output)
  node.gain.value = 0
  return node
}

export function createMixer(ctx) {
  const bank = instruments(ctx)
  const master = ctx.createGain()
  master.gain.value = .89
  master.connect(ctx.destination)
  const music = bus(ctx, master)
  const effects = bus(ctx, master)

  // Two dark, offset reflections give the score space. No feedback loop.
  for (const [seconds, amount, pan] of [[.23, .135, -.6], [.371, .098, .6]]) {
    const delay = ctx.createDelay(.5)
    delay.delayTime.value = seconds
    const reflection = ctx.createGain()
    reflection.gain.value = amount
    const filter = ctx.createBiquadFilter()
    filter.type = 'lowpass'
    filter.frequency.value = 1460
    filter.Q.value = -.8
    music.connect(delay)
    delay.connect(filter)
    filter.connect(reflection)
    if (ctx.createStereoPanner) {
      const stereo = ctx.createStereoPanner()
      stereo.pan.value = pan
      reflection.connect(stereo)
      stereo.connect(master)
    } else reflection.connect(master)
  }

  const score = new Set(), fx = new Set()
  let combatVoices = 0

  function voice({kind, from, to, at, length, peak, attack, pan, short, group}) {
    const musical = group === 'music'
    const combat = group === 'combat'
    const active = musical ? score : fx
    if (peak <= 0 || active.size >= (musical ? 22 : 14) || (combat && combatVoices >= 7)) return
    const sample = bank[kind]
    const src = sample ? ctx.createBufferSource() : ctx.createOscillator()
    if (sample) {
      src.buffer = sample
      src.loop = kind === 'bow' || kind === 'bass'
    } else src.type = kind
    const pitch = sample ? src.playbackRate : src.frequency
    pitch.setValueAtTime(from, at)
    if (to && from !== to) pitch.exponentialRampToValueAtTime(to, at + length * .78)

    const amp = ctx.createGain()
    const end = at + length
    const onset = Math.min(attack, length * .42)
    amp.gain.value = 0
    amp.gain.setValueAtTime(0, at)
    amp.gain.linearRampToValueAtTime(peak, at + onset)
    if (short) amp.gain.exponentialRampToValueAtTime(peak * .002, end - .002)
    else amp.gain.linearRampToValueAtTime(peak * .86, at + length * .69)
    amp.gain.linearRampToValueAtTime(0, end)
    src.connect(amp)
    const bus = musical ? music : effects
    let stereo
    if (pan && ctx.createStereoPanner) {
      stereo = ctx.createStereoPanner()
      stereo.pan.value = Math.min(1, Math.max(-1, pan))
      amp.connect(stereo)
      stereo.connect(bus)
    } else amp.connect(bus)

    const entry = {src, gain:amp.gain, at, end}
    active.add(entry)
    if (combat) combatVoices++
    src.onended = () => {
      src.onended = null
      if (!active.delete(entry)) return
      if (combat) combatVoices--
      src.disconnect()
      amp.disconnect()
      stereo?.disconnect()
    }
    src.start(at)
    src.stop(end)
  }

  function note(event, at, beat, battle) {
    const {instrument, note, length, level, pan} = event
    const [kind, attack, gain, short] = parts[instrument]
    const pitch = hz(note)
    const start = {bow:pitch/220, bass:pitch/110, felt:pitch/330, brush:.69, drum:pitch/73.4}[kind]
    voice({kind, from:start, at, length:length * beat, peak:level * gain,
      attack:battle ? attack * .42 : attack, pan, short, group:'music'})
  }

  // A departing cue may finish its release while the next one starts.
  function release(active, duration) {
    const now = ctx.currentTime
    for (const v of active) {
      if (v.fading || v.end <= now) continue
      v.fading = true
      const until = Math.min(v.end, now + duration)
      if (v.at > now) {
        v.src.stop(now)
        continue
      }
      if (v.gain.cancelAndHoldAtTime) v.gain.cancelAndHoldAtTime(now)
      else {
        const value = v.gain.value
        v.gain.cancelScheduledValues(now)
        v.gain.setValueAtTime(value, now)
      }
      v.gain.linearRampToValueAtTime(0, until)
      v.src.stop(until)
    }
  }

  return {
    note, effect:voice,
    fadeMusic:seconds => release(score, seconds),
    volume(m, e) {
      const t = ctx.currentTime
      music.gain.setTargetAtTime(m, t, .019)
      effects.gain.setTargetAtTime(e, t, .009)
      if (!e) release(fx, .025)
    },
  }
}
