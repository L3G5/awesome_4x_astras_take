# Broken Tide audio

All music and sound design are original. [The score](score.js) carries a descending fifth from the title into an expanding answer on the map. The battle arrangement moves to 112 bpm with irregular accents, bowed pulses and a synthesized drum. Victory and defeat each play a four-bar coda. [Instruments](voices.js) are synthesized in memory on first use. There are no audio downloads, network calls, storage writes or dependencies beyond Web Audio.

## Integration

```js
import { sound } from './work/audio/audio.js'

sound.volume(.5, .65)
sound.scene('title')
for (const event of ['pointerdown', 'keydown', 'click']) {
  window.addEventListener(event, sound.unlock, {capture:true})
}
```

- Call `unlock()` from a trusted event, including after raising volumes from a fully muted start. Repeated calls are safe. There is no audio device until the user interacts.
- Call `scene(name)` with `title`, `map`, `battle`, `victory`, `defeat` or `silent`. The same scene keeps playing. The map resumes at its next bar. Silent leaves interface sounds available.
- Call `volume(music, effects)` with values from 0 to 1. Defaults are 0.5 and 0.65. Both zero suspend audio. A hidden page also suspends playback. Browser interruptions may require another gesture.
- Call `play('hit', {pan: .35, level: .6})` on meaningful events. Pan runs from −1 to 1. Level runs from 0 to 1. The [effect bank](effects.js) limits repeated cues and softens sustained firing. Skip per-shot playback while auto-resolving. Keep warnings visible in the interface for muted players.

## Checks

Run `node work/audio/check.mjs` with Playwright Chromium installed. Optionally set `CHROMIUM_PATH` to a local executable. To audition a mono excerpt, use `AUDIO_PREVIEW=map node work/audio/check.mjs > work/audio/map.wav` in a shell. Other preview keys are `title`, `battle`, `combat`, `victory`, `defeat` and `effects`.

[Recorded run](verification.json) in headless Chromium 148 on Linux. The test covered gesture startup, repeated scene changes, simulated tab hiding, rapid mute and resume, missing and denied devices, and cleanup. In 3.6 seconds, 50,850 requests produced a peak of 26 active sources under a cap of 36. Main-thread task time was 1.46% during the test, excluding the audio rendering thread. Offline 24 kHz stereo checks rendered all 24 effects and five scores. Combined battle audio peaked at −10.07 dBFS with both sliders at maximum. Device performance and physical speaker playback remain unverified on phones.
