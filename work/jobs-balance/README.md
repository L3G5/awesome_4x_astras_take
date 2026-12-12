# Population jobs in campaign play

**Keep the proposed rates and prices.** Balanced averaged 19.65 turns against 20.52 for the passive economy. The first three colonies arrived on the same schedule for investment and exploration. Neither players nor rivals missed payroll in the 1,600 baseline and proposed-rate campaigns. A payroll emergency is still possible in a deliberately overbuilt fleet.

## Campaign results

Each cell counts wins across the same 40 Commander seeds. Investment uses Idris, exploration uses Tess, and the offensive and delegated planners use Mara. Each script delegates battles. Both passive and staffed variants include the emergency landing fee waiver and the construction slot correction. Staffed rivals use Balanced.

| Player policy | Investment | Exploration | Offensive | Delegated | Wins / 160 | Job changes per campaign |
|---|---:|---:|---:|---:|---:|---:|
| Passive baseline | 27 | 30 | 10 | 13 | 80 | 0 |
| Balanced | 28 | 28 | 11 | 16 | 83 | 0 |
| Growth | 27 | 33 | 14 | 12 | 86 | 6.4 |
| Research | 29 | 27 | 10 | 15 | 81 | 5.9 |
| Alloy | 28 | 27 | 7 | 10 | 72 | 6.0 |
| Construction | 24 | 22 | 26 | 12 | 84 | 6.2 |
| Credits | 22 | 16 | 8 | 2 | 48 | 5.6 |
| Specialize colonies | 24 | 25 | 29 | 13 | 91 | 10.9 |
| Specialize from turn 6 | 27 | 29 | 18 | 11 | 85 | 10.2 |
| Manual | 26 | 30 | 24 | 11 | 91 | 42.5 |

Specialization uses Growth below four people, Construction at yards, Alloy at Foundries and Research at Academies until the technology tree is complete. Manual fills two grower jobs, prioritizes active construction, then weighs brokers, researchers and miners. It often requires several changes per turn. The simpler policy tied it overall. Small differences here are descriptive. These are scripted trajectories with fixed admirals and build orders.

**Early offense is where specialization matters most.** On turn 1 at Solace, two engineers lift construction from 8 to 14. A frigate costs 13 work. Construction won 13/16 offensive trials in the first group and 13/24 on fresh seeds. Lowering engineers to +2 won 5/16 and 8/24, close to Balanced at 5/16 and 6/24. The original bonus lets an offensive opener compete with peaceful strategies. Permanent Construction sacrifices exploration wins and cash.

**Credits work well as a temporary rescue.** On the turn 13 payroll save from the earlier audit, Balanced loses Peregrine. Credits saves the veteran and leaves 3 credits, costing eight alloy and three science. Five clerks plus a researcher preserve science and finish with 1 credit. In ordinary play, keeping every colony on Credits holds turn 10 science to 42 against 60 Balanced and 73 Research. Growth lifts turn 10 population to 24.6 from 17.8 Balanced. The passive economy had 17.5. The Research policy completed all technologies in 99/160 games. Encourage reassignments then.

## Feedback

- Show the effect of a draft even when no jobs change. Research on opening Solace is already full. Across 10,436 Balanced colony observations, switching to Research would leave output unchanged 30% of the time. Construction lacks positions in 37% and already fills available positions in another 22%. Hypothetically adding an Exchange at current staffing raised income by 6, 9, 10 or 13. `choices.json` ignores affordability and slot availability for these marginal comparisons.
- The integrated snapshot understated work in its completion estimate when Orbital works finished. In ASTERION with Idris, settle Iris under an Academy and start Living domes on turn 1. Start Orbital works on turn 3, a Laboratory on Iris on turn 4 and a frigate at Solace on turn 5. Both complete next turn. A switch to Credits on Iris delays the technology and the lab. `timing.patch` makes both estimates use the technology completing under the draft. `timing.json` records the before and after. The integrated correction passed both branches.
- The integration check matched all recorded fields in 480 campaigns for Balanced, specialization and Manual. `integration.json` fingerprints the tested modules. It covers the rules and commands. No browser interaction was simulated.

## Reproduction

Use Node 22 from this folder. `sh reproduce.sh` extracts commit `0889b7b` and applies the two common corrections to disposable copies in ignored `dist/`. The candidate is frozen as `original.js`. The first seeds are ASTERION and FREIGHT-1 through FREIGHT-15. GARDEN-100 through GARDEN-123 form the holdout. Each resolution checks cash and beacon forecasts after rival actions.

`outcomes.csv` separates initial and holdout wins. Milestone times average only campaigns reaching them. `trajectory.csv` averages each turn across campaigns still resolving an economy update, with population, output, cash, markets, technology, military and trade. `asterion.csv` preserves individual examples. `cases.mjs` checks repeated free assignment, the payroll save and a synthetic Living domes growth boundary.

After reproduction, `sh integrated.sh` checks a fresh local copy against the candidate. On the pre-correction snapshot, `sh timing.sh` creates the timing proposal and evidence. On a corrected tree use `sh live.sh` and `node timing.mjs --check`.
