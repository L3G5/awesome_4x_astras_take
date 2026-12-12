# Let the second voyage change the map

**Give the admiral one chance to open a permanent public lane.** At high tide from turn 11 onward, spend one order to link one of your shipyards to a surveyed site where you or a current trading partner resolved a signal. Either end can become an invasion route. Decline and reconsider at a later high tide.

On scripted seed `ECHO-1`, the Choir sold the threads of an engine at Aster. A trade pact let the Concord link Aster to Solace. Kite 2 and Seabird 2 took the shortcut out on turns 11 and 14. The Concord declared war on turn 19. Two turns later, the empires traded capitals. The Choir fleet The Hymn used that same lane to take Solace. The Concord still won by Alignment on turn 25. Leaving the chart alone gave a Dominion victory on turn 18.

## Why spend design effort here

The [earlier review](../final-review/) found that changing just the first colony site flipped victory or defeat in 18 of 64 scripted pairs. But the last rank, signal or voyage choice came by turn 10 in 52 of those games.

The 24 fresh maps in this test had 24 distinct lane graphs by system slot. Only four combinations of exits from home and its two prospects occurred. A player can learn the opening quickly. Reversing the first legal signal choice before turn 11 changed whether the player won in 20 of 96 fresh games. It also changed the set of ports available at the first opportunity in 33. Existing choice effects already matter. I would preserve their rewards, the map generator and the rank thresholds.

## What changed in the prototype

[The candidate rule](passage.js) only offers links that replace at least three jumps on the chart, ignoring borders. It excludes sites held by a third party and lanes crossing too close to a star. It adds one ordinary shared lane and remembers the destination on the existing discovery record. Both directions work at low tide. Everyone pays the usual orders and movement, borders still apply and nearby sensors work as usual. All factions can use the lane, only the player can commission it.

Keep the invitation in the existing Tide panel with a shortcut from a shipyard. Show the original decision label, discoverer, endpoint owners, jumps saved and the two-way risk. On `ECHO-4` the player had rebuilt an ark at Elysian. A preview could read **Elysian ↔ Lumen · 4 charted jumps become 1. Public in both directions. Enemies could reach your shipyard in one jump.** The old decision supplies the story. Either answer at the signal can qualify.

In this attack script, connecting Lumen to Hesper left Khar winning on turn 14. In the Elysian branch, Khar took Lumen on turn 12 and used the lane to seize Elysian the next turn. The Concord retook Elysian on turn 17. Corona 2 crossed back to Lumen on turn 19 to win Dominion.

## Which version earns a place

Each development version played the same 24 ECHO seeds with four policies. Each eligible lane at the first opportunity was tried separately. Counts of candidate lanes include multiple alternatives from the same save.

| Rule | Games with a choice out of 96 | Candidate lanes | Used by any fleet | Used by Concord |
| --- | ---: | ---: | ---: | ---: |
| Connect nearby discoveries from two empires | 76 | 152 | 80 | 24 |
| Connect discoveries to yards from two jumps away | 92 | 320 | 160 | 110 |
| Require three or more jumps | 84 | 147 | 99 | 71 |

**On 24 fresh SURF seeds**, 84 of 96 campaigns offered a lane. In 48 there were at least two options. Ten of those included both a win and a loss from the same save. For a comparison without hindsight, the script always picked the longest charted route at the first opportunity, breaking ties by system order. Each policy kept its usual goals after that.

| Policy | Offers in 24 games | Concord used lane | Rivals used lane | Attacks into Concord colonies via lane | Wins before → after |
| --- | ---: | ---: | ---: | ---: | ---: |
| Investment | 24 | 7 | 11 | 1 | 13 → 13 |
| Exploration | 23 | 2 | 10 | 0 | 17 → 18 |
| Attack | 13 | 3 | 3 | 0 | 8 → 7 |
| Rival AI playing Concord | 24 | 17 | 14 | 10 | 5 → 6 |

Each traffic column counts campaigns. In total 54 lanes saw traffic. The player won 43 games leaving the chart alone, 40 spending a simulated order with no lane, and 44 choosing the longest route. Versus leaving the chart alone, six losses became wins and five wins became losses. The order-only control isolates the cost of commissioning a lane.

The mobile AI accounts for ten of the eleven incursions. The exploration script rarely used its own lane. **Keep it optional and show a concrete travel benefit.** A useful human test is whether a player can point to a fleet the link helps and a colony it exposes before committing. These runs cannot measure enjoyment or establish parity for skilled players.

## Reproduce

Node 22, Commander, delegated battles. The [policies](../balance/style.mjs) have fixed leader and voyage preferences in [lab.mjs](lab.mjs). [Recorded results](results.json) use a single snapshot of the campaign and battle modules. Running again reads the current build. Copies, saves and raw results stay in the ignored `.cache/` directory here.

```sh
node work/variety/freeze.mjs
node work/variety/measure.mjs ECHO 24 frontier
node work/variety/measure.mjs ECHO 24 wide
node work/variety/measure.mjs ECHO 24 passage
node work/variety/measure.mjs SURF 24 passage
node work/variety/choice.mjs ECHO
node work/variety/choice.mjs SURF
node work/variety/check.mjs
node work/variety/report.mjs
```

The checks cover 297 openings on 168 unmodified campaign saves, including rejected commands, replay from an undo snapshot, 14 pact cancellations, 11 direct flights and 168 saved games resumed to the expected ending. Existing saves need no migration. If a view reads the optional destination, validate that it identifies a real, connected world. No interface changes are part of this study.
