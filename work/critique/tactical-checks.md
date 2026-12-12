# What does one ship order buy?

I used the new WebAssembly simulation to replay matched engagements. Each side started with one scout, two frigates and one cruiser at full strength. The two maps shared starting positions and a central control point. The second map added two flank points. Both fleets ran under AI control until the test gave one ship an order. Each row covers the same 32 seeds.

## Keeping a scout alive

| Scout order | One point · scout survived | One point · wins | Three points · scout survived | Three points · wins |
| --- | ---: | ---: | ---: | ---: |
| Leave on Auto | 14 | 16 | 17 | 16 |
| Retreat when shields fail | 32 | 0 | 32 | 10 |
| Retreat at half hull | 31 | 7 | 25 | 15 |
| Retreat at quarter hull | 20 | 13 | 18 | 16 |

The first prototype lost the scout in every fully delegated battle. The revised AI lets vulnerable scouts seek cover behind nearby teammates and favors nearby objectives. In the rerun, 31 of 64 survived on Auto. A human player still has a reason to intervene. On the three-point map, the half-hull withdrawal policy kept eight more scouts alive across 32 battles at a cost of one fewer win. On the one-point map it saved 17 more scouts and cost nine wins.

Survival includes ships still on the field and ships that escaped. Some scouts never reached the threshold. For example, 11 of the 25 surviving scouts in the three-point half-hull runs actually withdrew. The script checks the scout roughly four times per simulated second. A human player needs a readable damage cue and a reachable pause button to exercise the same choice.

## Opening orders

In a separate test the player issued a fleet attack-move to the center in line formation. One ship could override that order and move to the upper flank. The opposing AI remained active. The table gives wins out of 32 on the three-point map. The time is when the player handed command back to the AI.

| Opening | 5 s | 10 s | 15 s | Leave orders unchanged |
| --- | ---: | ---: | ---: | ---: |
| Everyone to center | 0 | 0 | 6 | 0 |
| Scout to flank | 20 | 16 | 0 | 0 |
| Cruiser to flank | 0 | 31 | 14 | 32 |

Sending the cruiser to the flank and leaving the orders unchanged led to 32 wins with two survivors on average. Handing control back at ten seconds produced one fewer victory and 2.75 survivors on average. A campaign commander might prefer the second outcome. Returning control lets the AI change destinations and activate abilities. The script gives no separate ability commands. These simple openings are sensitive to timing, so try other maps before drawing balance conclusions.

## Changes prompted by the tests

- The opening cooldown originally elapsed before contact, so changing the seed had little effect at this distance. The engine now varies the first exchange at contact.
- Selecting Auto originally left formation offsets that could change the result relative to immediate delegation. The [current check](decisions.mjs) matches the outcome and all ship records across both methods in 64 cases.
- Moving a vertical line straight ahead originally sent its top ship across the other three. The engine now minimizes total squared travel. The check verifies that the line stays ordered and that redirecting one ship leaves its teammates' destination heights unchanged.

Run `node work/critique/decisions.mjs` from the repository root and compare with [the recorded output](decisions.json). The file includes the hashes of the tested engine and adapter. The two experiments cover 1,024 outcomes plus 64 repetitions for delegation parity. Seeds 1–32 vary opening timing within each fixed layout. The tests cover the simulation only. Campaign settlement, interface usability and human win rates require their own checks.
