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
- [ ] Improve controls, clarity, strategic balance and replayability, then verify and redeploy.
- [x] Let players organize ships before contact, preview a formation and look back at a tactical replay.
- [ ] Connect admiral and crew stories to persistent places, ships and the end of a campaign.
- [ ] Recheck mobile command, accessibility, save continuity, critical warnings and economics.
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
