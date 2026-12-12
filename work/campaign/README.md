# Campaign review · Asterion Reach 0.23.0

**Make the first expedition a real choice.** Keep the visible star lanes, competing colony sites, discoveries, limited orders and public race to victory. Give a new fleet an optional reason to fight within two jumps, even if the player intends to stay at peace with every empire.

## What happened in play

| Run | Observation | Design implication |
| --- | --- | --- |
| Opening on seeds `0` through `99` | 55 starts had just one of two surveyed sites immediately eligible. On ASTERION the 50% threshold allows Antares (83%) and rules out Sundrift (44%). The archived opening screenshot labels Sundrift and an unsurveyed world, but omits the name Antares. | Show both viable sites in the opening view, with their yields and the route from home. Use harsh sites as the next research incentive. |
| ASTERION archive, replayed from a fresh state | 123 commands reproduced the exact turn 27 save. Five colonies, 37/42 surveyed stars, zero player combat reports. The player spent 88 of 231 orders across 26 closed turns, including 0, 1 and 1 on turns 24–26. Of 97 non-end-turn commands, 49 were moves and 5 continued a course. | Keep orders scarce enough that choosing where to intervene matters. Make routine transit easy and pause it on new information. |
| Eight scripted economic campaigns | The third colony arrived on turns 6–8. First fleet combat came no earlier than turn 50 and never happened in two runs. Rivals won seven races. Every campaign ended via beacon alignment on turns 65–72. | Unprotected investment does carry risk. Telegraph an incoming challenge while defenses or a counter-expedition can still arrive. |
| Eight first-contact wars, 30 turns each | First warship against warship occurred on turns 11–21, median 12.5. Earlier fleet fights could include lone scouts. A single player order on seed `1` generated three fleet reports. | Offer a standalone skirmish immediately and an early optional campaign fight. A contested system needs a single decision, even with several defending groups. |

## Design priorities

1. **Build a compact opening.** Test 20–30 systems, three or four orders per turn and a 30–45 turn horizon. Make the opening choice between funding a shipyard near ore and settling a research haven. Show a third destination, a guarded wreck with a visible salvage reward. A player who bypasses it can trade or survey toward the same strategic goal.
2. **Make battles part of the turn.** The original `src/game.js` processes each defender in a separate automatic exchange, merges only identical classes and pools hull. Bring all eligible ships at the star into one encounter with stable identities. Keep the galaxy paused. Show the objective, stakes, likely opposition and fallback destination before the player chooses to command, simulate or withdraw. An unescorted scout interception can be a short report.
3. **Preserve consequences.** Use one combat simulation for manual play and fast resolution. Save the pending encounter, ship IDs, origin, seed and remaining AI actions before launch. Resolve at most once. Carry surviving hull, retreats and losses back to the map. Show the next repair opportunity and return focus to the contested world. Distinguish orbital control from taking a colony.
4. **Give the crew a history.** Let one named officer progress on a first survey, rescue, protected colony or combat win. Offer a small choice that changes a later decision, such as quicker refits or earlier contact reports. Record the ship, place and deed in the next report. Award the same progress on equivalent simulated outcomes. Avoid rewards for repeating an easy encounter.
5. **Keep an interruptible peaceful ending.** The original's public beacon locations and gradual decay under blockade give a trailing empire a useful move. Show the rival countdown alongside travel time to a vulnerable site. Protecting a relay, opening a trade route and delaying a rival should all appear on the same map.

## Reproduction and limits

Run `node work/campaign/check.mjs` from this project with Node 22 and the sibling `../awesome_4x` checkout present. Compare stdout with [results.json](results.json). The [script](check.mjs) reads that checkout and uses its command API. It validates each final save and checks the archive against `docs/mechanics-depth/final-play/ui/actual-cycle27.json`. The opening image is `docs/mechanics-depth/default-campaign/ui/001-initial-default.png` in the same checkout.

Both scripted approaches use ASTERION, ODYSSEY, WATCH and seeds 0–4. The economic script aims for four worlds, trade and beacons, leaving defense to the starting fleet. The military script declares war on first contact and sends groups of at least three frigates toward known enemy colonies. These are deliberately narrow strategies. They illustrate timing and possible outcomes. They cannot estimate human win rates or prove an optimal campaign length. In the output, `battle` includes scouts, `duel` requires warships on both sides, `idle` counts closed turns with no order spent, and `null` means the event was unobserved.
