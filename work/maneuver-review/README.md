# Fleet movement through the belts

**Recommend the narrow routing fix in `detour.patch` for a new recording version.** A group can visibly churn in place for the rest of a fight even when every ship has a reachable destination. It happens on all four arenas. Existing fleet commands and waypoint controls can stay as they are.

## Try this in the game

In Custom battle start with Split horizon's six blue hulls and six red hulls. Add twelve blue frigates, choose Drift belt, select the whole blue fleet, set Column and Move east to approximately (1360, 500). Leave the orders alone. Aiming one unit off can change which ships get caught, so the measurements use a small grid as well as the central tap.

* In the live 18 vs 6 match, two frigates spend about 103 seconds next to the rock at (708, 636). Blue wins on timeout at 110 s. With the patch, both break free and Blue wins by elimination at 46.7 s. Keeping the same direct Move against four red rosters on each of three layouts caused no winner changes in the twelve examples. Match lengths moved both ways.
* With enemy interference removed, the two report speeds around 52.5 in the simulation while their positions at 45 and 90 s match. They finish 714 and 512 board units from separate slots. At 40 s, 35 of 49 adjacent taps strand someone by over a hull diameter. The candidate has zero such misses there.
* A plausible player workaround is to send the same formation north via (740, 150), then queue a final east-facing Move to (1360, 500). Every ship settles in 30.2 s with either version. A closer pass to the south via (780, 780) leaves two behind on the original and completes in 21.6 s with the patch. Rerouting just frigate 6 at 10 s via (800, 805) back to its own slot breaks the original deadlock, letting everyone arrive by 22.3 s. The patch achieves that same time on the direct route.

## What changed

Hull separation sometimes carries one ship past a shared navigation node. Two ships can press toward that node from opposite directions forever. Their velocity fields report propulsion, while the separation correction cancels the displacement every tick. An order for the same destination can therefore keep the ships pinned.

For Move, Regroup, travelling Advance and withdrawal, track a checkpoint while a rock waypoint is active. After 30 ticks with indicated speed above 4 and net motion within 2 units, request one fresh route. Ignore candidate first nodes within a hull diameter plus 4 units. The new course still uses existing rock visibility, hull collision, destination, order, movement and turn rules. Advance deliberately engaging a nearby opponent cannot trigger this. Auto, Focus, Escort and Hold do not take this path. The new binary was 293 bytes larger in this build.

## Measured results

The direct courses use (1360, 500) and (800, 500) on every board plus Cold harbor's northern relay at (800, 244). Each target gets all four formations and five fleets, including both 18 mixed hulls and 18 cruisers. A parked, harmless colony in the far corner, disabled relay victory and a 100 s clock keep the measurement window open. Every blue hull uses standard stats and lobby deployment. These are selected stress cases, not an estimate of public match frequency.

| Arena | Clear plans | Ships | Over one diameter away at 40 s, original | With detour |
| --- | ---: | ---: | ---: | ---: |
| The breach | 40 | 456 | 6 | 0 |
| Three currents | 37 | 402 | 9 | 0 |
| Drift belt | 29 | 276 | 33 | 1 |
| Cold harbor | 40 | 444 | 15 | 4 |
| **All** | **146** | **1,578** | **63** | **5** |

* Across clear plans, 20 originally had a severe miss and 4 still do. Of those far behind at 40 s, 61 are within 3 units of their own position 50 seconds later under the original rules, compared with 1 using detour. The last one is in an 18-ship Wedge aimed directly at Cold harbor's central rock. At the stricter 8-unit tolerance, misses fall from 73 to 12. Three plans across all 180 have more 8-unit misses. None has more severe misses.
* All 2,052 preview positions equal the committed Move targets exactly. However, 30 plans have overlapping destination hulls. Ten have a destination inside a rock, all aimed at Cold harbor's central rock. Six have both problems. These 34 plans are excluded from the clear-route table. A tight gap between rocks can leave a projected destination 4.4 units inside its neighbor. The patch leaves this problem untouched. For follow-up, test the final projected slots against the entire group and every rock, then try the nearest clear slot if needed. Keep preview and commit on the same code path.
* The 40 multi-step examples use six and eighteen ships on every board. They cover north and south detours, an east-west round trip, the same round trip with abilities and withdrawal after 24 s. Completion by 90 s rises from **33/40 to 40/40**. On Drift belt the 18-ship round trip originally leaves 12 far behind at 90 s. It finishes at 71.2 s with detour. The withdrawal leaves 11 behind originally, then completes at 67.6 s. On 3 of the 32 queued examples, at least one member remains over a diameter from its slot at handoff, down from 6. The existing queue can advance after a stall to prevent a single straggler freezing the whole formation.
* Each of the four queued Drift belt routes produced the same final state at simulated frame steps of 1/60, 1/30 and 4/60 s within each engine. All 72 initial manual ability activations on the four boards generated one event each, refused immediate duplicates, kept the queued route and recharged on the expected tick. Slipstream covered 134.9 units vs 72.9 in the first 0.6 s of an open run. Renewal restored 10 shield in a second to the carrier and both nearby allies.
* Four stock scenarios were run under Auto, Move and Advance. All four Auto and Advance final states match their original counterparts exactly. Only Blackout with a manual Move changed final state. No winner changed in these twelve runs.

## Collision tradeoff

Position checks ran every simulation tick. Peak hull overlap on clear direct courses rises from 2.7 to 7.8 units. The longest consecutive period with any pair overlapping by over one unit rises from 18 to 31 ticks. No meaningful rock penetration occurred on clear courses. Across the 40 multi-step examples, peak hull overlap changes from 12.3 to 12.7, while the longest sustained overlap falls from 1,924 ticks to 341 (64.1 to 11.4 s). Different pairs can contribute on consecutive ticks.

A second, optional experiment in `separation.patch` repeats separation for manually directed friendly pairs still overlapping by more than one unit. In the multi-step examples this reduces the peak to 4.7 units and the longest period to 65 ticks (2.2 s). All 40 routes still finish. The packed withdrawal takes 77.2 s, clear direct severe misses increase to 7, and the extra pair scan adds work. Favor detour alone for this change.

## Recording compatibility and reproduction

Different positions change queued handoff ticks, contacts and match endings. Keep the current binary as `legacy-v2.wasm` before rebuilding. Use version 3 for new records, retain the v1 and v2 loaders, and allow all three versions in `playableTape`. Test playback, seeking and Practice here for both archives. The command and tape shapes need no change. This folder does not change the production version or write any saved games.

Run here with Node 22, patch, clang++ and wasm-ld. If needed, set WASM_LD to the absolute path of the linker.

```sh
sh build.sh
node review.mjs > scratch/repeat.json
cmp results.json scratch/repeat.json
node review.mjs --second-pass > scratch/extra.json
```

The checked evidence in `results.json` records both SHA-256 values. Rebuilding on a different compiler may change those hashes. The original baseline here matched the shipped v2 binary byte for byte. The build uses disposable copies and additionally runs native Helm and the existing Helm (18), patrol (7), waypoint (10) and drill (14) tests with detour. All passed. The second-pass variant is a comparison only. This review exercises the actual simulation and queue modules through Node. It does not measure rendered frame rate or touch input.
