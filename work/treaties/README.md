# Treaties and late campaign decisions

**Recommend showing exact terms and waiting to cancel trade while a long truce still protects the border.** Keep aid available at full trust. The recipient still gets the credits. Keep the signing fee, experience, cooldowns and income.

## Two small changes

* `terms.patch` shares the economy’s per-partner yield with Diplomacy. It previews the player’s credits and science, actual trust gain, cancellation cost and earliest war and trade turns. A short hint names an enemy already known to the player and explains the 60-trust decision. Public alignment warnings distinguish the last chance to cancel from a truce that could outlast the race. The aid log stops claiming trust rose at the cap.
* `delay.patch` lets an aggressive rival keep collecting trade income until one turn before the existing truce expires. The earliest legal war date stays the same. A player may still cancel at any time. Rival orders and subsequent events can change in an existing campaign. Save structure and combat replays stay intact.

## What changed a decision

The eight positions in `saves.json.gz` are serialized campaigns generated through legal orders and validated on reload. See `forks.json` for the branches and starting hashes.

* **SOUND-21, Idris, turn 15.** Khar was at war with the Choir. At 45 trust Khar took Tallis on turn 17 and won by Dominion on turn 25. A 25-credit gift raised trust to 70. The same policy then reached Alignment on turn 19 without a defense. The threshold deters a second front while that war lasts. A rival with no other war can still contest an alignment.
* **SOUND-24, Tess, turn 23.** Cancelling the Choir pact at 3/5 removed 20 credits and four science per turn, eight Legacy and 20 trust. It allowed war on turn 24. Delaying cancellation to 4/5 let the Choir win on turn 25 before the next player command. **SOUND-6** had a longer truce. Cancelling on turn 19 allowed new trade from turn 22 and war from turn 24.
* **SOUND-1 and SOUND-7.** Aid transferred the full 25 credits at trust 78 and 100. The gains were 22 and zero. Across the 48 ordinary runs, 127 of 1,115 legal offers sampled at the start of turns 11 onward overstated the gain, including one at the cap. These were available options, not purchases.

### Trade or build an Exchange

One legal decision followed by four end turns without further orders. Deltas use an idle copy of the same save. Both Exchanges cost 20 credits and 15 alloy and took one turn to complete.

| Idris save | Trade after one turn | Trade after four turns | Exchange after four turns |
| --- | --- | --- | --- |
| SOUND-10 turn 19, Khar | +5 credits | +65 credits, +16 science | +16 credits, −15 alloy |
| SOUND-8 turn 18, Choir | −15 credits | −15 credits, zero science | +4 credits, −15 alloy |

On SOUND-8 the Choir signed after peace and aid, then immediately broke the pact despite a truce until turn 24. The diplomatic loss was 20 trust. Replaying that save on the integrated build produced +5, +25, +45 and +65 net credits over four turns and +16 science in total. See `integrated.json`. The surviving pact on SOUND-10 benefited both sides at different rates.

## Repeated deals and rival behavior

Two scripts used the same 24 Commander seeds, SOUND-1 through SOUND-24, and delegated all tactical battles. Idris prioritized three worlds and development. Tess prioritized a vault and four worlds. Nine policies gave 432 campaigns per build. These are paired stress tests. They cannot estimate human win rates.

| Policy | Baseline wins, Idris / Tess | With delay, Idris / Tess |
| --- | --- | --- |
| Ordinary trade and aid | 13 / 17 | 13 / 16 |
| At most one signing per partner | 9 / 14 | 9 / 14 |
| Wait for natural trust | 7 / 15 | 7 / 15 |
| Skip trade and aid | 4 / 9 | 4 / 9 |
| Support all partners below 60 | 17 / 14 | 17 / 14 |
| Begin support after alignment starts | 14 / 17 | 14 / 16 |
| Support only those in a known war after alignment starts | 14 / 17 | 14 / 16 |
| Drift pilots instead of Trade envoy | 19 / 16 | 18 / 16 |
| Sign and cancel repeatedly | 2 / 2 | 2 / 2 |

The repeated-signing script spent orders and fees on 737 agreements, including 594 repeats. It kept the XP but reached High command later on average with both leaders. It won 4/48 against 30/48 under ordinary diplomacy. Renewal after a broken agreement remained useful. Blanket aid also involved a meaningful choice between safety and other orders. It helped Idris and cost Tess three wins in the sample.

In ordinary runs, cancellations before any payment fell from **20/233 to 9/223**, including **11 to zero** during longer truces. Incoming colonial assaults moved from 29 to 30. Immediate breakups outside a longer truce still happen and can delay an impending attack by one turn. The AI experiment changed only `rivals.js` between the recorded builds.

## Reproduction

From the repository root on the source fingerprints in `sweep.json`, run the following commands. The AI trial and panel checks use private copies. The template test substitutes text for artwork and DOM helpers. It verifies wording and state, without a browser layout check.

```sh
node work/treaties/sweep.mjs 24
node work/treaties/delay.mjs 24
node work/treaties/forks.mjs
node work/treaties/terms.mjs
node work/treaties/terms.mjs --delay
```

After integrating both patches the following checks replay the saved decisions against the live modules.

```sh
node work/treaties/terms.mjs --live --delay
node work/treaties/forks.mjs --delay
```

`find.mjs` searches fresh campaigns for similar examples. `fixtures.mjs` recreates the save archive on the original revision. Changed AI policies can produce different histories from the same seed.
