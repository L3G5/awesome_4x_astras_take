# What one order buys • 0.16.0

**The strongest command decisions are how much of a job to give the captains and when to take it back.** A single scout order turns a relay loss into a win. Staging a group and letting captains finish saves five extra ships in Blackout. Giving a manual destination to every hull also takes responsibility for their abilities, which is easy to miss.

## First contact • Rescue Daybreak

Untouched Auto wins in 27.8 s with four survivors and 606 hull. Follow Flight school instead. Send Daybreak to A, use Slipstream, have Sparrow escort Daybreak, then select Fleet at the contact pause and focus the suggested Kestrel 1. Resume through warnings. The fleet wins faster in 21.2 s with 551 hull. Daybreak dies at 6.6 s. Fleet Focus has replaced Sparrow's Escort.

Try changing just the first warning. At 5.9 s, tap the alert for Daybreak at 24 hull and choose Auto for that scout alone. Resume. Daybreak comes home with 12 hull and **all five survive** at normal speed. They have 559 hull altogether. Saving another crew and maximizing hull are distinct goals. At simulated 60 frames per second this also saves Daybreak at ½×, 2× and 4×, though a different ship dies at 4×. The critical hull alert already provides exactly the selection needed.

## Split horizon • Contest C

| Start while paused in Line | Result | Ships left |
| --- | --- | ---: |
| Leave all captains on Auto | Lose 52–70 | 1 |
| Wanderer alone → Move to C | Win 70–11 | 2 |
| Wanderer alone → Advance to C | Lose 59–70 | 1 |
| Peregrine → Move to A and Wanderer → Move to C | Win 70–11 | 2 |
| Those same scouts, plus the other four → Move to B | Eliminated at 25–51 | 0 |
| Alpha to A and Bravo to C, both Move | Eliminated at 21–49 | 0 |

The one-order win has a cost. Wanderer dies at 7.9 s. Red first claims C at 21.9 s instead of 6.4 s on Auto. Blue takes C back at 46.5 s. Sending the four middle hulls to B lets Red claim C by 10.2 s. That extra command changes both the route and ability use. The four captains use seven abilities if left alone, zero with the manual Move. These results cannot attribute the entire reversal to one mechanism.

Slipstream is situational. With both scouts on the outside relays, triggering their abilities before launch wins 70–29. Triggering them 0.5 s after the first shot loses by elimination at 49–67. Neither beats leaving these two abilities unused here.

## Blackout on Drift belt • Stage the line

Untouched Auto wins at 88.2 s. Only Sparrow survives with 100 hull. Move the fleet to the middle (800, 500) and it is eliminated at 33.3 s. A wide Advance north to (800, 200) loses at 50.2 s.

Instead, keep the fleet in Line, Move to (450, 500), short of the middle rocks, and select Auto for the fleet one second after the first shot, around 5.1 s elapsed. **Six survive with 1,091 hull** and the fight ends at 52.3 s. Leaving them at that exact spot wins by timeout at 110 s with seven survivors. That parked result is fragile. Nudging the point 25 units up, down, left or right, or 50 left or right, loses in all six variants. Returning to Auto at 0.5, 1, 1.5 or 2 seconds after contact wins at all seven positions. Switching immediately loses at the original point.

## Turn one • First Light to Seraph

Choose Standard, seed ASTERION and Mara Voss. Jump First Light straight to the guarded gate without support. Every plan below wins. Compare the crews and hull that persist into the campaign.

| Orders | Finish | Surviving crews | Hull |
| --- | ---: | ---: | ---: |
| Auto | 18.6 s | 4 | 381 |
| Fleet Move to A | 26.5 s | 3 | 264 |
| Fleet Advance to A | 24.0 s | 3 | 337 |
| Move to A, Abilities before launch | 20.0 s | 4 | 351 |
| Same Move, Abilities 0.5 s after first shot | 17.1 s | 4 | 416 |
| Same Move, Abilities 2 s after first shot | 19.0 s | 3 | 405 |

With the same Move, triggering Abilities at 0, 0.5, 1 or 1.5 s after first contact keeps Tempest alive. Waiting 2 s loses that scout. Sampling three admirals on each of ASTERION, SOLACE and MORNING, the 0.5 s plan preserves four crews and earns service for all four in 9/9 runs. Auto preserves four in 3/9. Move alone does so in 0/9. The gate name changes with the seed. These selected examples check repeatability, not campaign-wide odds.

## One refinement

Use the existing battle notice once on the first direct Move or Advance that takes ships off Auto. A possible line is **“You now trigger these ships’ abilities. Auto gives control back.”** The Auto tooltip and Field guide → Battles → Steer and attack already explain the delegation rule. The ordinary deployment hint simply says “Orders set. Begin when ready.” The in-context reminder would make that cost visible while leaving timing and tactics up to the player. No combat changes are needed for this recommendation.

## Repeat

Run from this folder with Node 22 and release commit 119aedd available locally.

```sh
sh run.sh > repeat.json
cmp results.json repeat.json
```

The helper reads an isolated archive of the shipped 0.16 presets, campaign actions, recorder, queued orders and Helm WASM. No game source or save is changed. Scripts use the real commands at 30 Hz with stock formations and deployment. Contact means the first shot from either side. Warning pauses resume without additional orders unless specified. The Flight school checks use its own contact pause and the matching critical hull threshold. Time is simulated, shown to one decimal. Hull sums use the per-ship rounded campaign report and scores use the displayed integers. This is a simulation study, not a user test.

In `results.json`, ship IDs start at zero in roster order. `used` counts friendly ability activations including Auto. `pilots` pairs surviving crews with hull. `flightTiming` pairs Daybreak's hull with the surviving count. `stageOffsets.atDelays` lists survivors on wins and zero on losses for delays 0, 0.5, 1, 1.5 and 2 seconds.
## 0.18 follow-up

The first manual order outside lessons and practice explains responsibility for abilities. Flight school offers a contextual rescue if Daybreak triggers the regular critical hull alert after Fleet Focus. [Browser journeys](../../tests/play.spec.js) replay the rescue and the single-scout order in Split horizon. The simulator itself is unchanged.
