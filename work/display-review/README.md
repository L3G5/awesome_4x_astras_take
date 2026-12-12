# Broken Tide on desktop

**At 1024 × 600, a battle can begin before the player knows they can bring a second fleet.** Start a Commander campaign with Mara on ASTERION. Found an industrial colony at Iris, go home, select Seraph and jump with First Light. Wayfarer can still join. Only 11 of the 32 pixels of the Add support button appear above the footer. Its label is cut off. Take command and Delegate remain prominent. Scrolling reveals the option.

The [CSS trial](compact.css) puts the tactical preview and fleet counts beside the briefing. The button is visible and the battle map stays legible. On the same laptop the original setup shows half-empty admiral cards. A two-column layout below full-width portraits leaves room for both first colony sites, even when the screen is too short for the standard dialog.

| Viewport | First sites visible before scrolling | Add support visible | Saved battle identified on title |
| --- | ---: | ---: | --- |
| 1024 × 600 | 41/56 px | 11/32 px | No |
| 1280 × 720 | 0/56 px | 32/32 px | Yes |
| 854 × 480 | 0/56 px | 36/36 px | No |
| 1920 × 1080 | 56/56 px | 32/32 px | Yes |

With the trial applied, both items fit completely and Continue showed the admiral, turn and battle state in all four layouts. The widescreen design stayed unchanged.

## Save menu guidance

Reload while the Seraph briefing is open. On both short screens the title hugs the left edge and says only **Continue**. The zoomed laptop also hides **Autosaved** on the map and omits turn and seed from the campaign menu. Export and Load remain visible. Three separate rules hide the identifying details in [title.css](../../src/ui/title.css), [galaxy.css](../../src/galaxy/galaxy.css) and [base.css](../../src/ui/base.css).

Keep Continue prominent and use the existing Load position for browsing saves. Put turn and save status beside Resume or the save controls inside the campaign menu. This gives a player an easy way to check before returning to title. The battle controls worked at all four sizes. I would leave those dimensions alone.

## Evidence

These are scripted Chromium 148 desktop sessions on release 0.15.0, revision `36f407b`. The zoom case models a 1280 × 720 laptop at 150% with an 854 × 480 CSS viewport and device scale factor 1.5. Physical browser zoom and operating system text scaling were outside this test.

Run with Node 22 and project dependencies. Each journey clicks through setup, the menu, settlement, reload, support picker, battle, report, promotion and return to title. The scripts confine the private build, control measurements and screenshots to the ignored `.cache/` folder and use loopback port 5388. Compare `laptop-encounter.png` with `compact-laptop-encounter.png` and `pc-setup.png` with `compact-pc-setup.png`.

```sh
node work/display-review/freeze.mjs
node work/display-review/audit.mjs
node work/display-review/audit.mjs --compact
```
## Integrated check in 0.17

The [short laptop journey](../../tests/play.spec.js) now checks that both colony sites are visible at 1280 × 720 and 854 × 480. It settles Iris, jumps to Seraph and measures the Add support button at 1024 × 600. After reloading at the briefing, Continue identifies the pending battle at 854 × 480. All three local engines passed. The unchanged scripts above preserve the comparison to 0.15.
