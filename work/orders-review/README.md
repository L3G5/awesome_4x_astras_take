# Fleet command audit • 0.15.0

**Make the touch drag preview show the ships that will actually receive the order.** Reproduced twice in headless Chromium with a 360 × 740 touch viewport. This uses the 0.15 release at 36f407b, built separately because the shared output was already 0.16.

## Minimal reproduction

1. Open Skirmish → Winter crossing and leave the battle paused.
2. Choose Groups → Alpha → Select ships. The status reads “Alpha · 4 ships · Auto”.
3. With no command armed, drag the rightmost blue cruiser, Cloudline, toward relay B. Hold before lifting. On this screen the gesture goes from around (283, 430) to (236, 286).
4. Four destination outlines appear with four dashed guides from Alpha on the left. Release. Only Cloudline moves. The strip switches to “Cloudline · 330 HP · Move”, with Alpha still on Auto.

An accidental start on a neighboring ship looks like a correct group order until release. In a crowded fight this costs time to discover and undo.

Resolve the pending recipients once for both the touch preview and the release. When a direct drag begins on an unselected friendly, draw just that ship's destination and path. Use the existing wing when dragging a selected member or aiming an explicit Move. Keep selection changes deferred until release so a pinch or cancellation stays harmless. In the release source, `Board.plan` previews through `view.js` using the current selection, while the pointer-up handler first selects the dragged friendly. If that switch clears Queue, preview the replacement consistently too.

## Other player checks

* At 1366 × 768, I box-selected Alpha, added Pilgrim with Shift, saved and recalled slot 5, chose Wedge, right-dragged a facing at A and Shift-right-dragged another leg. Only those five cards showed Move +1.
* Both displays let me save and recall three ships in slot 8 and issue Advance while paused at 01:58. After resuming at 4× the critical hull alert selected just Orion at 19 hull on desktop and Wanderer at 25 on touch. Only that ship changed to Retreat. The clock stayed paused through recalling the group.
* Touch Move and a drag from a selected Alpha member kept all four members. No page errors appeared. These are browser observations, with touch emulated on desktop hardware.

## Repeat

Run here from a checkout containing the release commit. The script uses bundled Playwright, routes game assets directly from the local build and opens no port. Set BROWSER_PATH to a local Chromium executable if needed.

```sh
mkdir -p scratch/source
git -C ../.. archive 36f407b -- index.html vite.config.js package.json public src work/audio work/helm work/patrol work/drills work/routes work/saves work/orders | tar -x -C scratch/source
(cd scratch/source && node ../../../../node_modules/vite/bin/vite.js build)
TMPDIR="$PWD/scratch" node journey.mjs
```

Compare `scratch/phone-preview.png` to `scratch/phone-drop.png` visually. The assertions check the roster and clock. `observed.jsonl` records the UI states from this run. Captures and build copies stay ignored.
## Integrated check in 0.17

With Alpha selected, dragging Cloudline now draws one destination and one guide. The compact status reads **Move · Cloudline only**. A canceled gesture leaves the four members of Alpha selected with Queue still armed. On release only Cloudline moves and the status changes to its current order. With an explicit Move, a tap on that same cruiser still moves Alpha.

Run `npm run build` from the repository root, then `CURRENT_BUILD=1 node journey.mjs` in this directory. See `scratch/current-phone-preview.png` and `scratch/current-phone-drop.png`. The [browser regression](../../tests/play.spec.js) also tests cancellation with Chromium touch input and simulated pointer events in Firefox and WebKit.
