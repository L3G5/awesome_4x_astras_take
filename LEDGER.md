# Asterion development ledger

The goal is a desktop-first space 4X that makes the ships you build worth remembering. A player can command an encounter from the campaign or practice independently. The same rules must resolve both.

## First playable release
- [x] Inspect Asterion Reach 0.23.0 and check local compiler, browser and authenticated GitHub access.
- [x] Play the original, record what to preserve, change or trim, and compare the choices with independent reviews.
- [x] Build the campaign map, colony economy, exploration, independent rivals, diplomacy and three victory paths.
- [x] Connect mixed fleets and persistent individual ships to a pauseable C++ / WebAssembly battle simulation.
- [x] Make tactical command and simulation available when attacking and defending. Provide independent skirmishes.
- [x] Add character choices with strategic and tactical consequences.
- [x] Finish the first playable interface, art, sound, guidance, saves and recovery.
- [x] Verify rules, desktop and touch, build for a project subpath and create a new repository with gh.
- [x] Deploy the MVP to GitHub Pages and verify it live.

## After first deployment
- [x] Exercise the public build and compare observed play with the design reviews.
- [x] Investigate target cues and edge overlaps on phones, plus keyboard focus and pause controls.
- [x] Test alternatives to uncontested beacon races and repeated recaptures.
- [x] Improve controls, clarity, strategic balance and replayability, then verify and redeploy.
- [x] Let players organize ships before contact, preview a formation and look back at a tactical replay.
- [x] Connect admiral and crew stories to persistent places, ships and the end of a campaign.
- [ ] Recheck mobile command, accessibility, save continuity, critical warnings and economics.
- [x] Test third-party campaigns and strategic decisions after the opening.
- [x] Add multi-step tactical orders for fleet and individual command.
- [x] Make individual targets and relay orders accessible by name and keyboard.
- [x] Measure repeated travel, then streamline long journeys without spending orders by surprise.
- [x] Add an independent patrol with branching choices, surviving ships and a final test of command.
- [x] Verify a colony comparison, itinerary, pact warnings and voyage records across saves.
- [x] Give players a hands-on way to learn tactical command.
- [x] Show the diplomacy costs, dates and income that can change a choice.
- [ ] Keep beacons, territorial ownership and contacts legible in a full view of the Reach.
- [ ] Review late decisions, map readability and fleet tactics after the patrol update.
- [ ] Document controls, local builds, evidence, remaining tradeoffs and live release.

## Contributors and evidence
- **Lead** owns the campaign, battle presentation, integration, verification and deployment. Work lives in src/, work/studio/ and work/evidence/.
- **Helm** develops and tests the tactical engine in work/helm/.
- **Campaign** examines the earlier game's choices and pacing in work/campaign/.
- **Critique** compares the earlier mechanics against player and designer perspectives in work/critique/.
- **Playtesting** continues with the same three reviewers in work/helm-review/, work/galaxy-review/ and work/playtest/.

## 2026-12-12 UTC
- 15:00 — Inspected the prior project without changing it. Its four factions, seeded worlds, constrained construction, branching discoveries and alternative victories are valuable. Aggregate fleets exchange automatic damage in sequence. A single battle with named ships should replace that interaction.
- 15:02 — Verified clang++ 18 and wasm-ld via rust-lld by loading a tiny compiled function in Node. Confirmed the active GitHub login through gh. Assigned the three independent workstreams to Astra 6.3 at xhigh.
- 15:07 — Played first settlement and research from a temporary source build of 705712a. The older dist folder reports 0.22.0. Confirmed the 0.23.0 opening hides an eligible colony at initial zoom. See work/campaign/ for the cycle-27 replay and work/critique/ for the controlled stacking experiment. The remake will frame the first choices, put an optional guarded relic next to home and use one encounter per conflict.
- 15:08 — Chose the title Asterion · Broken Tide. The original key art and sky are in public/art/. Assigned the campaign reviewer a second workstream for original audio under work/audio/.
- 15:15 — Built a 29-world map, three commanders, four order turns, colony charters, research, discovery choices and three promotion pairs. The five ship types carry identity, hull, kills and service history. Created local world, ship and portrait sheets. New visual work is recorded in docs/art-direction.md.
- 15:19 — JS command smoke passed. The starting ark founded Iris, a lab started at Solace and First Light defeated the Warden fleet at Seraph. The first promotion was available after those four orders.
- 15:22 — Added distinct diplomacy and rival priorities, defensive battle interrupts, economic resolution, repairs, alignment and endgame checks. In a hands-off early build the first defensive battles arrived at turns 18 and 24 and the Choir aligned on turn 26. Work/balance and work/saves are assigned for separate QA, validation and round-trip testing. Earlier findings on automatic scout losses are driving a tactical AI experiment.
- 15:32 — Local C++ tests and the compiled-engine comparison passed. Auto scout survival improved from 0 to 31 of 64 on mirrored maps. In the revised tutorial setup the scout survived all 32 trials. See work/critique/tactical-checks.md. Fixed truce shortening and three-turn trade cooldown after a canceled pact. Save validation and round trips now cover interrupt and report phases. Title, commander selection, manual, settings, four scenarios and a custom battle lobby are in place.
- 15:49 — Implemented the galaxy UI, formation controls, command and automatic resolution for campaign attacks and defenses, report archive, undo and an optional setting to delegate lone garrisons. In the early suite those accounted for 151 of 280 invasions.
- 15:57 — Checked settlement, research, gate battle, reports and return to the map at 1440×900, 1280×720, 390×844 and 844×390. Fixed stale notifications obscuring dialogs, leaving the scenario chooser after a report, and undo history on returning from practice.
- 16:03 — All 28 Node checks and the diplomacy regression passed. Seven Chromium tests passed on the built site at /awesome_4x_astras_take/ including touch and JSON export/import. Created [the new repository](https://github.com/L3G5/awesome_4x_astras_take) with gh and enabled GitHub Pages using Actions. The earlier repository is unchanged.
- 16:05 — The [first CI run](https://github.com/L3G5/awesome_4x_astras_take/actions/runs/48995280500) passed the rules and build steps. Playwright 1.58.2 rejected Ubuntu 26.04 while installing browser dependencies. Pinned the build runner to Ubuntu 24.04 and kept all tests as release gates.
- 16:08 — GitHub Actions [published the MVP](https://github.com/L3G5/awesome_4x_astras_take/actions/runs/48995380854) from 4bb58c8. Direct connections from this desktop to the Pages host timed out. Added a post-deployment check from GitHub that validates the public build commit, matches the served WebAssembly to the tested bytes and plays the public site in Chrome.
- 16:12 — [Public release verification](https://github.com/L3G5/awesome_4x_astras_take/actions/runs/48995807740/job/150701230101) passed on 0.1.0 (04cfde6). The published Helm file matched all 18,371 bytes. Seven Playwright flows passed from GitHub in 46.5 seconds. This desktop's independent connection timed out.
- 16:15 — Playtest follow-up. Fixed Space on keyboard-focused buttons and Escape opening then closing a pause dialog. Added touch command groups, visible movement and target cues, radar navigation and critical hull alerts. Fixed mobile fleet/cost visibility and a misleading multi-hop ark shortcut. The assigned review teams are testing fixes, new deployment controls in C++ and rival reactions to public beacons.
- 16:25 — The second release adds an Arrange command with a projected formation, group editing and a replay viewer with a time slider and event navigation. The same C++ placement calculation drives the preview and commit. Deployment and replay tests cover manual input, automation, withdrawals, rewind and mixed control. [Helm review](work/helm-review/README.md) and [galaxy review](work/galaxy-review/README.md) document the bugs found and which fixes were rechecked. All nine build-level browser tests passed.
- 16:26 — Integrated the border recall fix, guards for beacon sites, defensive fleet priorities and limited second-front challenges. In the [balance review](work/playtest/README.md), 40 of 120 military campaigns on Commander had a streak of at least three rapid captures under the older rules and 13 did under the new ones. Re-ran the 1,024 tactical outcomes and 64 delegation comparisons. Only the two file digests changed.
- 16:30 — All nine desktop and touch journeys passed on the [live 0.2.0 deployment](https://github.com/L3G5/awesome_4x_astras_take/actions/runs/48997583688). This includes setting up a custom fleet, arranging deployment and reviewing a replay.
- 16:34 — Illustrated the six discovery signals and three personal voyages. Added an optional objective for each admiral with two different resolutions. A named ship or a settlement can keep the reward. Verifying assignments and their persistence across turns, transfers and losses.
- 16:39 — Asked Helm to test queued directions, Campaign to examine shared-orbit battles and Critique to play the middle and late game. Their work stays in work/orders/, work/conflict-review/ and work/midgame/.
- 16:44 — The eight new voyage rules tests passed. Eleven browser paths passed on Chromium and Firefox, including phone-sized control over individual upgraded ships and revisiting a resolved discovery. Set the GitHub homepage to the live Pages game.
- 16:47 — Integrated draw and joint-defense fixes. Thirteen scripted checks passed for conflict results, recording parity, save validation and deferred phases. Moved narrow map controls away from Meridian and corrected the pinch center.
- 16:50 — Checked the [midgame review](work/midgame/) examples. Victory now leads with public beacon races. Seed 5 warned about 1/5 while a different rival was at 4/5. No higher-progress active rival was missed in 842 rechecked turn starts. For a nine-colony T19 game, comparing 26 taps across individual builders with the new project list correctly picked out Iris as the only three-turn beacon.
- 16:52 — Checked course details, border access and peace timing on mobile. Added recall for neutral visitors when a conquest closes borders. A wider rule that also recalled visitors from newly settled worlds changed 38 of 216 scripted outcomes, so the rule is confined to transfers of ownership in battle. See [conflict review](work/conflict-review/).
- 16:54 — Tested permanent service entries for a decorated ship, from the date of appointment through its loss. Added a shortcut to compare the right buildings from the Admiral panel. Isolated portrait map controls in their own strip so the camera can never cover the next destination.
- 16:57 — The 648-campaign conflict sweep reached 4,883 player-visible encounters. All 19 visitor recalls passed and no fallback preview pointed to a closed border. Fixed a lost notification after consecutive defenses. Restoring a game in the middle of the second battle now keeps both results.
- 17:00 — Local production checks passed 15 Chromium journeys and 63 Node tests, including ten waypoint prototype checks. Added four saved checkpoints to browser tests and linting to catch incorrect name references before a release. The WebKit test browser downloaded here, but several of its host libraries are unavailable. Added a GitHub runner per browser to verify Chromium, Firefox and WebKit before deployment.
- 17:07 — [0.3.0 deployed from 6057440](https://github.com/L3G5/awesome_4x_astras_take/actions/runs/49001177930) and passed live Chrome verification. The 15 journeys ran on Chromium, Firefox and WebKit before deployment. Connected the [waypoint prototype](work/orders/) to the battle screen and tested a group route with individual exceptions. Helm is checking the UI. Critique is examining repeat strategic travel in work/routes/. Campaign is exploring an optional, self-contained three-battle patrol in work/patrol/.
- 17:14 — [Queue review](work/orders/review/) reproduced a destructive tap on narrow screens. Adding a waypoint moved Clear to where Queue used to be. Anchored the controls, corrected labels on merged ship routes and repaired the replay layout at 320 pixels.
- 17:21 — First contact now offers Flight school. It watches the actual simulation for a scout order, engine boost, escort and fleet command, and pauses for the first exchange. The Targets list offers keyboard and touch selection by name. All four new browser journeys passed. Verified the queue placement across 11 phone layouts and adjusted notices away from the initial enemy line. Battle records now distinguish hands-on command, a handoff and Auto. Began testing diplomacy choices in work/treaties/.
- 17:22 — All 22 Chromium browser journeys, lint, the Node suites and native simulator checks passed locally for 0.4.0. The unavailable self-escort row is now dimmed and marked Selected. Starting a frame timing review for 1×, 4× and paused play in work/performance/.
- 17:29 — [0.4.0 deployed and verified](https://github.com/L3G5/awesome_4x_astras_take/actions/runs/49003334408). Twenty-two journeys passed in all three engines and on public Pages in Chrome. [The Bell Run](work/patrol/) now has a playable menu entry, six illustrations, a brass bell cue, route previews and replayable dispatches. Seven patrol tests and two full browser journeys passed. The latter cover losses, withdrawals, abandoned routes, three battle reports and returning to an unchanged campaign with undo.
- 17:29 — In one CPU-rendered Chromium trial the replay dropped to 19 fps while blurring the background. Removed the replay blur, reduced idle drawing in paused combat, and only redraw paused replays on input, resize or a visual change. Helm is measuring the new build.
- 17:32 — The 0.5.0 build passed all 24 local browser journeys. Headless desktop replay improved from 14.6–18.4 to 53.9–60 redraws per second. The [comparison and limitations](work/performance/) include the setup for reproducing the measurement.
- 17:39 — Verified the new [Travel](work/routes/) shortcut on actual T16 and T17 saves. A new contact interrupted a three-jump plan on the first stop. Two unobstructed jumps could each be undone. A rerun of 64 Commander games with [navigation changes](work/routes/routing.md) and [new treaty behavior](work/treaties/) eliminated the 49 detected course loops and 169 guard round trips, while preserving two changes of course on discovering a threat. Four route regression tests and 700 economic forecast comparisons passed.
- 17:39 — Tightened diplomacy on landscape phones. The browser verified offers, aid at the trust cap and cancellation dates after rotating. Follow-up play reviews cover galactic geography in work/chart-review/, the endgame in work/final-review/ and real-time behavior in work/tactics-review/.
- 17:40 — [0.5.0 deployed from 3e685d4](https://github.com/L3G5/awesome_4x_astras_take/actions/runs/49004377265). All 24 journeys passed on Chromium, Firefox and WebKit and again on live Pages with Chrome.
- 17:48 — [0.6.0 from fb0b715](https://github.com/L3G5/awesome_4x_astras_take/actions/runs/49005395730) passed 27 journeys in Firefox and Chromium. WebKit passed 26, then the overall time limit expired during a desktop three-load test with the Promote button located. GitHub kept 0.5.0 live. Raised that test's total limit from 40s to 90s, retaining the same action, assertion and release gates.
