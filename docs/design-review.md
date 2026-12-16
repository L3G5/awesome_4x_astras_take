# What one turn should change

[The 0.22 midgame study](long-horizon.md) follows orders, research, population and promotions beyond turn ten. The examples below cover earlier builds.

I used two questions to review *Asterion Reach* and build *Broken Tide*. Can I explain what happened to a ship I cared about? Can I change the course of a campaign by choosing the right job for one more person?

## A peaceful opening should be a choice

Replaying the previous game's archived ASTERION campaign reproduced its turn 27 save after 123 commands. The player had five colonies and had surveyed 37 of 42 worlds. There had been no fleet battles. The player used only 88 of the 231 available orders. Across 100 starting seeds, 55 offered only one immediately eligible colony of the two surveyed prospects. See the [opening audit and replay](../work/campaign/).

[Soren Johnson's account of designing orders](https://www.designer-notes.com/old-world-designer-notes-1-orders/) gives a useful standard. An order to move one force is interesting when those resources could have moved another.

The new first turn puts two viable sites and a guarded gate within reach. Compare Iris and Tallis on ASTERION. Landing costs two of the four starting orders including the jump. First Light can challenge the gate with a third. With the last order you can send Wayfarer to reinforce it or start a project. A peaceful opening can send the scout to the frontier instead. Research and job assignments are free.

## The fourth ship should count

The most consequential surprise in the old game came from **how the defenders were grouped**. Four frigates attacked four frigates under an identical 48–48 forecast in each test. Against one group of four, only the attackers remained in orbit in 3 of 100 trials. Against two pairs, the attackers held the orbit alone in all 100. The forecast added up every opponent. The combat routine fought each group in sequence. The [paired experiment](../work/critique/#where-the-original-breaks-that-connection) records both sides' survivors.

In the new game the local defenders participate together. Supporting fleets spend an order and a jump to join an attack, retain their names in the battle controls and return to their own places of origin on withdrawal. One ship can leave its wing's route while the rest follow the original plan.

[Bart Stewart's critique of tactical workload in 4X games](https://www.gamedeveloper.com/design/five-suggestions-for-4x-fun) argues that routine tactical decisions can crowd out strategy. Simply adding more battles would have made this worse. **Take command**, **Run plan** and **Delegate** use the same fixed-step C++ simulation. Run plan executes the orders already given. Delegate turns the ships over to their captains. A captain handles abilities on Auto. When you take command of a ship, you control its abilities.

One order is sometimes enough. In [Split horizon](https://l3g5.github.io/awesome_4x_astras_take/#battle=divide), Auto lost 52–70. Sending Wanderer alone to C led to a 70–11 win. Wanderer was lost. Sending four more ships to the middle on top of two scout orders resulted in defeat by elimination. The [order study](../work/agency-review/) also records a first-contact rescue where changing one scout's order saved the crew.

![First contact with Sparrow escorting the scout through the relay](screenshots/first-contact.webp)

## A sixth person can save a workplace

[Johnson describes the effort of reassigning citizens for tiny timing gains](https://www.designer-notes.com/old-world-designer-notes-6-citizens-and-specialists/). [Civilization VI player Stormwinds](https://steamcommunity.com/app/289070/discussions/3/3409804177173154548/) describes trusting ordinary assignments while wanting control over exceptional choices. I gave each colony a standing priority and made individual assignments optional. In a [scripted comparison](../work/jobs-balance/), specializing colonies and frequently revisiting manual jobs each won 91 of 160 campaigns. The first policy averaged 10.9 job changes and the second 42.5.

The best test of growth came from a full colony. Try [Room for six](https://l3g5.github.io/awesome_4x_astras_take/#scenario=solace) or load the [turn-three checkpoint](../work/growth-review/opening.json). The scenario starts on Balanced. The download starts on Growth. Commission a Laboratory on Solace with the Exchange marked for replacement. Preview two priorities in Jobs.

| Solace | Credits now | Worker six due | Laboratory due | Exchange on turn 5 | Local credits on turn 5 |
| --- | ---: | ---: | ---: | --- | ---: |
| Growth | 17 | Turn 5 | Turn 5 | Kept, two brokers | 23 |
| Balanced | 22 | Turn 7 | Turn 5 | Replaced | 13 |

Growth resolves before a building takes its slot. The earlier interface compared the buildings at today's population, so it showed a loss of income even when the Exchange would survive. Jobs and Build now simulate the completion turn, including the arrival and any applicable research. The [paired runs](../work/growth-review/) explain the assumptions. The result can change if you change your plans again.

The scenario checks the outcome, so there is room to improvise. Solace begins with 20 growth stored. A turn of Growth adds 60. The next turn’s base 24 already gets the colony past 100, leaving both growers free to change jobs. The sixth resident will take a job automatically under a priority. With manual staffing they will arrive as a clerk.

The [two complete campaigns on ASTERION](../work/evidence/) test a different question. Is there ever a good reason to take growers off the job? On Tallis two growers spent two turns mining, then went back to the fields. That delay in the sixth arrival bought 16 alloy, enough to commission the last beacon a turn early. Concord won on turn 22. Leaving the growers in place led to a simultaneous finish and a loss on Legacy a turn later. The tie also exposed a problem in the interface. The rule was below the standings. The current tiebreak now appears above the progress bars.

## A name should lead somewhere

[Fraser Brown enjoyed seeing earlier character choices resurface in Old World](https://www.pcgamer.com/old-world-review/). [Josho Brouwers found the same game's characters too detached from his strategy](https://www.ancientworldmagazine.com/reviews/old-world-2021/). Both reactions informed the decision to put a single personal voyage in the admiral's hands. Its reward goes to a ship or a place you choose. Check its hull or work rate, appoint it, then see what happens to it.

The Logbook follows a crew across fleet splits and renaming. The voyage remembers the original appointment even after the ship leaves service. In [three continuations of the same campaign](../work/voyage-review/), one crew survived a decisive capture and two other careers ended in different losses. A promotion or a dead crew can be remembered without interrupting every turn with another choice.

## Mistakes that showed up in play

- **A preview can promise the wrong order.** In [the touch audit](../work/orders-review/), a drag from Cloudline previewed four paths and moved just one ship. The game now draws one path and names the recipient. Canceling keeps the original wing and queue. The [W3C guidance on dragging](https://www.w3.org/WAI/WCAG22/Understanding/dragging-movements.html) also informed the roster, groups and tap-to-target choices.
- **A unit can obey every instruction and still do nothing useful.** Three scouts sat on a contested relay just outside their own range. A single frigate won untouched on 32 of 32 seeds. The captains now close in after a stalled capture interval. The same order lost all 32 retests. See [the relay test](../work/tactics-review/).
- **A better simulation can invalidate a player's history.** Small steering changes can change the winner. Old recordings load the appropriate engine on demand. Practicing a different ending runs in a separate copy. See the [navigation comparisons](../work/maneuver-review/).
- **A warning can arrive in time and still be useless.** On one late save the player was protecting a beacon lead while a rival held two capitals. Changing a treaty and contesting Kharos averted the loss. The [endgame review](../work/final-review/) walks through both outcomes. The map now points to capital threats and Victory lists the available responses. [The third capital](https://l3g5.github.io/awesome_4x_astras_take/#scenario=kharos) puts you at the decision. On this map with these orders, [canceling a pact early enough](../work/turn-review/) is enough to win without taking Kharos.

These are scripted campaigns, browser journeys and specific examples from published reviews. They measure rules, reproducibility and what the interface shows. I have no human win-rate or enjoyment data. Crowded formations can still be slow around obstacles, and touch testing used emulated devices. A useful next human playtest would be to ask someone to tell the story of a crew they saved and explain why a growing colony kept or lost a building, then check that story against the record.
