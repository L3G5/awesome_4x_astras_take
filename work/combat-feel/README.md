# Following a wing through first contact

I recommend two changes in [the Board prototype](combat.patch). Give a small selection a consistent shape that remains visible above the action, and make each hit show which side of the ship was struck. The flight model, input handlers, camera, sounds and recording format stay as they are.

The most revealing case was Three currents with 18 ships per side. Alpha split between two relays before the first exchange ended. The roster still showed all four names, but I lost the scout in the upper cluster and the frigate beside B. A crowded friendly gained only a 4 × 2 mark and half a pixel of arc thickness. The next volley then drew over both.

## What changed on screen

Desktop at 1440 × 900, paused 5.50 seconds into the engagement. Alpha is selected in both captures. The new marks pick out the scout by A, the frigate left of B and the two larger ships farther left.

| 0.7.0 | Prototype |
|---|---|
| ![Desktop exchange with several overlapping flash rings](pc-original.jpg) | ![Same exchange with four pairs of brackets and directional flashes](pc-candidate.jpg) |

Portrait phone at 360 × 740, same tick. I issued Move in a wedge toward (1090, 236) before resuming.

| 0.7.0 | Prototype |
|---|---|
| ![Small hollow waypoints and a cluster of overlapping pulses](phone-original.jpg) | ![Four arrowheads mark the assigned slots while brackets track the selected ships](phone-candidate.jpg) |

**Selection and orders.** Short, dark-edged brackets sit above the combat effects. They remain upright as the ship turns or the board rotates for portrait play. Small arrowheads replace distant slot dots for that selection. They point along the line from the ship into its assigned position. The line conveys the order, while the pilot still steers around rocks. This also makes a touch order legible after the finger lifts.

I kept the detailed marks for a single ship or a partial selection of up to six. A fleet-wide order still uses the lightweight marks. That limit is a visual judgment. In a very tight pack, adjacent brackets can touch. If only one part is adopted, keep the brackets, since they also work on stationary and Auto ships.

**Impacts and motion.** A short arc on the incoming side of the hull replaces the expanding hit circle. The origin is sampled when the event reaches the renderer. A small flare and two sparks preserve the sense of movement. Gold accents follow the activating hull for 0.45 seconds. Persistent ability indicators and support ranges stay in place. The large expanding effect now chiefly reads as a ship loss. At 4×, the shorter ability cue can be easy to miss, and overlapping beams can still saturate a few pixels. Reduced motion disables the added sparks and radial travel. Brackets and formation tips have no extra animation.

## Checks

The baseline was a frozen local build of 0.7.0, bundle `index-Rew3nzr8.js`. Rebuilding the isolated source reproduced that JavaScript byte for byte. The candidate was `index-BvgKfDo1.js`, about 0.64 kB larger after gzip, with byte-identical WASM. Chromium served all requests from those local snapshots. The larger captures and builds are ignored.

* [Scene checks](scenes.jsonl) used Split horizon, Winter crossing and the custom match above. The custom lobby starts with six ships per side. I added 12 frigates to each. For each layout I also repeated the largest battle with reduced motion. At tick 165 I switched between two disjoint wings, chose Wedge and issued Move. The assigned positions and ship positions at tick 201 matched across each of the eight pairs, rounded to world units.
* To measure the selection change alone, I held the frame timestamp and simulation tick constant and compared the battlefield canvas before and after switching from Bravo to Alpha. I counted pixels with an absolute change of at least 60 in any RGB channel, within 43 CSS pixels of each selected ship and closer to it than to any neighbor. Dividing by the squared display scale gives CSS pixel equivalents. Across the 11 selected ships in the three normal-motion scenes, the median rose from 95 to 239 on desktop and from 40 to 147 on the phone. This measures the visible extent of a change. It cannot establish how quickly a player will recognize the group.
* [Live timing](timings.jsonl) used the native browser clock for 16 samples of 1.85 seconds each during the first exchange. Both versions submitted 60 canvas redraws per second and maintained 1.00–1.01× and 4.00× simulation speed. The largest increase in mean animation callback time was 1.29 to 1.45 ms on desktop at 4×. Frame intervals at the 95th percentile were 16.7–16.8 ms. These short headless samples include observer overhead. Phone measurements use touch emulation at display scale 2 on the same host and cannot predict a physical device's GPU performance.
* [Replay checks](replay.jsonl) used a queued wedge order, ability activation and delegation in the candidate. All 36 sampled ship records matched live play at tick 120 on first seek and rewind. Both layouts could inspect an enemy frigate, zoom and play through the exchange. The phone replay ran with reduced motion.

## Reproduction

Run from this folder with the 0.7.0 source tree, matching dist, existing project dependencies and Playwright Chromium. BROWSER_PATH optionally selects an installed Chromium executable. The snapshot script applies the patch inside the ignored local copy. The timing pass should run by itself.

```sh
sh snapshot.sh
node scenes.mjs original custom divide passage reduced > local/original.jsonl
node scenes.mjs candidate custom divide passage reduced > local/candidate.jsonl
node compare.mjs > scenes.jsonl
node examples.mjs
node replay.mjs > replay.jsonl
node runtime.mjs > timings.jsonl
```
