# Broken Tide after the opening

I would ship the combat and economy rules I played. On desktop the title makes New campaign easy to find. I chose Idris, started research on Resonance theory and sent Haven to Iris. Founding an Academy raised science income from 7 to 17 and left two orders for a project or the nearby gate. The biggest opportunity is helping players spot an equally consequential choice near the end.

## 1. Give a rival’s second capital a visible warning

On seed `3`, turn 17, the map said **Alignment · 1/5** and **Protect your beacons**. The Victory standings showed Veyr held two capitals. The saved turns put that threat on the board as early as turn 15. I loaded the same save twice in Chromium.

| What I clicked | Ending |
| --- | --- |
| End turn three times | Veyr won by Dominion on turn 19. |
| Cancel the Veyr pact. Next turn declare war and jump First Light twice to Kharos. Delegate, then end turns. | Peregrine came home with 61 of 150 hull. All three ships survived. The Concord won by Alignment on turn 21. |

The [earlier review](../midgame/) found one race could hide another. All 13 Dominion losses here followed a turn when a known rival held two capitals. In ten, both sites were charted. A search for attacks on those sites turned three losses into wins.

**Show “Veyr · 2/3 capitals” beside the race and link to known capitals and pact terms.** Preserve the beacon warning. Of 272 turns with a known two-capital rival, 166 also had a network to watch.

## 2. Explain what decided the finish

On seed `8`, I saw **The Concord falls** above a victorious report from Veyra. The numbers below the fold told the story. The Concord led Legacy 466 to 360. The Choir finished its fifth funded turn while the Concord had four. In 23 of 38 Alignment endings the last engagement was absent or at least five turns old.

Give the decisive comparison one line beside the artwork. In the three simultaneous finishes, name the qualifying empires and their Legacy scores. Keep the crew’s service record and replay underneath.

## 3. Give returning players another map to try

Every visit to New campaign after a completed game offered ASTERION again. Keep it for a first game. After a finish, offer a fresh seed with a visible option to replay the previous one. A short preview could compare the charted lanes leaving each colony prospect.

Switching only Haven’s first destination, retaining its charter and subsequent decision policy, changed the winning faction in 34 of 64 pairs. Eighteen changed the player’s win or loss. Idris’s Academy won on science-rich Iris on ASTERION and lost on alloy-rich Tallis. On ODYSSEY the same policy lost on science-rich Kestrel and won on alloy-rich Aurelia.

## Rules I would keep

* **High command at 28 XP.** The last rank, signal choice or voyage decision came by turn 10 in 52 runs. The median game ended on turn 20. Moving the threshold to 32 XP shifted median promotion from turn 9 to 10 but cut early attackers earning it from 13/16 to 8/16. At 42 XP only three earned it.
* **Five funded turns.** Once player alignment began, issuing no further orders changed the winner in 11 of 43 paired branches. In 32 the idle player faced battle. An occasional quiet finish is a reasonable reward for preparation.

## Evidence

[Recorded results](results.json) cover 16 Commander seeds with four policies and delegated battles. This is a comparison of scripted choices. The attack search used hindsight. It establishes that a response existed. It cannot estimate how often people would find it.

Run from the project root with Node 22 and Playwright Chromium. The first command copies campaign modules into the ignored local `.cache/` and produces saves. The last plays the opening and both Kharos branches at 1366 × 768 with a local, in-memory build. Results and save names depend on the measured 0.6.0 build.

```sh
node work/final-review/sweep.mjs
node work/final-review/capitals.mjs
node work/final-review/screens.mjs
```
