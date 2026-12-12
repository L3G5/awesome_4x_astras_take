# Continuing a plotted course

**Offer Travel on each eligible row of the fleet registry.** Leave Locate and the ordinary one-step Continue available. The best use of this shortcut is dispatching a fleet without opening its inspector. A player preparing an attack can still move just one step, change course or spend those orders elsewhere.

On turn 14 of `ODYSSEY`, Quill 2 has three orders available and two safe jumps toward Bellatrix. The recorded sequence goes to Arden, starts a beacon at Aurelia, then continues to Tamar. Travel would postpone construction. The choice belongs to the player.

## What one click buys

[The replay](results.json) covers turns 8 onward in 64 Commander campaigns. These are scripted decisions across 16 seeds with the same four policies as the [midgame review](../midgame/README.md).

* Of 1,802 jumps, 535 continued a plotted destination. Travel offered 242. The first applicable reason kept 103 unsurveyed approaches, 86 final orders, 73 hostile approaches, 18 paid folds and 13 blind crossings manual.
* The replay accepted Travel only where every issued command matched the recording in sequence. Four offers would have interrupted another choice. **208 presses issued 238 ordinary jumps**, a saving of 30 movement presses. The remaining 297 continuations stayed manual. All 833 turn results matched the original state and its recorded digest.
* **Starting in an open registry**, 79 accepted trips were the fleet’s first move that turn. They took 107 jumps. Locate plus Continue would require 79 + 107 presses. Travel would take 79, saving 107. This includes 28 of the 30 movement presses above. The two savings overlap. If the fleet is already selected on the map, opening the registry costs an extra press.
* Only 46 turn starts offered several eligible fleets. On nine, all those destinations were followed. A simulated **Continue safe routes** gave each fleet one jump in registry order, leaving one order free and stopping at new information. On 33 of those 46 starts it spent an order on at least one course the recording changed or skipped. On 11 it stopped after moving only one fleet.

These are estimates from identical command sequences. No human input timing was measured. The automatic policy accounted for 20 of the 30 saved movement presses, so the case for another permanent map control is weak.

## Prototype interface

[`travel.js`](travel.js) reads the campaign and emits one ordinary action at a time. Build the preview while drawing the row and retain it for that click. Show the stops and order budget. For example, **Travel up to 2 · Sundrift → Antares · 3 orders left or more**. The destination can be farther away. One order and one move pay for each jump. No fee is accepted.

```js
const plan = previewTravel(s, fleetId) // optional third argument reserves more orders
// Display Travel only when plan.via.length > 0.
// On the explicit click, while the same campaign remains active
for (let i = 0; i < plan.via.length; i++) {
  const step = travelStep(s, plan, i)
  if (!step.action) {
    toast(step.reason)
    break
  }
  if (!apply(step.action)) break
}
```

The ordinary handler owns cost, Undo, selection, saving and feedback. Undo reverses one leg. Never start or resume Travel on load, Undo or turn change. Discard the preview after the click. Show an arrival summary from the actual final location and remaining orders.

`via` lists world IDs. `left` is the minimum balance. `reason` describes the expected stopping point. At least one order stays available. A surveyed stop beyond present sensors can appear later in the forecast if an ordinary lane will bring it into view. `scanFrom` marks the first such index. The helper checks every departure against live sensors and the original course. A new diplomatic or fleet contact stops the trip. Neither a known signal nor a viable ark settlement is passed over. The helper makes no route choices for unplotted fleets.

## Replay and inspect

Run from the project root with Node 22.

```sh
node work/routes/travel.test.js
node work/routes/checkpoints.mjs
node work/routes/replay.mjs
```

The ten focused tests include a pair of identical-looking charts with and without a hidden fleet. The replay uses serialized, validated campaign saves created by ordinary play. Generated files stay in the ignored `.cache/` here. These examples refer to the measured build. Regenerating after campaign changes can produce other checkpoints.

| Save | What to check |
| --- | --- |
| `registry.json` | Wayfarer reaches Antares via Sundrift. Five orders become three. The next blind crossing stays manual. |
| `contact.json` | Wayfarer leaves Pax with five orders. At Meridian it spots Vigil 2 and Seabird 2. Four orders remain. |
| `paid.json` | Arden to Aurelia costs 10 credits. Travel stays unavailable. |
| `pivot.json` | Quill 2 can pause for the beacon at Aurelia. |
| `diverge.json` | Two old routes head through Nyx. The recorded orders favor First Light and redirect Sparrow 2. |
| `reroute.json` | The old path reverses after reaching Carina. Travel stops before spending the second order. |

The [separate routing experiment](routing.md) tracks what changed when both player and rival pathfinding were revised in isolated copies.
