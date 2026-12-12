# Reinforcements and the early economy

**Keep the support rules. Keep the integrated Admiral-only escort priority recorded in `admiral.patch`.** I found no repeatable free movement, survey reward, gate prize or landing bypass. The strongest campaigns depend on their early build orders. Larger battles occasionally help, but a limit on combined fleets would miss most of that advantage.

## What worked

Across 32 Commander seeds and all three admirals, First Light alone won all 96 delegated opening battles at the home gate with 54 ships lost. Adding Wayfarer reduced losses to one. Sending all three fleets prevented every loss. Merging the same ships beforehand cost the same three orders and produced identical remaining hulls in each seed. Detaching and rejoining with the same lead wasted two orders. Changing which fleet leads changes the encounter seed. A scout, ark or both together without First Light never beat the watch in 288 trials.

On ASTERION the scout can survey a gate then withdraw. Tess gets 10 science and 1 XP once, spends a jump and an order each time and leaves the cache guarded. A low-tide attack with two fleets cost Idris 20 credits even after withdrawal. A tactical retreat spent all movement. A victorious ark still needs Living domes to land at the gate. BELLS-13 confirms that rescuing civilians can take a full colony from 8 to 10, even though natural growth stops at 8. That signal is consumed. The current discovery description explains this exception.

## How much does support add?

On 64 Commander seeds, settle a Foundry on turn 1, keep Wayfarer independent, commission frigates at Solace and begin the offensive on turn 6. The player won 51 without reinforcements and 54 with them. Sending all three fleets to the gate then settling on turn 2 also won 51 with support restricted to that first battle and 54 with support throughout. These two supported strategies exceeded 12 player ships in only three battles combined. BELLS-11 also produced a legal 18-ship deployment in a slower campaign. Two orders paid for two fleets. Saving and restoring produced identical outcomes.

Jobs can matter more. On the first 32 Commander seeds the gate convoy won 8 with Balanced everywhere and 27 after specializing. The same change did nothing to the delayed offensive, which won 30 either way. Bringing the scout indiscriminately in the ordinary offensive uses the last opening order that could commission a frigate. It won 6, against 24 when support started after turn 1.

## Admiral build order

During the first three turns, an Admiral rival with two colonies and military power under 52 gives a frigate priority over a further ark if it has the credits for both and no frigate underway. This is an opening policy. In 112 quiet starts every Admiral rival triggered it exactly once. Each consumed a normal order, 24 credits and 26 alloy. Explorer and Commander states were unchanged across 112 openings each. No new save fields.

| Player strategy | Existing wins / 112 | Proposal wins / 112 | Mean battles before → after |
|---|---:|---:|---:|
| Delayed offensive with support | 100 | 82 | 10.11 → 8.93 |
| Opening gate convoy | 103 | 96 | 8.21 → 7.77 |
| Ordinary offensive | 89 | 73 | 9.33 → 9.11 |
| Exploration with escort | 79 | 65 | 1.90 → 2.33 |
| Peaceful investment | 73 | 71 | 0.94 → 1.33 |

The delayed strategy won 41/48 before and 35/48 after on the initial seeds, then 59/64 and 47/64 on the holdout. The change also makes exploration harder. The ordinary offensive had 56 prompt recaptures instead of 35 across 112 campaigns. More aggressive shipyard staffing caused more churn and an emergency response only after spotting a threat had limited impact. Keep the narrower adjustment on Admiral.

## Evidence

From this folder run `sh live.sh` to refresh an isolated copy, then `node checks.mjs`, `node stress.mjs` and `node policy-check.mjs` for short checks. `sh reproduce.sh` runs the full comparison on that copy. Raw runs and source copies stay in ignored `dist/`. `source.json` identifies the reviewed sources. These are legal campaign commands and delegated Helm battles. The tactical retreat test uses a recorded manual order. UI behavior was inspected in source.

`campaigns.csv` reports paired scripted outcomes. The first Commander and Admiral groups use ASTERION and BELLS-1 through BELLS-31. The second Commander group uses BELLS-100 through BELLS-131. Admiral tuning used BELLS-200 through BELLS-247 and held out BELLS-300 through BELLS-363. The full comparison aggregates those same initial and holdout trials. The `group` strategy leaves the scout independent and `convoy` opens with all three fleets. `Bare` removes later support. `waitAll` merges early then supports later. Battles, turns, marks, captures and losses are means. Joint actions, attacks, prompts over 12 ships, unpaid crews and recaptures within one turn are counts. The scripts compare strategies and cannot estimate a human player's odds.

The later integrated snapshot in `current.json` also passed all six command checks and reproduced the opening battles, 18-ship deployment and AI policy checks. All 688 individual records from the proposed Admiral runs matched after the production forecast changes. To repeat the comparison after the full study, run `sh integrated.sh`. The refresh script extracts the unchanged baseline by reversing the tested escort patch only inside the ignored copy. The integrated check verifies the reconstructed source against the current files.
