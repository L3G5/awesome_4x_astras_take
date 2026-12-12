# Queued waypoints

Run `node work/orders/waypoints.test.js` from the project root. The tests exercise the real C++ simulation through WebAssembly and round-trip the game's version 1 recordings.

## Battle view integration

Keep the existing recorded simulation as the object for the board, reports, abilities and placement previews. Create one controller for the lifetime of that encounter.

```js
import { createOrders } from '../../work/orders/waypoints.js';

const sim = recordBattle(config);
const orders = createOrders(sim);

function issue(command, options, queued) {
  const n = queued
    ? orders.append(selected, command, options)
    : orders.order(selected, command, options);
  if (!n) announce(orders.error);
  return n;
}

function updateQueueButton(button) {
  button.disabled = !orders.canAppend(selected, aim || 'move');
}

function advance(seconds) {
  const ticks = orders.step(seconds * speed);
  board.update(sim.events);
  return ticks;
}
```

Use `orders.deploy(selected, options)` for Arrange and `orders.resolve()` for Delegate. Both discard affected routes on success. Delegation preserves existing retreats. Use `sim.ability(selected)` directly to keep the current route. Route all live time through `orders.step`. Its return value is the simulated tick count. Visual and sound events stay in `sim.events` in tick order with Helm's usual 1,024-event frame limit.

## Controls and feedback

- Shift + right-click can append a Move on open space, Advance when aimed, or Focus on an enemy. Pass the actual Shift modifier separately from additive selection, which also covers Ctrl and Meta. Keep the modifier through a facing drag.
- A one-shot Queue button gives touch users the same choice. Clear it on success, selection changes or Escape. On a failed append, keep the route and show `orders.error`. Falling back to a replacement would erase the player's plan.
- Ordinary orders replace the routes of the ships that receive them. `orders.clear(ids)` cancels only pending legs and returns the number of changed routes. A successful Hold also stops movement.
- `orders.depth(id)` counts future legs. A roster label such as “Move +2” fits beside the current order. `orders.route(id)` returns a fresh list of frozen `{command, x, y, heading, formation, target}` entries, omitting irrelevant fields. Each shared leg has the same object identity across participants.
- Draw a selected ship's pending path from its current `tx,ty` through the requested group centers. Resolve a final Focus with `sim.ships[leg.target]` each frame. Deduplicate overlapping markers by leg identity. Position and heading previews for the active movement use `sim.preview`. Future slots depend on survivors and positions at dispatch, so use dashed center lines for those.

## Queue rules

`canAppend(ids, command = 'move')` checks eligibility before choosing a destination. The accepted commands are Move, Advance (`attackMove`) and a final Focus. Only live, mobile blue ships still in battle participate. Retreating ships keep withdrawing. An active Focus or Escort, a queued Focus, or six pending legs on any participant prevents appending to that selection. An invalid destination or enemy leaves the queue intact.

An idle selection starts its first order immediately. Otherwise the new leg follows the active Move, Advance or Regroup and any pending legs. Newly included Auto ships wait on Hold. Separate groups can join at a shared leg. That leg starts as a single formation order once all surviving participants are ready. A ship removed by a new command, destruction or escape releases its peers. A lost Focus target drops just the final leg.

Move and Regroup continue within one hull radius of their assigned slots. Advance waits for Helm to finish engaging nearby opponents. Sustained hits keep that leg active. If an obstruction stops movement for five seconds or prevents closer approach for fifteen seconds, the ship can proceed to its next leg. Both timers allow extra time for slow turns or travel. A player can always issue a replacement. Only intermediate legs can be skipped. The last destination uses Helm's normal movement behavior.

## Recording

Helm retains fractional time. While waypoints are pending the controller advances at most one 30 Hz tick per call into Helm. It records each dispatched leg through the usual `sim.order`, including the surviving IDs and original formation options. Commands at the same tick retain insertion order. The recorder stores a Hold immediately when an Auto ship joins a waiting group. Unissued intentions stay local to the live encounter. Replay needs no queue logic and displays the orders that took effect. The existing input and byte limits on recordings still apply.
