# Formation placement near rocks

**Recommend `placement.patch` on top of the detour fix in the same new recording version.** It fixes the endpoint that Helm assigns to each affected ship, so a queued turn and a direct Move obey the same rule even if the player never previews the order.

## What the player would see

Send the Winter crossing blue roster of 12 to the center of Drift belt in Column. The detour-only engine puts two destination circles nearly 15 units into their neighbors. In the prototype just ships 6 and 7 change slots. The smallest gap becomes 16.3 units. In a controlled run all 12 settle within 8 units by 40 s, where previously four were outside that tolerance and one was still 55 units away.

A Line of one scout, one frigate and one cruiser aimed at Cold harbor's central rock is another revealing case. Projecting the frigate out of the main rock and its neighbor in turn leaves it 0.65 units inside one obstacle. The old preview at (922, 499) promises a spot in that crevice. The new one at (674, 552) is on the near side of the same central rock. All three arrive within tolerance. This is deliberately an extreme tap. A slot can jump visibly when the nearest viable opening changes.

## Approach

1. Keep the existing edge adjustment, ship-to-slot matching and projection out of rocks. Check each projected hull against every rock and the group's reserved destinations. Reserve the least displaced positions first in stable order.
2. For each blocked slot, search around its intended place in the formation in 8-unit steps with 16 directions per ring. Choose the shortest ship travel on the first ring that fits. Leave the 8-unit Hold tolerance around new positions. Bound the search at half the board height. This is a discrete local search, so it can miss a narrow opening.
3. Preview and commit use the same plan. Move, Advance and Regroup share this operation. Deploy, targeting, Auto and simulation ticks stay unchanged. Other ships' current positions are temporary and do not reserve space. An impossible custom geometry returns an empty preview and zero ships ordered, keeping prior orders. The existing queue removes a leg after attempting it, so it can drop an impossible queued leg. No sampled game layout reached that fallback.

The competing `shift.patch` moves the group's center by up to 192 units before projecting each slot. Among the 34 original invalid plans, it moves 420 destinations and cannot place three groups. Local repair moves just 77 of 474 destinations in those same plans. Both patches apply to the detour baseline separately.

## Results

Each row tests four formations on all four arenas where applicable. The first four rows use fleets of 3, 6, 12, 18 mixed and 18 cruisers. Relay tests use the center and four offsets of 55 units. Edge tests include corners, near-edge taps and diagonal facings. Terrain tests deliberately aim at each rock and four points just outside it. The last two rows stress the engine's capacity beyond normal lobby sizes. Sets can repeat a command. Counts describe test cases, not how often a player would hit the issue.

| Set | Plans | Originally invalid | Slots corrected | Originally valid plans preserved exactly |
| --- | ---: | ---: | ---: | ---: |
| Earlier movement review | 180 | 34 | 77 | 146 |
| Relays | 600 | 77 | 95 | 523 |
| Edges | 880 | 35 | 46 | 845 |
| Terrain | 2,900 | 1,091 | 1,812 | 1,809 |
| 48 and 107 ships | 192 | 126 | 753 | 66 |
| 24, 72 and 107 at five headings | 1,200 | 801 | 4,518 | 399 |

All 5,952 new plans fit within the board and avoid hull and rock intersections. Every modified position was in conflict before repair. There were no boundary errors in the original. Edges can still put part of a large formation near a rock. On standard-size fleets the furthest repaired destination was 160 units from its intended slot before rock projection. On the extreme stress tests this reached 416.

### Arrival and battle effects

The following controlled movement counts include only plans that were originally invalid. A stationary, harmless colony in the far corner and disabled relay victory keep the clock running. A severe miss is greater than one hull diameter at 90 seconds. Improved and worse count entire plans with fewer or more severe misses.

| Set | Ships | Outside 8 units at 40 s | Severe at 90 s | Plans improved / worse |
| --- | ---: | ---: | ---: | ---: |
| Earlier movement review | 474 | 128 → 42 | 41 → 14 | 19 / 3 |
| Relays | 1,320 | 145 → 55 | 41 → 23 | 16 / 7 |
| Edges | 552 | 66 → 25 | 14 → 12 | 6 / 5 |

A legal destination cannot guarantee arrival through a crowd. Among the earlier 34 cases, the count over 100 units away at 90 s drops from 19 to 4. Some Cold harbor formations still struggle, especially 18 cruisers in Line at the upper relay. A direct Move there leaves five ships outside 8 units at 40 s under both versions.

All 12 stock trials with Auto, Move and Advance gave identical final states to detour alone. In 48 selected custom matches, 20 final states changed. Two winners flipped to Blue, both for an explicit Move. One was Drift belt with 12 ships vs 6 in Column to the center, and the other was Cold harbor with 18 cruisers vs 12 in Line to the upper relay. The examples test specific commands and do not establish a general balance advantage.

### Cost and compatibility

The candidate adds 1,435 bytes to the detour-only WASM build here. Outside the existing matching algorithm, sorting and checking positions take quadratic time in the group size. Only conflicts use the bounded ring search. Each repaired slot checks at most 992 candidates. The fixed-step loop does no extra work.

| Paused preview | Detour only | Local repair |
| --- | ---: | ---: |
| 6 ships, The breach | 1.2 µs | 1.4 µs |
| 18 mixed, Drift belt east | 6.5 µs | 7.3 µs |
| 18 cruisers, central Cold harbor rock | 6.9 µs | 22.3 µs |
| 48 mixed, Drift belt center | 124.6 µs | 169.6 µs |
| 107 cruisers, Drift belt center | 673.8 µs | 1,051.3 µs |

These are medians of 31 timed Node batches per version after eight warm-ups, alternating versions and cycling formations. They include the JS adapter. They do not predict phone frame rates.

If version 3 remains unreleased, include placement and detour together and retain v1 and v2 for their recordings. If detour-only records have already shipped, retain that binary too and use a new number. The recorder stores group inputs and ticks. Recomputing destinations can change contacts, queue timing and winners. The prototype exercises replay, seeking and Practice here using the injected binary in memory. It does not persist experimental tapes.

## Reproduce

Run here with Node 22, patch, clang++ and wasm-ld. Set WASM_LD to the linker path if needed.

```sh
sh build.sh
node review.mjs > scratch/repeat.json
cmp results.json scratch/repeat.json
node timing.mjs
```

The build uses ignored disposable copies. It runs native Helm, 49 existing JS tests and seven new placement tests. `results.json` includes compiler-dependent binary hashes. Timing is machine dependent and reported separately in `timing.json`.
