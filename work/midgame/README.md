# What matters after the first colony

**The best late-game decision was whether to make peace.** On turn 18 of seed `5`, the Concord held just Solace. The Choir had three beacons, one turn of alignment, and a colony within reach of First Light. A six-turn truce looked like a chance to recover.

I imported the same save twice on desktop and phone. In one run I made peace. In the other I sent First Light to Antares and delegated the battle. I issued no further strategic orders in either run.

| First order | Turn 19 | Turn 22 |
| --- | --- | --- |
| Make peace | Choir 2/5. The truce lasts until turn 24. | Choir wins. |
| Take Antares | Choir loses a beacon and slips to 0/5. | The game continues. Choir 3/5, Veyr 2/5. |

This is a good reason to keep the difficult choice. Showing both deadlines on the treaty lets the player judge the risk of waiting. Winning at Antares bought time. It guaranteed nothing beyond that.

## Review and changes checked in play

| Impact | What went wrong | What the revised game does |
| --- | --- | --- |
| High | In the [first sample](sample.json), the alert favored a slower rival in 23 of 36 simultaneous races. On turn 21 of seed `5` it named Veyr at 1/5 while the Choir was at 4/5 with four beacons. | The alert leads with the Choir, says two captures are needed and links to the sites. The peace card warns that the truce could outlast the race. No faster active rival was missed in the [follow-up](followup.json). |
| High | On seed `9`, turn 10, automatic delegation lost Sundrift. A second defense at Lumen interrupted the summary. Turn 11 opened with a tide reminder and an unmarked Logbook. | Reloading during the second battle still produces a notice naming both lost worlds. Opening the Logbook shows both reports and clears the reminder across reload. |
| High | Seed `12`, turn 19 offered nine idle colonies. Checking each beacon time through Colonies took 26 button presses plus scrolling. Solace appeared first and already had a beacon. Only Iris could finish in three turns. | **One beacon to go** opens a ranked comparison in one press. Seven sites qualify. Review shows the project first. Commissioning preserves the filter and Undo restores resources and orders. |
| Medium | Seed `12`, turn 22 had six fleets, only three fully visible in the portrait dock. Continue omitted the destination and next stop. In the 11-fleet stress case a closed border stranded Orion 2. | Both the registry and phone sheet show Vela via Cinder. At Sundrift the border warning opens Khar diplomacy. Opening trade and pressing Continue delivered Orion 2 to Carina. |
| Medium | The admiral's promise could finish early or disappear from the player's routine. The old record told me Peregrine had left the fleet. | The record now follows Peregrine from assignment at Seraph on turn 2 through a first star at Calyx on turn 11 and loss there on turn 14. Idris's unfinished promise opens a shipyard comparison. I built at Iris on turn 8 and assigned Peregrine on turn 10. |

## What I would test next

1. **Long journeys.** Of 2,916 orders spent from turn 8, 1,802 were jumps. Of those, 535 continued an existing destination. Only 26 of 833 player turns had neither an action nor a battle. Try a preview for a second safe jump this turn, with the full cost and stops shown. Stop at new information, a border change or an encounter. Check whether it saves inputs without increasing Undo use.
2. **Rival turns.** There were 31 turns with multiple incoming battles. All 107 invasions against a lone scout garrison fell when delegated, including 58 player defenses. Keep delegation optional. After two losses, test whether a player can name both systems and locate the new front without opening every report.
3. **Identity after promotion.** With immediately compatible choices, all 64 voyages finished by turn five and 54 admirals reached their final promotion by turn ten. In 31 campaigns a recipient was later lost. Keep the early rewards. Check whether players revisit the service record and remember a crew by name.

The alternate promises tell a different story. Keeping the same routines, Tess finished the transmitter in 16/16 games on turns 6–9. Mara completed a bastion in 3/32. Idris built a second shipyard in 0/16 despite 157 eligible turn starts from turn 8. Those scripts never changed construction priorities to chase the promise. This measures how naturally each goal fits a particular routine. It cannot predict what a human would choose.

## Repeat the checks

Run from the project root with project packages and Playwright Chromium installed.

```sh
node work/midgame/study.mjs
node work/midgame/browser.mjs portrait desktop peace counter
node work/midgame/browser.mjs
```

The study uses four [policies](../balance/style.mjs) on 16 Commander seeds and repeats each with the other personal promise. It invokes campaign actions, runs Helm battles, validates checkpoints and writes local saves and traces to the ignored `.cache/` here. The three additional fleet stress runs are excluded from totals. Samples reflect development builds and contain separate source digests. The first counted 842 turn starts from turn 8, the follow-up 833.

The browser script builds in memory, imports saves through Load campaign and uses clicks or taps. It writes local screenshots and observations alongside the saves. Screen names are `desktop` (1366 × 768), `portrait` (390 × 844) and `landscape` (844 × 390). Chromium 148 touch emulation cannot measure real thumb reach, Safari behavior or device performance. These are scripted usability checks on selected states. The numbers describe those games, with no estimate of human win rates.
