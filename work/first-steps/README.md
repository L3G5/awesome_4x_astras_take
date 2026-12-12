# First six turns

**Keep the optional objective button.** It made the opening playable without a mandatory tutorial. The key is to suggest something the player can do this turn.

I started new ASTERION campaigns on Commander through Chromium. No saved positions or campaign edits were used. I played both routes through turn 6 at 1440×900 and on emulated touch at 390×844 and 844×390. The opening checks also cover 320×568 and 740×360.

* **Peace.** Idris founded Iris, commissioned an ark and sent Wayfarer through Tallis to Carina. The discovery led to a promotion. Tallis became the third colony on turn 4. The harbor promise paid off on turn 5. After the promise, “Break the watch” looked compulsory on phones because “Optional gate encounter” was hidden.
* **Battle.** Mara sent Peregrine to the relay. I used the critical-hull pause and returned it to Auto. Three ships survived Seraph. The map showed one order left and a promotion at five XP. The voyage counted that earlier victory and I assigned Keeper’s shield to Daybreak. Withdrawing instead left one order, but the same gate directive led back to a disabled Engage button.
* **Readability.** The 390px research list was 1,937px tall. Only two available projects had visible button centers. The [compact trial](figures/phone-sample-available.webp) fit all four costs, effects and completion times at every tested size. Switching projects preserved orders and Full tree kept prerequisites accessible.

The 0.8.0 copy fixed rapid double taps on End turn across all five sizes. The [earlier review](../galaxy-review/README.md) flagged an obscured Meridian and a clipped landscape battle preview. Both passed here. At 320×568, scroll for [Send ark](figures/small-opening-sites.webp) and [withdrawal costs](figures/small-opening-engage.webp). Reducing illustration height would help.

The team integrated the compact view, optional gate wording, fallback and pause label after these snapshots. The trial measured a browser-only prototype. I did not retest those later integrations.

## Evidence

[Measured results](evidence.json) include build fingerprints. The ignored dist directory retains browser traces and screenshots for both copies. Recheck the recorded observations with `node work/first-steps/evidence.mjs`. To repeat the original interactions on the private 0.8.0 copy, use the repository root.

```sh
TMPDIR=$PWD/work/first-steps/dist/.tmp node work/first-steps/play.mjs --latest opening sample speed desktop phone wide small short
TMPDIR=$PWD/work/first-steps/dist/.tmp node work/first-steps/play.mjs --latest fight peace follow
```
## Release check

I rechecked the integrated controls on the production build. The new [colony card](figures/final-ark.webp) and [battle preview](figures/final-fallback.webp) at 320×568 show both ark destinations, the retreat system and the cost of withdrawing without a scroll. Automated checks in [the campaign journeys](../../tests/strategic.spec.js) also cover switching to the full research tree, the withdrawal handoff and two quick End turn taps.
