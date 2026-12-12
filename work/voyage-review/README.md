# Who gets the keeper’s shield?

**Keep the existing rewards. Put a ship’s record beside its name when the player makes the permanent appointment. Let the ending remember what happened to that ship.**

In 0.14.0 I sent First Light from Solace to Seraph on turn 1, delegated, then opened Mara’s *Follow the lamp*. The [battle report](../../src/battle/report.js) distinguished three frigates. The [appointment list](../../src/campaign/voyages.js) described all three as “Frigate · First Light · Seraph”. I branched the same save at this choice.

| Recipient | Returning from Seraph | Turn 15 at Kharos | Ending |
| --- | --- | --- | --- |
| Peregrine | 150/150 hull, 2 kills | Survived with 106 hull, 3 kills here | Concord Dominion, turn 15 |
| Daybreak | 10/150 hull, 1 kill | Lost in defeat | Choir Alignment, turn 26 |
| Sparrow | 150/150 hull, 0 kills | Lost in victory | Concord Dominion, turn 15 |

Show hull, kills and stars before appointment. The keeper adds 45 shield and leaves Daybreak at 10 hull. That makes the next promotion feel personal. In a separate branch I founded an Academy on Iris and sent Wayfarer through Iris to Kestrel. On turn 2 Field teams gave Daybreak 22 hull. Deep scans left it at 10 and earned 8 more alloy.

## Carry the decision through

The [ending](../../src/galaxy/panels.js) pairs a fixed coda with one dated event. For Peregrine the last event was its second star on turn 12. Daybreak’s last battle was already outside the twelve reports, but its service record still knew the date and place of loss.

[The prototype](memory.mjs) keeps that dated event and personalizes the coda when the evidence allows it. It uses the last report for a confirmed survivor in the decisive capture and the durable loss entry for a memorial. Retired or disbanded crews keep their ordinary ending. Escape the text in the UI because ships can be renamed.

> When the Concord took Kharos, Peregrine had 106 hull left.

> The keeper left a second lamp burning for Daybreak.

A signal can start the same relationship. With Tess on seed `15`, send Wayfarer via system 1 to Corvus. Buying the charts gains 18 science and expands the chart from 9 systems to 13, while surveys stay at four. A commission instead gives Sparrow 2 one star. After First Light visits the gate for the fifth survey, Tess can give that crew Echo navigation on turn 1. Name the frigate in the resolution message. The drydock and colony alternatives already have lasting consequences through [fleet composition, occupation and recovery](../../tests/voyages.test.js).

## Correct the guide

* **Service.** Daybreak survived five engagements through Hesper, dealt zero damage there and still showed four “battles” and one star. A commissioned veteran starts at two before any battle. Label this number “service points” and explain [the rule](../../src/campaign/conflict.js) in [Meet your admiral](../../src/ui/manual.js). “Earn one point by dealing damage and surviving without escaping. At 2 and 5 points, earn a star worth 6% more damage.”
* **Drift pilots.** “All ships fly 15% faster in battle. Starting next turn, fleets made entirely of scouts get one extra jump.” The [movement rule](../../src/campaign/state.js) checks every hull.

## Reproduce

Run `node work/voyage-review/review.mjs` and `node --test tests/voyages.test.js` from the project root. The three endings use Commander, ASTERION, the same [push policy](../balance/style.mjs) after appointment and delegated combat. The policy reacts to changing conditions. These are scripted examples of different outcomes. They cannot establish a best recipient.
## Integrated follow-up

The game now shows a crew's hull, kills and stars in the appointment decision. Its ending uses the stored service events for a loss and a ship's final hull only when it took part in the confirmed capture. The three outcomes in the table reproduced under the new movement rules. Run `node work/voyage-review/review.mjs --save-endings` to refresh [the completed campaigns](endings.json.gz). [Browser checks](../../tests/strategic.spec.js) return to the victory and defeat panels after loading them.
