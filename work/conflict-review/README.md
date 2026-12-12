# Campaign conflict review

The game now distinguishes the side you command from the ships and colonies you own. The integrated changes are recorded in [outcomes.patch](outcomes.patch) and [visitor.patch](visitor.patch). They preserve the save format. The patches document the earlier edits and should not be applied again.

## Reproductions

All named cases below start with an ordinary campaign, use legal orders and resolve with the real Helm simulation. The automated opening names refer to [the scripted policies](../playtest/players.mjs). The [original sweep](scan.json) covered 648 campaigns and 4,869 player-visible battles. The [integrated sweep](rescan.json) covered the same openings and 4,883 battles. No fallback preview selected a closed destination. All 19 captures involving neutral visitors without onward passage cleared their orbits.

| Setup | Original behavior | Verified result |
|---|---|---|
| SWELL-8, Admiral, invest, turn 18 | A defensive draw awarded two XP and logged a win | Nyx records a draw and awards zero XP |
| SWELL-17, Commander, auto, turn 16 | An attacking draw logged a loss | The draw leaves Kharos with its original owner |
| SWELL-12, Admiral, auto, turn 21 | A destroyed Choir vessel counted as a player loss | The Concord lost zero fleet ships at Nereid |
| SWELL-22, Commander, march, turn 19 | The briefing identified the Choir colony as yours | The briefing names its owner. Retreating the visiting scout sends it to world 16 |
| STAND-2, Commander, quiet, turn 12 | One lost scout and three lost Veyr vessels appeared as four player losses | The tactical report shows both flags. The log counts one player ship |
| SWELL-2, Commander, march, turn 6 | Withdrawal could cross a closed border | Both the forecast and the retreat send the three survivors to Solace |
| SWELL-2, Commander, march, turn 19 | No safe port at the last colony | The retreating fleet ship is stranded. No reserve fleet is created |

**The easiest draw to reproduce** is SPAR-11 with Idris on Commander. Detach the first frigate, UID 1, from First Light on turn 1. Jump the remaining fleet to the gate at world 3 and delegate. Both forces are destroyed. The [old result](warden.json) left a permanent guarded-cache marker with no guards. The gate now clears, the cache is lost and no one earns a prize. A surviving watch would keep guarding its cache.

**One diplomatic order changes the battle at Orison.** Use the STAND-1 Commander invest opening through turn 8. At the start of turn 9, Wayfarer is a guest of Veyr. End the turn and Khar takes Orison. With no passage agreement, Wayfarer returns to Nereid. From the same save, declare war on Khar first. Wayfarer joins the defense and can retreat under manual orders. Trade guests remain in place when their new host also grants passage. See [border cases](borders.json) and [additional joint defenses](escort.json).

## Scope and tradeoffs

The [paired comparison](confirmed.json) used SWELL-1 through SWELL-12, six policies and all three difficulties. The 216 integrated runs had the same winners as the control, with 1,614 player battles versus 1,612. Closed fallback suggestions fell from 16 to zero. The change recalls neutral guests after conquest when there is a safe destination. A bystander with no refuge keeps its ships.

I also tried recalling every guest when an **unclaimed** system is settled. This changed 38 of the 216 winners, including 20 player outcomes. I left that rule out. A survey fleet already in orbit can therefore remain when a neutral empire settles the world. Entering that colony later still requires passage.

The [partial withdrawal check](overlap.json) examined 1,391 multi-ship attacks. Three gave opposing fleets the same potential retreat destination. None of 24 attempted withdrawals produced hostile co-location. Fallback destinations are still computed before moving survivors, so this check cannot rule out every possible manual maneuver.

## Verification

* [Candidate comparison](verify.json) checked tactical outcomes, survivor lists, recorded inputs and save validation against the original gameplay. [Live checks](final.json) cover 12 reachable situations and one synthetic final-turn boundary. Only the latter advances the turn counter directly.
* [Turn sequencing](turns.json) covers actual endgame captures and two interruptions on SWELL-1, Admiral, push. Khar and Choir attack in succession on turn 9. Saving after each report gives the same turn 10 state as uninterrupted play. Decisive captures on the other two difficulties end the campaign immediately.
* [Chromium](browser.json) rendered four situations at widths of 390 and 1,280 pixels. The briefings and reports had no horizontal overflow. The archive matched the result title, and replay team labels matched each report. The test uses the repository's existing Vite and Playwright installation.

Run these commands from the project root. The comparison reconstructs the previous rules only inside temporary copies under this folder. Source fingerprints in each JSON identify the version used.

```sh
node work/conflict-review/verify.mjs live
node work/conflict-review/borders.mjs live
node work/conflict-review/turns.mjs
node work/conflict-review/browser.mjs
node work/conflict-review/compare.mjs 12
node work/conflict-review/scan.mjs 36
node work/conflict-review/overlap.mjs 48
```
