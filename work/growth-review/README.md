# The sixth worker and a full colony in 0.16.0

**One small change.** When a project has a fallback replacement, show its projected fate in Jobs. Use the existing staff note in place of “Auto · Jobs change with the next arrival.” For example, “Growth keeps the Exchange” or “Laboratory would replace Exchange.” Refresh it while the player previews a priority. No extra confirmation or price change needed.

The simulation already resolves growth before construction, including a simultaneous sixth arrival, and checks Orbital works. In `projectColony`, record whether the selected building remains immediately after `produce` completes the project on its temporary colony. Return the result with the preview to `jobs.js`. Comparing growth and completion dates alone misses slots added by research. Keep the current-population comparison on Build. A positive “6th person opens a slot in time” hint there would also help if space allows.

## One choice worth 10 credits per turn

Load `opening.json`. On ASTERION with Mara, research Phase drives, set Solace to Growth, start an Exchange and settle Iris as a Foundry on turn 1. Advance twice. At turn 3, select Solace → Build → Replace Exchange → Laboratory. Both desktop and touch show “At 5 people” with −6 credits, +2 science, and one broker becoming a clerk. That snapshot accurately describes immediate replacement.

Open Jobs after ordering. Both plans finish the lab on turn 5. The positive credit preview for Balanced obscures the later tradeoff.

| Solace priority | Turn 3 local credits | Sixth arrival | Turn 5 buildings | Brokers | Turn 5 local credits | Science |
|---|---:|---|---|---:|---:|---:|
| Keep Growth | 17 | Turn 5 | 4, Exchange kept | 2 | 23 | 10 |
| Apply Balanced | 22 | Turn 7 projected | 3, Exchange lost | 0 | 13 | 10 |

Jobs already shows both deadlines, and the log records the sixth arrival. The Growth preview even names the next broker. The missing link is the effect of a priority change on a building the player has already selected for replacement. Failing to fill both new research jobs immediately is consistent with the governor’s choices.

## Frequency and stress check

- In 48 scripted Standard campaigns, 82 of 730 player-turn starts through turn 16 offered an affordable, legal fallback replacement. On five of those turns a sixth arrival could save a building at current rates. These are opportunities, not observed player mistakes. In the eight-world GROWTH-8 save, start a Shipyard on Tamar at turn 14 with Exchange selected. Both stand at turn 16. The sixth worker became a miner.
- Admiral difficulty, ASTERION, turns 1–12. Mara orders frigates whenever affordable with no survey rewards or trade. Balanced and Growth each kept every crew even without settling. Manually putting all four workers into two engineering and two mining jobs risked Peregrine on turn 4. The warning correctly identified a two-credit shortfall. Review jobs → Credits added eight per turn and kept every crew through turn 12. Ignoring each warning cost three ships. Settling Iris on turn 2 also prevented losses. This narrow stress check supports retaining the warning and upkeep.

## Reproduce

Run here with the repository dependencies.

```sh
sh release.sh
node audit.mjs
TMPDIR=$PWD/dist/tmp node browser.mjs
```

`release.sh` privately builds 119aedd. `audit.mjs` uses legal commands and delegated battles, with ASTERION and GROWTH-1 through GROWTH-11 under four policies. `evidence.json` records paired outcomes, opportunities and payroll. `extra-saves.json.gz` contains validated midgame and payroll saves. `browser.json` records six Chromium checks across 1440×900 and emulated 390×844 touch. Screenshots, per-turn stress trajectories and the isolated build stay in ignored `dist/`.
## 0.18 follow-up

The fallback now shows the projected result on the Build card and active project. Jobs recalculates the outcome and local credits when previewing a priority. [Forecast tests](../../tests/jobs.test.js) compare all six automatic plans with real completions and cover the effect of Orbital works, Resonance theory and Merchant guilds. A [touch journey](../../tests/strategic.spec.js) uses the turn-three checkpoint above to switch both ways, complete the project and inspect the two brokers.
