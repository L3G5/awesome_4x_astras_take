# Reading the galaxy at a glance

**Make View all systems the strategic overview.** Keep the current chart and controls. Preserve owner rings, public beacon marks and true hostiles at every scale. A compact key and text equivalents would help players who cannot distinguish faction colors.

## What matters most

1. **Find the target and act in time.** SOUND-24 turn 23 shows Choir at 3/5. Victory clearly lists its three beacon worlds. Picking Antares offers Wayfarer and Jump. This sends a scout one step toward a trade visit. Expand on a phone to discover the garrison, pact and three-leg course. A short cue such as “Trade visit · War possible next turn if cancelled” would explain the choice before spending an order. At 4/5 on turn 24, cancelling now still leaves the truce in force until the projected victory. Flag this beside the target and link Diplomacy. Keep the option to visit.
2. **Keep the political map readable.** At 1440×900, fitting the turn 23 map keeps all 29 names and nine beacon glyphs. Owner subtitles vanish. At 390×844 it keeps four names and only two beacons. The seven lost markers are inside hidden labels. A red triangle over Cinder represents a trading partner. The same triangle over Asterion marks the Wardens. Separate ownership from hostility. Use only contacts in sensor range. Keep route endpoints visible and consider naming the next hop in the collapsed sheet.
3. **Keep labels clear of touch targets.** At 390×844 on turn 23, tap the center of Pax at (70, 468). Solace opens. Its caption intercepts the tap. This repeated on turn 24, on two other phone widths, and over Kestrel in the spread fixture. The tiny overview can use compact noninteractive captions and preserve existing planet hit areas.
4. **Retain the useful shortcuts.** One beacon to go opens the correct Colonies filter. Seven of nine eligible sites and Iris at three turns are immediately visible in pressure. The blocked route from Sundrift to Carina names Khar and links Diplomacy in spread. A general resource overlay is lower priority. For colony ships, a temporary highlight of surveyed, legal destinations and their known yields would be useful.

## Browser evidence

Playwright Chromium opened the private build copy through an ephemeral loopback listener. Seven saved positions on desktop and touch phone cover turns 14 to 24. Four extra sizes cover 320×640, 430×932, 844×390 and 1280×720. The browser used reduced motion. These were emulated devices.

| Whole-chart checks | Original | Browser-only styling trial |
| --- | --- | --- |
| Beacon markers on turn 23 at 390×844 | 2 of 9 | 9 of 9 |
| Fits with an obscured planet center | 5 of 18 | 0 of 18 |
| Fits with a clipped caption | 1 of 18 | 0 of 18 |
| Pax or Kestrel taps on the five obscured centers | 0 of 5 correct | 5 of 5 correct |

The test decorates the currently displayed nodes in the browser. Production would need to assign owner, beacon and visitor classes in Chart.set and preserve a separate gate cue. The trial's solid rings cover owned gate dashes. The trial does not change target selection or travel.

Compare [phone baseline](figures/screens-phone-normal-fit.webp), [phone trial](figures/trial-phone-normal-fit.webp), [desktop trial](figures/trial-desktop-normal-fit.webp), [Victory](figures/screens-phone-lastChance-victory.webp) and [target details](figures/screens-phone-normal-details.webp). The two JSON files retain viewport measurements. To repeat the historical baseline, build the baseline at revision 3e685d4 separately and copy its dist folder into work/chart-review/.

```sh
TMPDIR=$PWD/work/chart-review/dist/.tmp node work/chart-review/review.mjs
TMPDIR=$PWD/work/chart-review/dist/.tmp node work/chart-review/review.mjs --prototype
```
## Integrated chart

The [0.7 overview](figures/game-phone-normal-fit.webp) includes control regions clipped to the charted systems, dash marks for visiting ships, separate ownership and gate rings, a phone beacon diamond, and a key listing every charted destination. A route to a trade partner’s capital or beacon now starts with the diplomatic situation. Selecting a fleet still permits a visit. The Kharos example in the [endgame review](../final-review/) illustrates the difference.

I extended the browser trial to tap **every charted planet center in the touch cases**. The first attempt exposed a separate problem when tapping the current world. Its details appeared on pointer release. The browser's follow-up click then landed on the newly visible project. Opening the inspector on that click fixed the issue. The [integrated run](game.json) selected all 288 intended worlds. Across 18 fits, no planet center was covered, no visible caption was clipped or overlapping, and every public beacon retained a mark. These checks used a local production build before commit, with 1551d92 as the parent. The browser suite includes checks for the first Solace tap and for Pax on the published build.

```sh
npm run build
node work/chart-review/review.mjs --game
```
