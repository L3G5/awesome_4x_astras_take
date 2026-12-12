# Reading a crowded battle on a small display

In [two earlier runs](../release/) a replay with 36 ships fell to 16–23 redraws per second on an emulated phone with a fourfold CPU slowdown. The battle clock kept going at normal speed. Commanders still had to pick out a damaged scout in time.

## The change in 0.21

In **Settings → Battle detail**, choose one of three modes. Each changes only how many pixels the canvas draws per CSS pixel. All use the same ship positions, input coordinates, effects, orders, replay and simulation.

| Setting | During play and replay | When paused |
| --- | --- | --- |
| Auto | Start sharp. Lower the resolution after sustained slow frames and recover it gradually. | Full detail |
| Sharp | Keep the original resolution, up to twice the CSS size | Full detail |
| Smooth | Use up to 1.25 times the CSS size on each axis | Full detail |

The [controller](../../../src/battle/resolution.js) measures 1.25-second windows. A rate below 27 frames per second allows a drop from 2 to 1.5, then 1.25. A rate below 20 can skip directly to 1.25. Three consecutive windows above 52 are needed to step up. It ignores a gap over 350 ms. A pause restores full detail for inspecting or planning orders. Resuming uses the previous moving resolution. A browser already drawing at one pixel per CSS pixel stays at that scale throughout.

## What changed on screen

I compared the same crowded relay at four scales and chose 1.25 as the lower limit on a high-density display. At 1.0, thin shield arcs were hard to distinguish. At 1.25, the view still showed the arcs, selection brackets and direction indicators. The controls and ship cards remain sharp throughout. On a 390-pixel-wide phone layout, 780, 585 and 488 pixels all cover exactly the same battlefield.

The [release candidate measurements](trials.jsonl) used Chromium 148.0.7778.96, a 390 × 844 touch viewport, a pixel ratio of two, and a fourfold CPU slowdown. The probe chose each mode through Settings, used 18 ships per side in Three currents, and measured six consecutive 1.25-second intervals per scene. Each replay started four seconds in. The settings layout was refined after the run.

| Setting | Live redraws/sec | Replay redraws/sec | Paused width |
| --- | ---: | ---: | ---: |
| Sharp | 31.2 and 30.3 | 24.1 and 24.1 | 780 |
| Auto | 27.5 and 31.2 | 25.5 and 31.4 | 780 |
| Smooth | 30.7 | 31.4 | 780 |

The largest improvement was in replay. Live rates overlapped, and load on the shared host varied, so I would not predict a specific speedup on another device. The measured clock ran at 0.998–1.000× throughout. All ten pauses brought back the full 780 pixels. [Browser tests](../../../tests/play.spec.js) also verify the on-screen target area and that one ship can receive an order while its four companions hold.

## Reproduce

With npm dependencies and Playwright Chromium installed, run the following from the repository root without other benchmarks in parallel. The [probe](details.mjs) prints JSON lines. Use `CPU_RATE=1` for a run at native speed and `BROWSER_PATH` to select a local Chromium.

```sh
npm run build
CURRENT_BUILD=1 node work/performance/adaptive/details.mjs
node tests/resolution.test.js
```
