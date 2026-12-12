# Two shifts on Tallis

**Two extra miners for two turns changed the winner.** In both campaigns, Mara kept all five ships at Seraph and won the defense of Tallis. The same person received the same story reward. The difference came from the people working at a Foundry colony while it was still growing.

The comparison uses [the default map with Mara on Commander](https://l3g5.github.io/awesome_4x_astras_take/#campaign=ASTERION&admiral=0&level=standard). I played each route through the browser with scripted mouse controls at 1440 × 900, then with touch controls at 390 × 844. Four fresh starts produced two identical pairs of [turn histories](pair.json). No save was imported and no game state was edited.

| Decision | Leave Tallis on Growth | Use Alloy on turns 9 and 10 |
| --- | ---: | ---: |
| Miners on turn 9 | 1 | 3 |
| Population on turn 11 | 7 | 6 |
| Population on turn 13 | 8 | 8 |
| Alloy on turn 15 | 75 | 91 |
| Start third beacon at 85 alloy | Turn 16 | Turn 15 |
| First network payment | Turn 19 | Turn 18 |
| Outcome | Lose the simultaneous finish on turn 23 | Win on turn 22 |

![At Tallis on turn nine, using the third mining position from a Foundry charter adds eight alloy at a cost of 36 growth.](desktop-alloy-tallis.webp)

A Foundry and an Extractor together give three mining positions. On turn nine the five residents could fill them if the two growers moved. The price was a slower sixth arrival. Both versions of Tallis still reached eight people on turn 13. The 16 extra alloy was just enough to start the last beacon a turn earlier.

A later start mattered because Veyr had beacons too. In the slower game, both networks finished together. Veyr won the tiebreak by 429 Legacy to 272. The old display showed equal bars with the tiebreak rule below the standings. Victory now shows the potential finish and current lead **above** the race, while the player can still act. Veyr had 358 on turn 21. The score can change.

<p align="center">
  <img src="touch-growth-race21.webp" alt="With Growth, Veyr already leads a projected simultaneous finish" width="300">
  <img src="touch-alloy-finish.webp" alt="The temporary Alloy priority led to victory on turn 22, with Daybreak still in service" width="300">
</p>

## Play the route

<details>
<summary>Full orders, including the ending</summary>

Start on ASTERION as Mara Voss at Commander difficulty. End each turn after the listed actions. The display names here correspond to what you can select in the game.

| Turn | Orders |
| --- | --- |
| 1 | Study Living domes. Set Solace to Growth, land Haven at Iris as an Academy and set Iris to Growth. In Personal voyage choose Follow the lamp. Jump First Light to Seraph, add Wayfarer and take command. |
| 1, Seraph | Select Wayfarer in Groups and set it to Escort Tempest. Keep First Light on Auto. Open the battle menu and Run plan. Give Daybreak the keeper’s shield and choose Field teams. |
| 2 | Build a Colony ark at Solace and a Laboratory at Iris. |
| 3 | Return both fleets to Solace. |
| 4 | Study Resonance theory. |
| 5 | Land the new ark at Tallis as a Foundry. Put Tallis on Growth. Build a Laboratory at Solace and an Extractor at Iris. |
| 6 | Build an Extractor at Tallis. Study Orbital works. |
| 7–9 | Build one frigate each turn at Solace. On turn 8 also start a Laboratory at Tallis, move Wayfarer to Iris and study Deflector fields. |
| 9 | **Branch here.** In Colonies → Tallis → Jobs, set Alloy or stay on Growth. Sign a trade pact with Veyr and study Asterion protocol. |
| 10 | Move First Light to Tallis, build an Orbital bastion there and trade with the Choir. |
| 11 | Return Tallis to Growth if needed. Build an Exchange at Iris. |
| 12–13 | Wait for research. |
| 14 | Study Phase drives. Promote Mara to Trade envoy. Start beacons at Solace and Iris. |
| 15–16 | Study Capital hulls on turn 15. Start the Tallis beacon as soon as you can afford it. Make peace with Khar on turn 16. |
| 17 | Study Prism arrays. Bring First Light back to Solace. |
| 18 | Build an Orbital bastion at Iris. |
| 19–23 | Check Victory, cover the payments and delegate the defense at Tallis when the Choir attacks. |

Why return the fleet? In other runs Khar exploited an undefended Solace. Six turns of peace let First Light leave Tallis. Its bastion and beacon held against the Choir. The tradeoff happened to suit this map and these orders. An earlier war, more ships, or even skipping the Exchange can change the result.

</details>

## Reproduce

Run from the project root with its npm dependencies and Playwright Chromium installed. The second command serves only the built game.

```sh
npm run build
node_modules/.bin/vite preview --host 127.0.0.1 --port 4282 --strictPort
```

In another terminal, run the four journeys and compare the results.

```sh
node work/evidence/journey.mjs
node work/evidence/compare.mjs
```

The [browser driver](journey.mjs) reads the local campaign after each turn, selects the visible controls, and records actions and images in its ignored `dist/` directory. The [comparison](compare.mjs) checks matching actions and outcomes between devices, validates the turn-21 save and writes [the timeline](pair.json) and [the tiebreak fixture](tie.json.gz). The latter is also used in the [browser tests](../../tests/strategic.spec.js). The phone is emulated. The results demonstrate one strategy on one map. Other settlements and build orders call for different priorities.

The faster [planning script](plan.mjs) uses the campaign functions directly. Try `node work/evidence/plan.mjs --exchange`, then add `--miners`. Omitting the Exchange frees enough alloy for the earlier beacon even with uninterrupted growth.
