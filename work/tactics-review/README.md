# Relay behavior in standalone battles

I recommend [the narrow Auto change](relay.patch) for new battles. Preserve the old engine for existing recordings. The patch changes where a ship stops when a relay remains contested. Its effects can change a battle's duration or winner even with the same seed and commands.

## One ordinary order can leave a whole squad idle

In Custom battle, pick The breach, one blue frigate and three red scouts. Keep the default opponent. Give the frigate a Move order to (670, 500), ten world units inside the near edge of the relay. Start and leave it alone.

Six seconds in, all four ships are stopped. The scouts sit 203.09, 187.08 and 203.85 units from the frigate. Each scout reaches 185 and the frigate reaches 235. All four are inside the relay so neither side scores. The original scouts stay there until destroyed. The frigate wins at 47.77 seconds with all its hull and shields. Both Auto and Move to the center lose.

Auto chooses a relay, then stops inside 76% of its radius. That rule ignores an opposing claimant beyond reach. The proposed change waits one full capture interval (four seconds) while a ship is at its post, its chosen opponent is in the same ring and that opponent is beyond range. If that persists, the ship moves toward the center until it can engage. Any shot resets the wait, including one at a different opponent. A change of task or a scout breaking for cover clears the wait on the next decision. Both sides use the same rule. The change adds one integer per ship and no target search.

| Check | Original | Candidate |
|---|---:|---:|
| Stock seed, Move to (670, 500) | Blue wins at 47.77 s | Two red scouts survive at 21.77 s |
| Blue wins with that order on seeds 1–32 | 32, all untouched | 0 |
| Blue wins across 35 nearby taps on the stock seed | 27 | 0 |
| One scout per side, blue Move to (680, 500) | No hits, draw at 100 s | Red wins at 26.97 s |
| One colony ship per side, both Auto | Draw, zero damage | Draw, both dealt 184 |

The taps combine five x values from 665 through 685 in steps of five with y values 440, 475, 490, 500, 510, 525 and 560. In a separate mirrored diagnostic, a red frigate at (930, 500) gets the same advantage in the original and loses to two surviving blue scouts in the candidate. The test harness issued the red command. The player controls blue.

The colony ships still repair enough to reach timeout. Changing healing or the timeout rule to force a winner would affect many other matchups. The patch deliberately leaves those rules alone.

## What remains worth commanding

In Split horizon, Auto loses 52–70 on the stock seed. At 35 seconds, send Tempest, the cruiser, to the bottom relay C. That one order yields a 70–6 win in each engine. Auto assigns every fourth ship a pursuit role that ignores relays, even after losing the rest of the squad. It is possible to rescue this situation by taking individual control. Keeping this decision intact gives the player a reason to intervene.

[The paired checks](results.json) found zero winner changes across the four presets under Auto, a forward line centered at (375, 500), and a fleet Attack move to (800, 500), plus the Tempest order above. The 13 scripts played the stock seed and 32 additional seeds each. Seeds vary opening delays. These comparisons measure fixed plans, so they cannot estimate human win rates.

| Blue victories per 32 seeds in both engines | Auto | Forward line | Attack move |
|---|---:|---:|---:|
| First contact | 32 | 32 | 32 |
| Split horizon | 11 | 29 | 0 |
| Blackout | 11 | 17 | 0 |
| Winter crossing | 0 | 9 | 0 |

The Tempest order won 17 of 32 in each engine. Results still diverge at a finer level. Winter crossing on Auto now ends at 80.37 s with a 0–38 score, previously 82.60 s and 0–10. Replays need to select the original binary for old tapes.

## Patrol and cost

The initial approach of moving in as soon as an opponent was too far away changed the patrol's opening encounters while ships were still approaching one another. Waiting for the contested post to persist preserved the default Bell-17 outcomes and surviving ship counts in all nine scripted plans. All seven patrol tests passed, including the four rescue routes and the final preparation choice that depends on orders. The native checks and 18 Helm tests also passed.

[The expanded patrol run](patrol.json) repeated eight plans on Breakwater-1 through Breakwater-64. All 512 openings remained victories. Branches continue until defeat, so the two engines played 3,262 and 3,270 encounters respectively. Of 512 plan and seed combinations, 113 had at least one change in a branch result or victory survivor count. Total rescues changed by −2 through +5 per 64 starts for any one plan and route. For example, delegating every battle and taking the yard then pilots rose from 43 to 48 rescues. A forward line through Rook then pilots went from 35 to 34. These counts are sensitive to damage carried between fights.

[The runtime check](timings.json) found a median paired change between −0.69% and +1.04% across six workloads. The 36-ship match went from 11.55 to 11.66 microseconds per simulation tick. This Node benchmark measured 600 ticks per trial, alternating engine order across 20 rounds after four warmups. It excludes construction, rendering, recording and player input. Timing varies with host load. The shipped WebAssembly grew by 167 bytes, from 20,762 to 20,929.

## Reproduction

From this folder, use the existing Helm compiler toolchain with wasm-ld on PATH or WASM_LD set. The build uses disposable copies under ignored scratch/ and accepts either revision of the C++ source. The paired JSON arrays list original first and candidate second. The full module hashes are in each output. In the patrol file, yr and yp mean yard then refit or pilots, while er and ep mean escort then refit or pilots.

```sh
sh build.sh
node review.mjs > results.json
sh patrol.sh > patrol.json
node runtime.mjs > timings.json
```
