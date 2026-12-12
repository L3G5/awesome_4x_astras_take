# Colony management in 0.13.0

**Show what finished and where each ship went.** Keep the single end-turn toast for priorities such as research. Use this turn’s existing `build` log entries to add “6 finished” to the Colonies heading and flag the relevant rows. In `turns.js → finishBuilding`, `launch()` already returns the receiving fleet. A dispatch such as “Tallis launched frigate Bastion 2 into Corona 2” would make an automatic merge clear. For independent launches, show the ship name once. Existing world links and old saves can stay as they are.

## What players see

- **ASTERION, Idris, turn 16 → 17.** Three frigates and three bastions finish. On desktop and phone the toast reads “Prism arrays complete. Choose research.” Colonies shows “6 idle · 0 building”. The Logbook lists “Tallis completed Frigate.” Its link opens Tallis. The actual ship Bastion 2 joined Corona 2. This is a busy example. Across 850 turns with completions, 705 had no construction toast, including 337 of 415 at four colonies. Of 589 ship launches, 31 got a toast and 280 joined existing fleets. The log retains the completions.
- **DOCKS-8, Mara, turn 24.** Two frigates among eight colonies take seven actions from map to map. Open Colonies, select Frigate, review and commission at Iona then Phaedra, return. Compare stays selected during ordering and puts eligible yards first. The correct ship, 24 credits, 26 alloy, two upkeep and one-turn duration were visible without scrolling at 1440×900 and 390×844. Choosing in a native menu counts as one selection. Preserve this review and Undo.
- **Secondary improvement.** Keep the job priority visible for specialized colonies on phones. Full-population Tallis displays “8 · Jobs / Full”, hiding “Construction”. The Jobs preview at Iona showed switching Balanced to Construction gained three work, lost three science and still delivered in one turn. Showing “Construction” in place of “Full” for a full specialized colony would save opening Jobs to check the setting.

## Decisions per turn

| Start colonies | Turns | Projects ordered | Ship orders | Turns with completions | No build toast on those turns |
|---|---:|---:|---:|---:|---:|
| 4 | 531 | 590 | 245 | 415 | 337 |
| 5 | 192 | 287 | 92 | 144 | 105 |
| 6 | 274 | 634 | 321 | 248 | 220 |
| 7–8 | 61 | 96 | 44 | 43 | 43 |

Construction used 1,607 of 4,344 spent orders. Players started multiple projects on 504 of 1,058 turns. Of 702 ship orders, 343 repeated the same hull at a yard that had just completed it. The fleet-heavy Idris script accounts for 208 of those repeats. No sampled start had idle colonies and zero available projects, or a forecast unpaid crew. No unpaid crew was forecast after orders either. These successful expansions do not test collapsing empires.

Governors handled growth automatically. Across the two policies keeping Construction at shipyards, changing a single yard to Balanced improved at least one other output without reducing credits, alloy, science or growth in 258 idle and 241 final-turn cases out of 1,090 yard-turns. The latter still finished in one turn. Construction shortened the forecast on 65 of 108 active yard-turns under Mara’s war policy and 44 of 674 under Idris. These are independent previews before rivals move. Keep the governor choice, costs and order limits.

## Reproduce

Run from this directory with repository dependencies installed.

```sh
sh release.sh
node audit.mjs 24
TMPDIR=$PWD/dist/tmp node browser.mjs
```

The isolated source comes from `acc1c9fe21e61903b243671e6ccfd63e38b74853`. ASTERION and DOCKS-1 through DOCKS-23 each run four Standard strategies, using legal commands and delegated battles. Tess explores, Mara follows the rival policy or pursues conquest, and Idris expands toward six colonies with three yards and frigates. Only conquest and Idris set Construction priorities. The sample includes turns 5–24 starting with 4–8 colonies, reached by 88 of 96 campaigns. Counts describe scripted play. The alert model mirrors `galaxy/view.js` priorities and counts defensive interruptions as taking the announcement. The browser independently verifies the two examples.

`evidence.json` has totals and fixture details. `saves.json.gz` contains both validated saves keyed by study and yards. `browser.json` records Playwright actions and visible text. Per-turn records, screenshots, uncompressed saves and the browser build stay in ignored `dist/`.
