# Battle waypoint review

Chromium exercised the production game through its visible controls. Each preview served one snapshot of the built assets from an isolated loopback port. Phone tests used emulated touch and a device pixel ratio of two. No hardware phone or Safari run was performed.

## Release checks

The main route and replay checks passed on build `index-CcSBG2Gd.js`. They covered 1366 × 768 desktop, 320 × 568 and 390 × 844 portrait, and 568 × 320 and 844 × 390 landscape.

In First contact, Alpha moved together. Desktop Shift + right-drag appended Advance with a facing. Phone taps used Queue then Advance. Both appended Focus on Vanguard 3 as waypoint 2. Replacing Daybreak's orders left the three ships with 2, 0, 2 pending orders. Changing the selected wing reset the one-shot Queue mode.

Each replay showed the two-ship Advance at 2s and Focus at 6s, followed by delegation. The full report matched after seeking to the end and returning. The timing of the human handoff varied slightly by viewport. The test allows time between Focus and Delegate so the scrubber can sample both commands.

In Winter crossing, a wing of four received two future orders. Withdrawing Lark removed only her route. Clear preserved the active orders. The next waypoint applied to the remaining three ships. This passed on all four phone layouts.

| Earlier observation | Result after the corrections |
| --- | --- |
| Adding the first waypoint put Clear under the previous Queue tap on four narrow phones. | Repeat taps landed on Queue at all five widths from 320 through 414. At 390 the button stayed centered at x = 356. |
| A 411px replay grid clipped controls and timing text on narrow screens. | Board, timeline, time, speed and Report fit at all seven widths from 320 through 545. |
| A failed append left a stale notice through a successful replacement. | Selection and successful orders removed stale notices. |
| Mixed routes showed consecutive markers 1 and 1. | Visual inspection of the shared route showed 1 then 2 for depths 1, 1, 2. |
| Q gave a generic message at six pending orders. | Q and Shift + right-click both reported a full route. Escape canceled queue mode and Backspace cleared future orders. |

## Target list and notice checks

The follow-up build `index-NVJIunKZ.js` passed all eleven phone layouts for notification placement. On the preceding build, one Winter crossing enemy center at 320 × 568 and four at 320 × 640 and 360 × 640 were temporarily under the success notice. Pressing Queue dismissed the notice. A temporary bottom placement on narrow portrait screens cleared every hull center plus a 12px margin in the tested deployment. The follow-up build reproduced those clearances without a style override. This check covers the opening positions. Ships can still pass behind overlays during play.

The target list worked on desktop and the 320 × 568, 390 × 844 and 568 × 320 phone layouts. All 26 target buttons fit horizontally. The desktop test used V, Arrow Down and Enter to choose a relay. A queued Advance for Sparrow survived a friendly selection. Adding a shared Focus on Sovereign 9 gave depths 1, 1, 2, 1. Assigning Daybreak to escort Sparrow gave 1, 0, 2, 1. The protected ship kept both pending orders.

Opening Targets during play paused the clock. Back resumed with Queue still armed. Pilgrim kept moving while a new Focus waited behind the active Move. Delegation and replay completed on all four layouts.

**Minor usability issue** — In this follow-up build Daybreak's own Escort row was disabled correctly, but it still looked interactive. Dim unavailable rows and label the selected ship clearly.

## Reproduce

With the built game in `dist`, run `node work/orders/review/preview.mjs`. Export the printed `GAME_URL` in a second terminal, then run the scripts below. Chromium comes from Playwright or the optional `BROWSER_PATH` environment variable. Set `SHOTS=1` to capture images under `work/orders/review/captures/`. The target-list suite requires a build containing Targets.

```sh
node work/orders/review/routes.mjs
node work/orders/review/ergonomics.mjs
node work/orders/review/layout.mjs
node work/orders/review/wings.mjs
node work/orders/review/spacing.mjs
node work/orders/review/targets.mjs
```

[Initial measurements](observations.jsonl) contain the first snapshot. The rows labeled `trial` use the optional `TRIAL=1` browser-only style for the spacing check. [Target list and final spacing measurements](targets.jsonl) use the follow-up snapshot with its own CSS. In spacing rows, `centers` lists ships under the notice and `obstacles` includes the 12px margin. `covered` tests whether a control intercepted a ship's center. All lists use zero-based ship IDs.
