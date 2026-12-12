# Fleet battle usability review

A Playwright review of the development build of *Asterion · Broken Tide*, using real menu controls, keyboard input, pointer drags, touch taps and Chromium touch gestures. The observations below record the build at the time of the review. The probes also work as a way to check subsequent changes.

**The revised battle loop passed the command, touch and campaign checks.** The first pass exposed accidental fleet orders and missing control feedback. The release candidate addressed every priority finding below.

## Retest after control changes

- Both Chromium and Firefox now keep the Battle paused dialog open after Escape. Escape also canceled targeting without opening an extra dialog.
- Chromium kept all three Alpha ships selected and on Advance after dragging a friendly. The minimap tap left all five ships on Auto. Nearby enemy taps at both tested distances respected an explicit Move.
- In Winter Crossing, selecting Charlie revealed a selected roster card and a compact summary showing four ships. No starting ship center sat behind a camera button at 320 × 568. The new speed menu worked on the phone.
- At 320 × 568, 844 × 390 and 1366 × 768, I cleared a staged selection, chose ships 1 and 12 across wings, checked that Cancel preserved the original selection, then saved and recalled the pair as group 9. Only those two received Hold. Opening Groups mid-battle stopped the clock and applying a new selection resumed play.
- In the 36-ship test, a persistent alarm named Peregrine at 10 hull. Tapping the alarm after the transient toast expired selected the damaged ship. Reopening the custom editor kept both fleets at 18 ships. Campaign save, reload, withdrawal and settlement passed again.
- The adjusted phone layout moved relay A to (110, 333). The taps at (110, 333) and (111, 333) now **both won 52–44 in 1:32** with three survivors. Delegating still lost 0–10. This preserved the effect of the player's decision and made the center tap repeatable.

Remaining concerns are keyboard-only destination entry and the global Space shortcut. At 320 × 568, the withdrawal toast briefly overlapped the critical alert and the group slot selector truncated the end of “9 · Wing 9 · Empty.” Consider suppressing ordinary toasts during a critical alarm and shortening slot labels. The controls still worked.

## First-pass findings and recommended changes

| Probe | What happened | Recommended change |
| --- | --- | --- |
| `precision` | In First Contact at 390 × 844, select the fleet, choose Auto, zoom in twice and tap the minimap center. All five ships switch to Move beneath the overlay. | Handle minimap input before battlefield taps. Recenter the camera or absorb the input. No ship order should change. |
| `touch` | Select Alpha and Advance, then drag Daybreak to the relay. Selection shrinks from three ships to one and Daybreak gets Move. Tapping the destination directly correctly advances the group. | Preserve the pending command and group when dragging a selected friendly. Keep direct single-ship dragging available outside a pending order. |
| `precision` | In First Contact at 390 × 844, choose Alpha and Move. Tapping 25 CSS pixels below the first enemy scout gives Move. Tapping 21 pixels below gives Focus to all three. | Give explicit Move and Advance precedence over automatic target inference. Reserve the larger enemy hit area for Focus and taps made without a pending command. |
| `keyboard` | Escape opens and immediately closes Battle paused in Chromium and Firefox. The event sequence included a native cancel on the new dialog. During combat time still stopped. With an order pending, Escape correctly canceled targeting. | Prevent the default Escape action before opening the dialog. Check that one press opens it and the next closes it. |
| `layouts`, `precision` | During Escort at 375 × 667 the cue only says “Deployment.” The expected target prompt, selection detail and per-ship order text are hidden. At 320 × 568, selecting Charlie leaves all four of its ship cards offscreen. | Keep one compact prompt, such as “Charlie · 4 ships · Pick a friendly to escort.” Scroll the first selected card into view. Add an overflow cue to the wing list. |
| `large` | In an 18 vs 18 battle on 320 × 568, I selected the last ship and sent it home. Critical pause named Peregrine, offscreen at the other end of the roster. Selection was empty and the order buttons were disabled. The alert is transient. | Keep the reason visible until the user resumes. Make the alert select and reveal the damaged ship, preserving the current selection until the player taps it. |
| `precision` | At 320 × 568, the Winter Crossing enemy centered at (276, 289) was behind Zoom in. Tapping the ship with Focus active zoomed the board. | Move the camera strip into the empty bottom margin on short portrait screens. Reserve its area when fitting the board. |

## First-pass relay experiment

I replayed Winter Crossing through the touch UI at 390 × 844. I disabled critical auto-pause, used 4× speed and left every ship except Alpha on Auto. In the two manual runs I sent Alpha to relay A in the default line formation before pressing Begin. There were no subsequent orders.

| Opening | Result | Time | Score | Blue survivors |
| --- | --- | ---: | ---: | ---: |
| Delegate immediately | Defeat by elimination | 1:22 | 0–10 | 0/12 |
| Alpha moves to (97, 347) | Victory by control | 1:32 | 52–44 | 3/12 |
| Alpha moves to (98, 347) | Defeat by elimination | 1:20 | 37–28 | 0/12 |

Both taps were inside the same small relay symbol. This is one deterministic scenario. It demonstrates how much a wing can influence an encounter and why two seemingly identical mobile commands can feel inconsistent. Consider snapping taps near the center of the symbol to the exact beacon center. Keep the outer parts of the capture circle available for precise positioning. The `relay` probe replays this comparison.

## What worked

- **Desktop command flow.** In Chromium and Firefox, boxing two ships, issuing Advance, Shift-clicking a third, assigning and recalling group 5, picking Wedge and right-dragging for facing produced the intended selection and orders. Individual Focus and Escort left the rest of the fleet alone. A formation change during combat paused time and restored play on return.
- **Touch.** Direct taps, selecting a friendly via the roster for Escort, rotating the viewport, activating an ability, opening the guide, delegating and rematching worked. A two-finger pinch in Chromium preserved existing orders. Both overflow strips responded to swipes.
- **Campaign.** From the default opening I sent First Light to Seraph. Saving from combat, reloading and continuing reproduced deployment as the warning promised. I ordered Tempest to retreat, canceled delegation once, then confirmed. The report listed Tempest as escaped. The fleet dock showed two survivors in Seraph and one ship in First Light · B in Solace. Entering and leaving a standalone skirmish preserved the dock.
- **End states.** A full retreat gave a withdrawal report with five survivors. The custom battle editor enforced both 18-ship limits. The 36-ship engagement reached an after-action report without script errors.

## Learning and accessibility observations from the first pass

- Give a new touch player a short first action. “Fleet selected · Tap space to move or red to pursue” would fit where the phase badge sits. The lobby also hides difficulty on small screens. A difficulty word beside the scenario name would help a first-time player choose.
- The keyboard shortcuts are useful for frequent orders. A focused Hold button followed by Space starts combat. Enter activates Hold. Consider respecting Space on focused controls reached by keyboard, or explain the global time shortcut. The canvas has no keyboard focus stop. I could not place an arbitrary destination or pick an enemy with the keyboard alone. A relay and enemy picker would cover many common commands.
- Add a touch control to build a custom selection across wings. On desktop, assigning group 6 in First Contact worked, but the visible group list still contained only Fleet, Alpha and Bravo. A transient confirmation is easy to miss.
- Display at least a short description of a selected ship’s ability before activation on a phone. The ready button inherits a desktop “E” shortcut, and the ability counter can overlap the icon on very small screens.
- Keep the last custom setup available for editing. Change battle followed by Custom battle reset my 18-ship fleets to 6 per side. Rematch already provides an immediate replay.
- A dashed course line sometimes crosses the center of an asteroid. The simulation steers around cover. A bend at the first waypoint would help players anticipate delays.

## Viewports and frame timing

The following first-pass Winter Crossing deployments used 12 ships per side. The card and group counts include only fully visible buttons before scrolling. The revised mobile layout replaces the scrolling wing list with Fleet and Groups buttons.

| Viewport | Board area in CSS pixels | Visible cards | Visible group buttons |
| --- | --- | ---: | ---: |
| 1440 × 900 | 1440 × 640 | 8/12 | 3/4 |
| 1024 × 768 | 1024 × 527 | 8/12 | 3/4 |
| 390 × 844 | 390 × 598 | 4/12 | 2/4 |
| 375 × 667 | 375 × 421 | 4/12 | 2/4 |
| 320 × 568 | 320 × 322 | 3/12 | 2/4 |
| 844 × 390 | 844 × 261 | 8/12 | 3/4 |
| 667 × 375 | 667 × 246 | 7/12 | 2/4 |
| 568 × 320 | 568 × 191 | 6/12 | 2/4 |

I sampled animation-frame callbacks during Winter Crossing for 2.6 seconds at 1×, then 2.6 seconds at 4×. The desktop viewport was 1440 × 900 at device pixel ratio 1. The touch viewports were 390 × 844 and 568 × 320 at ratio 2. Both headless browsers averaged about 60 callbacks per second. The 95th percentile interval was 16.7–16.8 ms in Chromium and 17.1–17.2 ms in Firefox. No sampled interval exceeded 50 ms. These short checks measure browser scheduling on the test host. Physical mobile GPU performance, battery life, screen-reader operation and sustained play remain unverified.

## Replaying the probes

From the repository root, install the game's dependencies and Playwright browsers, then start the development server with `npm run dev`. In another terminal run any individual probe or omit the name for the full sequence.

```sh
node work/helm-review/review.mjs desktop
node work/helm-review/review.mjs touch
node work/helm-review/review.mjs precision
node work/helm-review/review.mjs groups
node work/helm-review/review.mjs large
node work/helm-review/review.mjs relay
node work/helm-review/review.mjs campaign
node work/helm-review/review.mjs layouts
node work/helm-review/review.mjs profile
BROWSER=firefox node work/helm-review/review.mjs keyboard
```

`GAME_URL` overrides the development URL. `BROWSER_PATH` selects an installed executable. Set `CAPTURE_DIR` to an output directory to retain screenshots. All probes use fresh browser contexts. They print observed states and fail on browser errors or missing actions. These are exploratory checks, so changed outcomes should be interpreted against the current layout. Chromium covers continuous touch gestures. Firefox covers direct taps and keyboard interaction.
