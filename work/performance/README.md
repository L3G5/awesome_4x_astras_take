# Battle performance

**The [follow-up build](after/README.md) increased desktop replay redraws from 14.6–18.4 to 53.9–60.0 per second.** Paused replays stopped redrawing after camera motion settled. Both builds passed 40 paused interaction checks each.

The [0.20.1 release measurements](release/) repeat those checks with the current simulator. A separate phone run with a fourfold CPU slowdown measured both the visible frame rate and the passage of time in battle.

[Adaptive resolution in 0.21](adaptive/) compares the three detail settings in a crowded fight, including the full-resolution view when paused.

## Original build

**Live timing held across the six battles.** In headless Chromium 148.0.7778.96 the game ran at 0.999–1.010× at normal speed and 4.000–4.009× on fast forward. The live board redrew 59.6–60.0 times per second. Pausing stopped all simulation ticks. The largest visible slowdown involved replay drawing on desktop.

These results cover build `index-BGIif5YT.js`. No production files were changed. The desktop viewport used 1440 × 900 at pixel ratio 1. The emulated phone used 390 × 844 at pixel ratio 2 with touch enabled. Both ran on the same host without CPU throttling. Real phone GPU throughput, battery life and sustained performance remain untested.

## Clock and drawing

Each entry gives the measured speed relative to wall time and the canvas redraws per second. First contact uses 5 ships against 4. Winter crossing has 12 on each side. The custom battle starts with the six-ship custom preset and adds twelve frigates per side in Three currents.

| Screen | Encounter | Live 1× | Live 4× | Replay 1× | Replay 4× |
| --- | --- | ---: | ---: | ---: | ---: |
| Desktop | First contact | 1.000× / 60.0 | 4.000× / 60.0 | 0.995× / 17.8 | 4.020× / 15.1 |
| Desktop | Winter crossing | 0.999× / 60.0 | 4.000× / 60.0 | 0.990× / 18.4 | 3.992× / 16.8 |
| Desktop | Custom 18 vs 18 | 1.007× / 59.6 | 4.003× / 60.0 | 0.990× / 14.6 | 3.954× / 16.2 |
| Phone | First contact | 1.010× / 59.6 | 4.009× / 60.0 | 1.017× / 40.7 | 4.013× / 42.0 |
| Phone | Winter crossing | 1.000× / 60.0 | 4.008× / 59.6 | 1.003× / 60.0 | 4.001× / 60.0 |
| Phone | Custom 18 vs 18 | 1.000× / 60.0 | 4.004× / 60.0 | 1.000× / 60.0 | 3.999× / 60.0 |

The longest live frame interval was 33.4 ms. One desktop custom replay frame at 4× took 116.7 ms. The 100 ms cap dropped about 16.7 ms of real time, equivalent to two simulation ticks at 4×. The measured replay speed was 3.954× during that window. A single tick of quantization can shift a 1.8 second sample by 0.019×. The live results give no reason to change the fixed timestep.

## Changes worth testing in the game

1. **Disable the blurred backdrop for the replay panel.** The custom desktop test sought to five seconds and played at 4× three times. With the normal 7px blur it drew at 19.8 Hz. Adding `#panel.watch::backdrop{backdrop-filter:none}` for that page brought it to 60.0 Hz. Removing that override restored 18.2 Hz. The phone-sized custom replay already ran at 60 Hz throughout this comparison. The desktop gain is specific to this browser and rendering environment. JavaScript callbacks averaged under 2.3 ms in all twelve original replay windows.
2. **Reduce redraw frequency only during an idle pause.** The paused game continued repainting at about 30 Hz. The paused replay repainted on every animation frame. In a separate phone-sized custom battle test, limiting idle callbacks to roughly 12 Hz while holding the same simulation tick reduced the renderer thread's CPU time. Keep interactions responsive by redrawing immediately on camera, selection, aiming, resize and seek changes. When still, redraw less often for ambience and use demand-only updates with reduced motion.

| Paused custom 18 vs 18 | Original | About 12 Hz | Original restored |
| --- | ---: | ---: | ---: |
| Battle | 30.4% | 14.2% | 35.7% |
| Replay | 72.6% | 18.9% | 75.0% |

Percentages use Chromium's renderer `ThreadTime` delta divided by elapsed `Timestamp`. This is an indicator for the instrumented thread. It excludes independent GPU work and does not estimate total device power. The idle experiment slowed the game's full animation callback within a test page only, so it measures potential savings. It did not test responsiveness under that override.

## Method and reproduction

[bench.mjs](bench.mjs) reads a copy of the built game from the ignored `work/performance/dist` folder. It serves that snapshot in memory through Playwright. It observes the active WebAssembly instance's `getTime()` reader and checks replay ticks against the timeline. Board redraw counts come from the named canvas's `clearRect`. An independent native animation callback captures frame intervals. The small observer overhead is included. Redraw counts describe work submitted to the canvas and cannot verify physical display presentation.

Each scenario runs consecutively. Measurements start with a paused deployment, then advance to the first engagement. Each speed gets a 2.25 second live sample. After a one-second pause the tester delegates, opens the replay, seeks to five seconds and records 1.8 seconds at each speed, then a second of paused playback. The simulator handles movement and targeting automatically throughout. The tests use the same arena and starting fleets across screen sizes.

Run with Playwright's Chromium or set `BROWSER_PATH` to a compatible executable. To test a new build, put a fresh copy of its `dist` in the ignored folder first. Run the scripts sequentially to avoid contention.

| Run | Observations |
| --- | --- |
| `node work/performance/check.mjs` | [Live, paused and replay windows](check.jsonl) |
| `node work/performance/compare.mjs` | [Backdrop experiment](compare.jsonl) |
| `node work/performance/idle.mjs` | [Idle redraw experiment](idle.jsonl) |
| `node work/performance/interactions.mjs` | [Paused interactions](interactions.jsonl) |
| `node work/performance/settled.mjs` | [Idle pause after camera motion ends](settled.jsonl) |
