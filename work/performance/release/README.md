# When the board slows down

Does having more ships onscreen buy you more time to give an order?

Across two runs the answer was **no**. With 36 ships and a fourfold CPU slowdown, the picture updated 19 to 29 times a second in live play and 16 to 23 times in replay at normal speed. The clock stayed within 1% of its expected rate against animation timestamps. Each of the 18 paused samples advanced zero ticks.

## Phone under load

Each cell shows board redraws per second in the [first run](throttle.jsonl) and [second run](second.jsonl), in that order. Chromium used a 390 × 844 viewport, touch input and a pixel ratio of two. The throttle applied after choosing each encounter. The left and right sides of the board were under automatic control. Each live sample covered 3.2 or 3.5 seconds of real time, and each replay sample covered 2.75 seconds.

| Fight | Ships | Live 1× | Live 4× | Replay 1× | Replay 4× |
| --- | ---: | ---: | ---: | ---: | ---: |
| First contact | 5 vs 4 | 52.2 / 58.4 | 53.5 / 55.5 | 45.5 / 45.2 | 45.2 / 45.5 |
| Winter crossing | 12 vs 12 | 36.4 / 33.7 | 41.6 / 35.9 | 29.8 / 25.3 | 33.4 / 23.7 |
| Custom in Three currents | 18 vs 18 | 29.4 / 19.1 | 39.2 / 21.8 | 23.4 / 15.6 | 30.5 / 17.5 |

The 4× samples come from later in each battle. Different ships, effects and orders can be on the board at that time. The table does not establish that increasing the speed makes drawing faster.

## Desktop and touch with no throttle

I used [0.20.1](https://github.com/L3G5/awesome_4x_astras_take/commit/8930b31) and headless Chromium 148.0.7778.96 for all runs. The desktop used 1440 × 900 at a pixel ratio of one. The phone layout used the same settings as above with no CPU restriction.

- [Active board and clock](check.jsonl) recorded about 60 redraws per second in all six encounters and their replays. The simulation clock stayed within 1% of nominal speed against animation timestamps. All 18 pause samples stayed still.
- [Pauses](settled.jsonl) after camera motion stopped showed about 10 redraws a second for a live battle and zero for a replay.
- [Input checks](interactions.jsonl) passed for 21 mouse and 19 touch events. Median time from receiving the event to finishing the first relevant canvas callback was 8.6 ms on desktop and 15.6 ms for touch.

The measurements come from a shared host, short samples and simulated phone conditions. They do not establish performance, battery life or physical input latency on a specific phone.

## Repeat the measurements

Run from the repository root after `npm ci` and `npx playwright install chromium`. The [probe](../bench.mjs) reads the production bundle from disk and serves it to Playwright from memory. `BROWSER_PATH` can point to an installed Chromium executable. Each command prints JSON lines.

```sh
npm run build
export CURRENT_BUILD=1
node work/performance/check.mjs
node work/performance/settled.mjs
node work/performance/interactions.mjs
node work/performance/release/throttle.mjs
```
