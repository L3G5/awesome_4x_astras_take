# Campaign balance playtest

I recommend the rules recorded in [recommended.patch](recommended.patch) and the separate [visitor correction](visitor.patch). They are already integrated in the build checked in [integrated.json](integrated.json). The clearest gain was giving the player a useful choice when an alignment begins.

## Try the same turn three ways

Load the scripted Commander economy opening on WATCH, turn 15. The three beacons are active. The original plan loses two sites and the Choir wins on turn 23.

* Send 25 credits to Khar. Trust rises from 45 to 70. No beacon is attacked and the player wins on turn 19.
* Send fleet 1 to Phaedra instead. Kestrel holds twice and the player wins on turn 19.
* Send that fleet to Kestrel. Phaedra and Solace fall. The Choir wins on turn 23.

On ODYSSEY, a turn 14 move to Aurelia changes the outcome of a turn 16 attack. Winning there secures alignment on turn 18. Each branch spends a real order and resumes the same policy from the same serialized game. These are selected examples from development maps. [Before](fork.json) and [after integration](integrated-fork.json) agree.

## What changed

* Beacons bring two frigate guards on either side. Ordinary colonies keep their inexpensive defenses. A bastion still adds two frigates. A saved pending beacon battle from an earlier build would gain the new guards when its deployment is rebuilt.
* Rivals compare local defense with the strongest adjacent armed enemy visible from a colony. They reinforce exposed borders, prioritize threatened homeworlds and beacons, and avoid sending very small groups after unimportant colonies.
* On Commander and Admiral, an empire in one war can contest another empire's more advanced public alignment. It needs three target sites, a plausible route and a healthy force with time to arrive. Trade cancellation and truces cost time. At 60 trust the rival declines this second front. Normal first-war decisions remain in force. The route estimate cannot predict later moves or changes in gate access.
* Declaring war recalls visitors sharing a third empire's system. Previously two hostile visitors could remain together at Hesper on turn 20 of KEEL-12, Explorer, fixed planner. [Reproduction](passage.json). On the original 1,344-run sample, 22 hostile fleet observations at player turn ends fell to zero with the fix. The count includes repeated sightings.

## Fresh maps

RILL-1 through RILL-40, three policies per group and level, 120 campaigns per cell. The first number is the control. The second uses the recommended rules. The [peaceful comparison](latest.json) uses an unchanged source control. The [military comparison](streaks.json) includes the visitor correction on both sides to isolate the balance rules. Both used the same Helm binary, SHA-256 prefix `fcd3e390ec0504cd`.

| Peaceful campaigns | Player wins | At least one beacon attacked | Invasions held | Mean battle offers |
|---|---:|---:|---:|---:|
| Explorer | 111 → 116 | 8 → 3 | 0 → 2 | 0.43 → 0.39 |
| Commander | 76 → 74 | 41 → 65 | 4 → 39 | 0.88 → 1.41 |
| Admiral | 48 → 70 | 31 → 48 | 9 → 32 | 0.94 → 1.26 |

| Military campaigns | Player wins | Rapid retakes | Runs with 3+ rapid captures of one world | Mean battle offers |
|---|---:|---:|---:|---:|
| Explorer | 45 → 40 | 323 → 186 | 26 → 4 | 7.82 → 8.46 |
| Commander | 36 → 51 | 406 → 186 | 40 → 13 | 9.02 → 8.62 |
| Admiral | 49 → 53 | 347 → 143 | 29 → 9 | 8.23 → 7.99 |

On Commander, military defenses held in 126 of 2,110 invasions before and 212 of 1,669 after. Across all levels, immediate same-turn retakes stayed close at 161 and 162. The longest rapid sequence fell from seven captures to four. Counterattacks can still punish an exposed advance.

The main tradeoff is that Admiral can be easier than expected. Aggressive rivals also fight each other. A cautious player can exploit that distraction. Explorer still permits consistently peaceful openings. Military expeditions on Explorer were harder for the scripts than its name suggests. Test the difficulty descriptions with human players before changing economic bonuses.

## Controls and limitations

The runner takes one immutable snapshot per command and writes disposable module copies only within this folder. Each JSON records source fingerprints, seeds and candidate deltas. `sourceChanged` lists concurrent edits made after the snapshot. The live modules and unchanged copy gave identical final-state hashes in 14 runs [before](parity.json) and another 14 [after](integrated.json) integration. All seven campaign tests passed after integration. A follow-up run passed all nine tests after two more were added.

* Peaceful policies use a research and trade rush, an expedition through a Warden gate, or early bastions. Military policies rush, muster a larger force, or follow the frozen original planner. The separate trade-only and adaptive planner probes are excluded from the tables.
* Each command goes through the campaign API. Battles use actual delegated Helm resolution. A rapid retake follows a player-involved capture of the same system in the same or next turn. Rivals fighting each other offscreen are excluded. Offers omit lone garrison encounters eligible for automatic handling. These are estimates of interruptions when that option is enabled.
* Validation checks saved states and compares resolution of the first battle with a JSON round trip. Scripted outcomes depend on the chosen policies, maps and delegated combat. They cannot measure manual play or predict human win rates.

## Experiments and reproduction

In [phase 1](phase1.json), blanket wars drove the economy opener from 10 of 12 wins to zero. Stronger ordinary defenses raised the fixed planner's battle offers from 12.17 to 16.42. Mandatory rest after capture reduced early offensive wins from two to zero. [Phases 2](phase2.json), [3](phase3.json), [4](phase4.json), [5](phase5.json), [6](phase6.json) and [7](phase7.json) compared trust, force size, timing and border priorities. [KEEL](holdout.json) and [the corrected comparison](checked.json) used an earlier Helm build. The tables above use only RILL.

Run from the repository root. The default control always uses current source. After integration, `before=1` reconstructs the earlier rule snippets in memory for comparison. Exact historical results require matching engine and campaign versions. See [rules.mjs](rules.mjs) for experimental switches.

```sh
node work/playtest/unit.mjs control
node work/playtest/parity.mjs
node work/playtest/forks.mjs
node work/playtest/passage.mjs before=1
node work/playtest/summary.mjs latest.json
node work/playtest/summary.mjs streaks.json
node work/playtest/run.mjs before=1 names=control,proposal+recall styles=invest,voyage,guard,quiet,adaptive n=40 prefix=RILL levels=standard,calm,fierce validate=1
node work/playtest/run.mjs before=1 names=control+recall,proposal+recall styles=push,march,auto n=40 prefix=RILL levels=standard,calm,fierce validate=1
```
