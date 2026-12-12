# Colony jobs in Broken Tide

**Keep the job rewards and the current priorities.** The same seven-turn opening on 0.11 and 0.12 produced identical recorded results on desktop and phone. A follow-up on 0.13 verified the improvements below.

## What earned the extra person

On ASTERION with Idris, Solace began with two clerks, a miner and a researcher. There were two good ways to bring the fifth worker forward.

| Turn 1 at Solace | Growth | Next person | Credits | Science |
| --- | ---: | ---: | ---: | ---: |
| Balanced | 24 | 5 turns | 12 | 8 |
| Growth priority | 60 | 2 turns | 10 | 5 |
| Assign both clerks to growing | 60 | 2 turns | 8 | 8 |

I founded an Academy on Iris, studied Living domes, ordered an Exchange at Solace and chose Growth on turn 2. On turn 3 the new worker and Exchange arrived together. One of the two broker jobs filled. On turn 5 the sixth worker opened a building slot. I used it for a Laboratory. By turn 7 I could staff its last research position by giving up one engineer. That raised science from 13 to 16 and cut construction from 18 to 15.

## Findings on 0.11 and 0.12, in priority order

1. **Reconcile the growth forecasts.** On turn 2 the accessible name in Colonies said four turns to the next person. The inspector and Jobs said two. Living domes was due. Use the same [forecast](../../src/campaign/employment.js) in [the colony list](../../src/galaxy/holdings.js). The technology doubles base growth. Two growers take 60 to 84, so the research description overstates its effect.
2. **Remember a manual draft until Apply or Cancel.** From Balanced, add two growers, preview Credits, then try to return to Manual. Its option is disabled. The player must rebuild the draft. A saved manual plan also needs to keep its latest edits while comparing.
3. **Keep payroll visible beside Apply on short screens.** On the [turn 13 save](../economy/crew.json), opening Review jobs showed the risk on 390 × 844. On 740 × 360 and 320 × 568 the warning and the effect of choosing Credits were below the fold. Credits plus one researcher preserved all eight science and kept Peregrine with one credit left on turn 14. A short “5 short” changing to “Payroll covered” would show when to stop adjusting.
4. **Replace the generic automatic staffing hint at milestones.** Flag the building slot at six and the switch from Growth to Balanced at eight. At eight the panel still says jobs will fill as you grow. Eight is the natural growth limit. In [seed 22](ark.mjs), accepting ark passengers raised Solace from eight to ten on turn 7 in both builds. Keep that exception and mention it in the decision.

## Follow-up on 0.13

The Jobs panel restored the manual draft on both devices. Both growth labels gave two turns. After switching to Growth, the forecast correctly predicted all five turn 3 outputs with the Exchange and Living domes arriving together. It also predicted the turn 5 building slot. The full colony now explains the natural limit and the rescue exception. Both short screens showed “5 short” changing to “Pay covered” beside Apply. All three phones kept Peregrine.

## Design context

[Soren Johnson’s Old World notes](https://www.designer-notes.com/old-world-designer-notes-6-citizens-and-specialists/) describe the chore of revisiting cities to optimize small timing differences. [Civilization VI player Stormwinds](https://steamcommunity.com/app/289070/discussions/3/3409804177173154548/) values automation with occasional overrides. Both support keeping priorities useful. In the [existing scripted comparison](../jobs-balance/), specialization and manual play each won 91 of 160 campaigns. Specialization averaged 10.9 changes against 42.5 for manual.

[Eladrin’s Stellaris diary 370](https://store.steampowered.com/news/posts/?appids=281990&enddate=1740657653&feed=steam_community_announcements) distinguishes available jobs from the workforce filling them. [Players Ryika and Maya-Neko](https://steamcommunity.com/app/281990/discussions/0/684113723162497300/) describe how opening new specialist jobs can drain other work. Solace’s Exchange preview already helps. At four people the building adds three credits and replacing two clerks with brokers adds six more. Showing that breakdown would explain the displayed gain of nine.

## Reproduce

These were scripted Chromium 148 sessions with emulated touch. The [opening](play.mjs) used real controls on 1366 × 768 and 390 × 844, including Undo and reload. The [payroll test](pressure.mjs) loaded a repository save in an isolated 0.12 browser profile. The ark test used legal campaign commands in Node.

Run with Node 22 and project dependencies. These commands build private snapshots, serve each on loopback port 5387 and store results and screenshots in ignored `.cache/`. The historical run reads revision `5d23c90`. The measured snapshots were `2b3f3af52733d9c2` for 0.12 and `b2bedecc0f106d2d` for 0.13. A fresh run reads current source. Add `--recheck` to each current source command to preserve an earlier run.

```sh
node work/jobs-review/freeze.mjs
node work/jobs-review/play.mjs
node work/jobs-review/pressure.mjs
node work/jobs-review/ark.mjs
node work/jobs-review/freeze.mjs --v11
node work/jobs-review/play.mjs --v11
node work/jobs-review/ark.mjs --v11
```
