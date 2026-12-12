# Battle performance after the replay and pause changes

The original snapshot was `index-BGIif5YT.js`. The follow-up was `index-6nyIU2uB.js`. Both used headless Chromium 148.0.7778.96, the same scenarios, desktop at 1440 × 900 with pixel ratio 1 and emulated touch at 390 × 844 with pixel ratio 2. The [baseline report](../README.md) explains the initial experiments and measurements. Results are from short windows on a shared test host. Physical devices may behave differently.

## Active play

The follow-up maintained **0.993–1.010× and 3.994–4.009× live**, and **0.988–1.010× and 3.981–4.003× in replay**, measured by 30 Hz simulation ticks per elapsed second. No active interval exceeded the 100 ms frame-time cap in the new sample. The largest change was desktop replay smoothness. Phone-sized Winter crossing and custom replays were slightly slower to draw in the second run. Both still kept time.

The table shows board redraws per second, original → follow-up.

| Screen | Encounter | Live 1× | Live 4× | Replay 1× | Replay 4× |
| --- | --- | ---: | ---: | ---: | ---: |
| Desktop | First contact | 60.0 → 60.0 | 60.0 → 60.0 | 17.8 → 60.0 | 15.1 → 55.0 |
| Desktop | Winter crossing | 60.0 → 60.0 | 60.0 → 59.6 | 18.4 → 57.8 | 16.8 → 58.9 |
| Desktop | Custom 18 vs 18 | 59.6 → 59.1 | 60.0 → 59.1 | 14.6 → 53.9 | 16.2 → 57.3 |
| Phone | First contact | 59.6 → 60.0 | 60.0 → 60.0 | 40.7 → 60.0 | 42.0 → 59.5 |
| Phone | Winter crossing | 60.0 → 59.6 | 60.0 → 59.1 | 60.0 → 56.7 | 60.0 → 59.5 |
| Phone | Custom 18 vs 18 | 60.0 → 60.0 | 60.0 → 60.0 | 60.0 → 58.4 | 60.0 → 60.0 |

## While paused

Deployment, battle pause and replay pause advanced zero ticks on both builds. The main check sampled immediately after pausing, so it could capture the end of camera shake. A separate custom 18 vs 18 run waited 650 ms, then measured for 1.2 seconds with no further input. Both replays were paused at tick 210.

| View | Redraws per second | Renderer thread time as a fraction of elapsed time |
| --- | ---: | ---: |
| Desktop battle | 30.0 → 10.0 | 31.5% → 11.1% |
| Desktop replay | 18.6 → 0.0 | 19.0% → 1.6% |
| Phone battle | 30.0 → 9.9 | 35.2% → 11.4% |
| Phone replay | 60.0 → 0.0 | 61.8% → 1.8% |

## Interaction check

Each build passed 21 desktop and 19 phone actions in First contact. The probe verified hover redraws on desktop, ship inspection, issuing a move, adding and removing a waypoint, zooming, panning, restoring the camera, timeline seeks in both directions, jumping to the next event and resizing or rotating a paused replay. The observer checked the first asteroid's transform for camera actions, roster or inspection output for selections, and exact simulation ticks for seeks.

| Screen | Median callback completion | Slowest callback completion |
| --- | ---: | ---: |
| Desktop | 28.7 → 9.4 ms | 47.6 → 21.7 ms |
| Phone | 12.0 → 15.2 ms | 29.4 → 18.8 ms |

Timing begins when the page receives the event and ends at a microtask following the first matching canvas draw. Physical touch latency, browser compositing and screen presentation are outside this measurement. A one-step synthetic fling suppressed the immediately following browser click in an exploratory run. The paired checks used a continuous six-step swipe with a settled release. The replay test paused before rewinding, since Back to start preserves the previous playback state.

## Reproduction

The follow-up snapshot belongs in the ignored `work/performance/after/dist` folder. Run the same scripts sequentially with `AFTER=1` to select it. Raw observations are in [active and immediate pause measurements](check.jsonl), [settled pause measurements](settled.jsonl) and [interaction timings](interactions.jsonl).

```sh
AFTER=1 node work/performance/check.mjs
AFTER=1 node work/performance/settled.mjs
AFTER=1 node work/performance/interactions.mjs
```
