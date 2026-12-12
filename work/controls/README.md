# Broken Tide controls

The highest-cost mistakes I could reproduce in 0.9.0 were fixed in the 0.10.0 snapshot. The biggest remaining keyboard gap is steering a ship to open space.

These were scripted Playwright runs in Chromium 148.0.7778.96. Desktop used 1366 × 768. Phone runs used emulated touch and viewport sizes. Larger text means a CSS `text-size-adjust` override on the test page. No people or physical devices participated.

## Where controls still get in the way

1. **Try Blackout entirely by keyboard.** Start the skirmish and press M, V. Targets offers eight enemies to focus and seven friendly ships to select. Enter sends the whole fleet after the first enemy. There are no relays, so the list lacks a destination for Move. Arrange has the same limitation. Give an explicit movement command a keyboard cursor. Arrow keys could steer it, Enter commit and Escape cancel. Keep ordinary arrow-key panning outside that mode.
2. **Flight school starts a long way from Daybreak.** Tab forward from the newly deployed lesson to the named scout. It took 33 presses in both builds. On keyboard entry, focus Daybreak’s roster button and leave selection to the player. The rest of the lesson worked by keyboard, including the automatic pause at first contact, focus fire and a delegated finish.
3. **Very small screens still crowd the lobby.** On 320 × 568 at 150% text, Flight school and Deploy fleet were 129 px wide. Their contents measured 145 and 141 px. The labels touched. The two controls remained tappable. Hide the decorative icons or stack these two buttons at that width. The Orders count also wrapped above the navigation.

## What the replayed inputs showed

| Input | 0.9.0 · c4bcc1bb455b5922 | 0.10.0 · 5582730dcf9e614e |
| --- | --- | --- |
| Keyboard campaign opening | 21 Tabs from Begin campaign to the colony prompt, then 6 from Jump to Settle | Both received focus immediately. Founding the colony focused Research. |
| Tab to Hold, Enter, V Enter, Q V ↓ Enter, Space | All five routes cleared to Hold. Battle stayed paused. | Battle began with Move plus one waypoint on all five ships. |
| Hold Enter on Engage at Seraph for 520 ms, then one repeat | First Light withdrew. The move and order stayed spent. | Focus stayed on the battle title with the encounter pending. |
| Tap Engage twice in the same spot | Seven immediate delegations in 22 cases | All 22 retained the encounter prompt. No battle resolved. |
| Tap Take command twice | Three of eight trips put all four ships into Retreat | Orders stayed on Auto in all eight. At 667 × 375 and 150% text, Formation still opened. |
| Shift 14 px while touching Daybreak | All five ships took a Move order in all four layouts | All four selected Daybreak. Canceling a gesture issued no order. |
| Switch OS to reduced motion after first visit | Motion stayed enabled after reload | System followed the change immediately and on reload. Full and Reduced overrides worked. |

The repeated Engage test waited 120 ms between touch actions. Captured clicks were 133–186 ms apart across the two builds. At 390 × 844 and 150% text the second touch at (320, 730) landed over Delegate. The same placement in 0.10.0 left the decision open. A separate double-tap test on Begin campaign preserved an existing save in all 14 updated-build cases.

With the mouse, a right drag over Seraph panned safely. A right click sent the selected fleet into the encounter and locked Undo. Escape left that decision pending. After taking command, Escape canceled the delegation confirmation and a second Escape restored focus to battle options. Ctrl+Enter advanced the campaign with a focused button and Ctrl+Z reversed research. The updated game migrated old reduced-motion values of true to Reduced and false to System.

## Reproduce

From the project root, use Node 22 with the project dependencies and Playwright Chromium installed.

```sh
node work/controls/freeze.mjs
node work/controls/check.mjs
```

The first command builds a private copy of current source. The second serves that copy on loopback port 5372 and closes each preview before the next test. Use `CHROMIUM_PATH` for an alternate local executable. Screenshots, build output, raw traces and `summary.json` stay in the ignored `.cache/` folder. The [phone tests](phone.mjs) played the colony and lesson setup at 390 × 844, 320 × 568, 844 × 390 and 667 × 375 with 100% and 150% text. All eight completed in both snapshots. The [repeat tests](repeats.mjs) include additional viewport sizes and 125% text.
