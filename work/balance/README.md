# Early campaign playtests

These are **development builds**. Each JSON file records the first 16 hex digits of the SHA-256 digest for the campaign modules, scenarios, Helm, and test scripts. A nonempty `changed` list means files changed during that run. Use a fresh run to evaluate a release.

## Findings

[After the trade fix](cooldown.json) · 32 standard campaigns on Helm `17a3cec8f862b261`, actions `52acfa68b0486507`. The [regression](regressions.mjs) confirmed preview purity and truce preservation. Trade canceled on turn 5 reopened on turn 8. Economy won 8/8 with no battles. Exploration won 7/8, with just the opening Warden battle in each game. Both military scripts won 2/8. Of 280 invasions, 151 met only a generated scout and all 151 succeeded. The two remaining issues to test in person are repetitive defense prompts and the lack of pressure on a peaceful beacon race.

[Initial suite](initial.json) · 96 campaigns on Helm `749a6896ae5f5f23`. Scout behavior and diplomacy were still evolving. The standard runs showed a sharp divide in battle frequency.

| Standard approach | Player wins / 8 | Mean end turn | Mean player battles |
| --- | ---: | ---: | ---: |
| Mara, rival planner | 3 | 23.5 | 21.1 |
| Idris, three-world economy | 8 | 18.8 | 0 |
| Tess, gates and surveys | 8 | 20.9 | 1 |
| Mara, early offensive | 2 | 14.0 | 13.4 |

1. **Stop the immediate trade renewal loop.** In ASTERION the Choir, Khar and Veyr canceled during alignment on turns 15, 16 and 17. The economic script bought passage again on 16, 17 and 18. It won on turn 19. Give both sides time to react to a cancellation and display the renegotiation date. Preserve any longer peace truce.
2. **Reduce one-sided interruptions.** Of 688 player-facing invasions across all difficulties, 377 met just a generated scout garrison. All 377 fell in simulation. Allow optional delegation, with the consequence shown in the next report. In 43 instances a world changed hands again within one turn. Encourage holding a new conquest, especially a beacon, before moving the whole fleet onward.
3. **Space out promotions.** The final skill was chosen by turn 10 in 77 of 96 campaigns. Keep the first skill early and test a later third threshold. No sampled campaign reached the Legacy turn limit.
4. **Preserve deterministic interrupts.** All 96 runs finished within the action cap. In each of the 74 campaigns with a battle, a JSON round trip of the first encounter reproduced the same post-battle state. No illegal order, negative resource or duplicate live ship ID was observed.

[Trade comparison](trade.json) · 64 standard campaigns on Helm `17a3cec8f862b261`. Only the player's willingness to send aid or sign pacts changed. Each cell is wins out of eight.

| Player policy | Idris | Tess |
| --- | ---: | ---: |
| Always renew | 8 | 8 |
| Wait three player turns after cancellation | 7 | 6 |
| One pact per rival | 5 | 3 |
| No trade or aid | 1 | 1 |

A voluntary wait covers three player decisions after noticing cancellation. An engine cooldown based on the canceling faction's own turn may differ. At alignment 1/5 the unrestricted economic runs held 345–576 credits and earned 121–140 per turn before the 25-credit fee. Modest fee increases alone would leave these runs well funded.

## Reproduce

```sh
node work/balance/run.mjs standard calm fierce > work/balance/current.json
node work/balance/trade.mjs > work/balance/current-trade.json
node work/balance/regressions.mjs
```

Seeds are ASTERION, ODYSSEY, WATCH and strings 0 through 4. The [strategies](style.mjs) use the live campaign command API and delegate battles to Helm. The optional trade filter was added after the initial suite. These narrow scripts combine leader and strategy, so the outcomes cannot establish human win rates or isolate the value of each leader.
