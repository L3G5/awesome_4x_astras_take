# Three moments to command

I recommend these as optional, repeatable challenges. Each starts paused with a decision already on screen. One asks for a fleet target, one asks which crew to get home, and one asks for two simultaneous moves. No campaign state, special controls, new ship stats or new combat rule is required. Folio starts with a damaged hull.

**Show the goal separately from victory.** In all three cases, handing the battle to Auto can win the engagement and miss the assignment. A report that simply says “Victory” will make the challenges confusing. Display the goal with the opening brief and put the mission verdict beside the normal result. Retry should return directly to the handoff, with the hint available on request.

## Playtest and solutions

These are spoilers. The player-facing copy and gentler hints are in [drills.js](drills.js). Times in the table count from the start of the recording.

| Challenge | Handoff | Inherited orders | Auto | Successful orders |
|---|---:|---|---|---|
| A Narrow Window | 5 s | Win at 32.17 s | Win at 28.40 s | Clear the lane at 20.87 s with all four ships |
| The Last Atlas | 4 s | Folio lost | Folio lost | Folio escapes with 22 hull. All six crews survive a win at 28.93 s |
| False Tide | 26 s | Lose 0–52 in under four more seconds | Win by elimination, 0–48 | Win by control 52–49 at 79.53 s |

### A Narrow Window

The clock reads 1:45. The crossing closes at 1:25. Both enemy defenses have just activated. Keep the whole fleet selected and choose **Targets → Loom**. The frigates focus on the carrier while the closer cruiser absorbs less of their attention. Focusing the cruiser instead looks sensible and misses the deadline by 0.93 seconds. Fleet Overcharge alone also misses it. The deadline uses the same whole seconds shown by the countdown.

### The Last Atlas

Folio is keeping an obsolete appointment with the relay. Select **Folio → Menders → Retreat**. Issue both orders while paused. Either order works first, and the remaining ships can stay on Auto. Retreat alone loses Folio while she turns. Withdrawing the whole fleet saves everyone but concedes the engagement. The successful recording has one escape and five ships still in the field.

### False Tide

Both enemy relays are scoring and the score is 0–44. Trigger **Abilities** with the whole fleet selected. Choose **Groups → Alpha → Select ships**, then **Targets → Relay A**. Repeat for Bravo and B, then resume. Use the ordinary Move offered by Targets. Advance stops at contact, leaving both relays to the opposition. Crossing the wings can win by elimination but leaves the warning unsent.

The two scout boosts buy time. Using only those boosts with the correct wing orders still loses 2–52. Adding either the two carriers' Renewal or the two cruisers' Bulwark wins 52–49. This leaves room to discover other solutions. The easiest successful plan loses four crews. The player can keep commanding after the initial split. With default hull alerts, simply resuming after each warning still succeeds.

## Host contract

After the game's existing `await initHelm()`, [drills.js](drills.js) exports the ordered `DRILLS` array, `drillRecord(id)`, `startDrill(id)` and `gradeDrill(id,result)`. The IDs are `window`, `folio` and `signal`. The caller can launch a fresh attempt or watch the original timeline first.

```js
const { drill, original, tick, config, sim } = startDrill(id);
const practice = { original, tick, sim, retry };
// Use the existing paused practice screen with config and practice.
// At the end, pass its ordinary describeBattle(config, sim) report.
const { passed, detail } = gradeDrill(id, result);
```

For retry, call `startDrill(id)` again or `practiceBattle(original,tick)`. The recording includes the opening command at tick zero. No false result or duplicated physics snapshot is required. The helper plays the inherited orders through the natural finish, then uses Practice here to reconstruct the starting moment. The player may issue multiple orders at that tick. Grading examines the final outcome, so it accepts any successful approach.

## Checks

* [30 scripted comparisons](comparisons.jsonl) cover the inherited timeline, Auto, delegation, solutions and plausible mistakes. The scenarios use three fixed seeds under Helm version 2. The plans are chosen for the decisions they test. They do not estimate player win rates.
* [14 Node tests](drills.test.mjs) cover all named plans, the exact countdown boundary, isolation, repeatability, rewind and successful replay at 0.5×, 1×, 2× and 4×. Repeating the comparison script produced identical output.
* [Three Chromium touch runs](touch.jsonl) used the existing Practice battle at 360 × 740, display scale 2. The solutions required two, three and eleven taps respectively before speed and playback controls. At 4×, hull warnings interrupted play once, once and four times. After tapping Resume each time, the battles ended at ticks 626, 868 and 2386, exactly matching Node. The [fixture](touch-entry.js) mounts the existing battle controls directly. It does not test future lobby, retry or grading screens. Hardware phone performance was outside this check.

From this folder, use the project's existing dependencies. The optional touch check bundles into memory and serves no port. BROWSER_PATH can select an existing Chromium executable.

```sh
node drills.test.mjs
node compare.mjs > comparisons.jsonl
node touch.mjs > touch.jsonl
```
