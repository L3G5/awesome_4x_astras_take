# Why a fleet turns back

**Use the same Warden rule for every empire.** A charted guard can be chosen as a destination. Keep its system out of transit routes until the watch falls. All factions can see the watch. The old flight preview acknowledged this, while the route search let distant paths through.

On seed `11`, turn 16, Faraday 2 at Arden plotted a course to Sundrift via Carina and Pallas. After arriving at Carina it lost local sensor coverage of Asterion. The planner now preferred a shortcut through the known watch, back through Arden. Two presses used two orders to return to the starting world. This is reproducible with `.cache/reroute.json` on the original build.

## Nine comparisons

Each row of [measurements](routing.json) covers 64 complete games with matching seeds, policies, leaders and difficulty. The player side comprises 48 scripted games and 16 more using the automatic policy. Every game has three rival empires. Counts span the whole campaign.

| Rule | Player loops | Rival loops | Guard round trips | Direct watch attacks | Player wins | Changed winner |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Original | 12 | 37 | 169 | 261 | 25 | 0 |
| Exclude watches for player | 3 | 38 | 174 | 261 | 25 | 5 |
| Exclude watches for rivals | 10 | 7 | 191 | 261 | 23 | 19 |
| Shared watch exclusion | 3 | 6 | 192 | 260 | 23 | 19 |
| Shared + remember observed danger | 0 | 0 | 185 | 259 | 24 | 18 |
| Shared + block previous stop | 0 | 0 | 185 | 259 | 24 | 18 |
| Shared + value current guard duty | 3 | 1 | 0 | 262 | 24 | 30 |
| **Shared + duty + observed danger** | **0** | **0** | **0** | **261** | **25** | **29** |
| Shared + value staying against every target | 3 | 2 | 0 | 266 | 20 | 40 |

**Changed winner** counts the seed and policy combinations where a different faction won compared with the original. These runs test behavior. They cannot estimate a human win rate.

A **loop** requires two same-turn jumps from A to B and back to A on the same destination, followed by a route pointing straight back to B. A **guard round trip** has two distinct orders. A fleet reaches its own colony, then returns to its previous friendly colony that turn. All measured guard trips involved armed ships, no battle on either leg, and an already surveyed first stop. Direct watch attacks count arrivals targeting a live watch.

## Two separate decisions

**Remember danger observed on this course until the end of the turn.** On `ASTERION`, turn 14, the automatic Wayfarer trying to reach Orison went from Sundrift to Tamar and back. A rival at Phaedra disappeared from sensors on departure. The planner kept rediscovering it. The memory variant records dangerous systems seen by the acting empire before each jump. During that course and turn it avoids those systems while out of sight. Live sensor information always takes precedence. Direct attacks remain available. The shared rule plus memory permitted five reversals after seeing danger without any loops. Blocking the previous system suppressed all five. If persisting the optional per-fleet memory, handle older saves without it and validate new fields on import.

**Compare guard duties when considering a defensive transfer.** On `WATCH`, turn 14, Anthem 2 flew from Kestrel to Solace to cover the capital. Both faced Red Guard. With its new assignment covered, the AI immediately ordered Anthem 2 back to Kestrel. On the original build 43 rival round trips repeated the same pair with the same fleet the following turn.

Give the current colony its usual defensive priority when the remaining local force would be weaker than the nearby threat. Skip another guard assignment of equal or lower value. Reuse the existing priority of 149 for a capital or beacon and 129 otherwise. Extending this test to every possible attack reduced Dominion endings from 16 to five and increased mean duration from 20.70 to 22.73 turns. The narrower rule plus memory yielded 14 Dominion endings and averaged 20.03 turns.

## Repeat the experiment

`node work/routes/compare.mjs` creates disposable copies of the campaign, policies and tactical engine under `.cache/compare/`. It instruments actual successful jumps and writes per-game outcomes, examples and aggregate counts. The default variant comparison reads the campaign files from `a5dfec2` with Git. The variant substitutions target its original route, movement and AI functions. The script checks the insertion points before replacing anything. With a local copy of the original source tree under `.cache/original/`, use `--snapshot` to rerun against that revision. The two representative checkpoints are `.cache/shared-auto.json` and `.cache/baseline-auto-pair.json`.
## Released rules

Run `node work/routes/compare.mjs --shipped` to check the current source without any of the rule variants. The [0.6.0 sample](shipped.json) combines the observed-danger and defensive assignment rules with revised truce timing. In 9,810 jumps over 1,282 turns the trace recorded two immediate reversals following newly observed danger, zero loops and zero immediate round trips between friendly colonies. The 64 scripted campaigns included 443 battles involving the Concord. A course remembers observed danger on that destination for the current turn. Validation, saving, restoring and clearing the course are covered in [navigation tests](../../tests/navigation.test.js).
