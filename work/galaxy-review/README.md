# Playing the campaign on desktop and phone

## What the player learns

The opening choice pays off on the first turn. Iris offers 6 science and 2 alloy. Tallis reverses those yields. A charter gives either world a specialty, so the player can reinforce the difference or compensate for it. At Seraph, four surviving names carry back into the campaign. The admiral’s service record explains exactly where the first five XP came from. Keep those connections visible.

The most revealing test was a three-colony plan with Idris Vale on the default ASTERION seed. We chose an Academy for Iris, built a second ark, settled Tallis with a Foundry on turn 4 and invested in laboratories, trade and Asterion protocol. We kept First Light at Solace and delegated any interceptions.

| Difficulty | What happened | Implication |
| --- | --- | --- |
| Explorer | All three beacons started on turn 12. Alignment advanced from 1/5 on turn 16 to victory on turn 20. Only the three starting systems had been surveyed. | A new player can win close to home. Watch whether repeat players skip exploration. |
| Commander | Khar took Iris. Peace on turn 10 and trade on turn 15 bought time. We built only two beacons and Khar won by alignment on turn 25. | Protecting a third colony matters. Make hostile movement and rival beacons easy to locate. |

Both results persisted across reload on desktop and phone. These two outcomes from a single plan on one seed show how difficulty can change the stakes. They cannot establish a win rate or an optimal strategy.

## Findings by player impact

| Priority | Reproduce the observation | Acceptance check |
| --- | --- | --- |
| High | On desktop, Tab to Research and press Space. This originally ended the turn and discarded unused orders. | **Verified fix.** Research opens. The turn and orders stay unchanged. |
| High | Tap Seraph without selecting a fleet. Engage and then Withdraw. The jump and one order stay spent. Undo history clears. Originally, the collapsed sheet hid the fleet and cost. | **Verified fix.** The phone shows First Light and 1 order before engagement. Tapping Seraph again after withdrawal shows No jumps left. |
| High | Send the ark to Iris, end the turn without settling, then compare Tallis. The first hop returns to Solace. Originally, the action appeared to promise arrival. | **Verified fix.** Both phone orientations show two jumps, the first stop and the first jump price. The landscape comparison now shows both actions and both yields without scrolling. |
| Medium | On Explorer, end turn 16 without spending. The header showed 183 credits and +91. Turn 17 began with 249 after the automatic 25-credit beacon payment. | **Verified fix.** The header and Economy now show +66. Economy lists the payment. The replay checks that 183 + 66 matches the next balance of 249. |
| Medium | At 844 × 390 open the Battle of Seraph preview. The diagram and ship counts fill the body. The objective, fallback and withdrawal cost require scrolling below the visible edge. | Show the relay target and fallback next to the decision, or reduce diagram height. Check the opening before touching the panel. |
| Medium | At 390 × 844 Meridian lies under the map tools near (368, 578). Its center also misses at 320 × 568. | Reserve the tool strip in the initial camera framing. Verify the center of each onscreen prospect selects it. Dragging the chart already works. |
| Lower | Open Research in portrait. Two locked Travel upgrades follow Phase drives before the next available project. The first view favors Travel. | Offer a short list of available projects or links to the four branches. Preserve access to the full prerequisites. |
| Lower | Lose the last settlement. Results explain elimination, with no direct route to the final log. | Include the turn, last lost world and a way to review the decisive battle. |

The revised turn and construction notifications also leave stockpiles visible. In the Carina test, deferring **The last observatory** left an Investigate action on the selected world. Reopening it and choosing **Steal a glance** awarded 42 science immediately.

## Reproduce

Use the project dependencies and Playwright Chromium. Start `npm run dev` from the repository root. In a second terminal run any route below.

```sh
node work/galaxy-review/play.mjs
node work/galaxy-review/play.mjs --detour desktop portrait landscape
node work/galaxy-review/play.mjs --survey desktop portrait landscape
node work/galaxy-review/play.mjs --story desktop portrait landscape
node work/galaxy-review/play.mjs --beacons desktop portrait
node work/galaxy-review/play.mjs --beacons --standard laptop portrait
```

The default route settles Iris, commissions a laboratory, undoes and reissues it, takes command at Seraph, orders Advance, redirects Tempest, resumes, pauses, delegates the remaining fight, promotes the admiral, reads the archived report and resumes turn 4. The script checks all four unit orders and the paused clock. The detour checks keyboard focus, route changes and withdrawal. Survey covers panning, rotation, fleet naming, detachment and undo. Story follows Carina and the campaign through defeat without investing in reinforcements. Beacons follows the economic plan above.

The six initial runs used Chromium 148 with mouse input at 1440 × 900 and 1280 × 720, plus touch emulation at 390 × 844, 320 × 568, 844 × 390 and 667 × 375. Optional screen names are `desktop`, `laptop`, `portrait`, `compact`, `landscape` and `small`. Screenshots go to `galaxy-review` in the system temporary directory. Each route starts from a fresh browser context. An installed Chromium binary can be selected with `CHROMIUM_PATH`.

Inputs use visible buttons, pointer events, touch gestures and keyboard navigation. Playwright can scroll a control into view automatically, so evaluate first impressions using the screenshots taken before the action. Touch emulation leaves physical thumb reach, browser chrome, mobile Safari and real-device performance untested.
