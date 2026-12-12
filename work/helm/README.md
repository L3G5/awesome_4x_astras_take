# Helm

A freestanding C++17 tactical simulation shared by live battles and campaign delegation. Each battle owns one WebAssembly instance. The core advances in 30 Hz ticks and reads no wall clock. It has no imports. The adapter compiles the module once and keeps the ship and beacon objects stable while updating their fields.

## Build and test

The game can serve the included `helm.wasm` directly. Rebuilding requires Clang with the WebAssembly target and LLD. Put `wasm-ld` on PATH or set `WASM_LD` to its absolute path. Set `CXX` to select an alternate Clang executable.

```sh
work/helm/build.sh
work/helm/test.sh
node work/helm/balance.mjs
node work/helm/browser.mjs
```

`test.sh` runs the native C++ checks and the WebAssembly suite. Run `node work/helm/test.mjs` for the WebAssembly checks alone. The browser check needs the game's Vite and Playwright packages plus Chromium. Set `CHROMIUM_PATH` for a custom executable. It bundles Helm under a simulated Pages subpath and compares the same battle with Node on desktop and mobile Chromium viewports. It tests loading and simulation parity. The game's browser tests cover the interface.

## Start an encounter

```js
import { initHelm, createBattleSync } from './work/helm/helm.js';

await initHelm();
const battle = createBattleSync({
  ships: [
    { side: 0, type: 'frigate', x: 200, y: 460, squad: 0, name: 'Sol' },
    { side: 0, type: 'scout', x: 200, y: 540, squad: 0, hp: 75 },
    { side: 1, type: 'cruiser', x: 1400, y: 500 },
  ],
  rocks: [{ x: 640, y: 390, r: 65 }],
  points: [{ x: 800, y: 520, r: 110 }],
  seed: 87,
});
battle.order([0, 1], 'attackMove', { x: 800, y: 520, formation: 'line' });
battle.order(1, 'escort', { target: 0 });
battle.ability(1);
battle.step(1 / 30);
```

`await createBattle(config)` loads the module and creates one encounter in a single call. Node can load the sibling file or pass its bytes to `initHelm(bytes)`. Coordinates start at the top left of a 1600 × 1000 board. Angles increase clockwise in radians from the positive X axis. The ship limit is 108 across both sides. A field can have up to 16 circular rocks and 8 circular beacons. Leave enough open space for the largest hull to pass around obstacles.

Input ship fields are `side` (0 or 1), `type`, `x` and `y`. Optional fields include `heading`, integer `squad`, `hp`, `maxHp`, `shield`, `maxShield`, `speed`, `turn`, `range`, `damage`, `interval`, `r`, ability `cooldown` and ability `duration`. Additional campaign metadata travels with the ship. The exported `TYPES` table defines the defaults for scouts, frigates, cruisers, carriers and colony ships. Omitted hull and shield values start full. A speed of zero fixes a ship in place.

## Orders and time

The default AI settings are `[false, true]`. A manual side starts holding. Each order replaces the selected ships' previous orders. Supply one ship index or an iterable of indices from the same side. Both `order` and `ability` return the number of affected ships and update their snapshots immediately. Pause by withholding elapsed time. Orders work before the first tick.

| Order | Options | Effect |
| --- | --- | --- |
| `move` | `x, y` | Travel to the assigned slot, firing when possible, then hold. |
| `attackMove` | `x, y` | Stop to engage contacts along the route, then resume. |
| `regroup` | Optional `x, y` | Form up around the selection's center or a specified destination. |
| `focus` | Enemy `target` index | Pursue the requested target. Fire opportunistically when it is out of arc or reach. |
| `escort` | Friendly `target` index | Follow behind the ally. |
| `hold` | — | Stay near the current position and turn to engage. |
| `retreat` | — | Leave at the home edge and preserve remaining hull. |
| `auto` | — | Delegate movement, targets and ability use. |

Group orders accept `formation` set to `line`, `wedge`, `column` or `loose`. An optional `heading` rotates the formation. Slots minimize the sum of squared travel distances. When a tracked ship disappears its escorts or pursuers resume automatic control.

`step(seconds)` returns the number of simulated ticks. It retains fractional ticks across frames. To fast-forward while keeping current orders, use `step(battle.duration)`.

`delegate()` hands all active ships on both sides back to the AI except ships already retreating. It returns the number whose orders changed. Time stays paused until the next step. `resolve()` performs this same handoff, runs to the end and returns the winner. To replay a resolution visually, call `delegate()` at the same tick and advance with `step()`.

## Preview and deploy

Before advancing the clock, a player can position individual ships or an entire wing. Reuse the same options and selection for preview and commit.

```js
const wing = [0, 1];
const start = { x: 410, y: 220, formation: 'wedge', heading: 0.2 };
const slots = battle.preview(wing, 'deploy', start);
if (slots.length) battle.deploy(wing, start);
const destination = { x: 730, y: 420, formation: 'line' };
const goals = battle.preview(wing, 'attackMove', destination);
if (goals.length) battle.order(wing, 'attackMove', destination);
```

`preview(ids, kind, options)` returns a fresh array of `{ id, x, y, heading }` in selection order. It leaves the encounter unchanged. For `move`, `attackMove` and `regroup`, coordinates match the assigned `tx, ty` immediately after issuing that order. The heading is the formation axis. Ships turn as they travel. For `deploy`, the preview shows exact ship positions and facings after placement. Recompute it if any ships have moved since previewing.

`deploy(ids, options)` requires `x, y` and works until the first simulated tick. It accepts a single side and faces ships toward the other side by default. The exported `DEPLOY_ZONE` is 420. Blue hull centers stay at or left of x = 420 and red centers at or right of x = 1180. The whole formation shifts to fit the board and zone. If a rock or another ship blocks it, the engine tries nearby positions within 120 units. Large groups that cannot keep safe spacing may need to deploy in smaller wings.

Successful deployment resets the selected ships to Auto, preserves their health and ability timers and leaves all other ships in place. The return value is the number deployed. If no legal placement is found, preview returns `[]`, deployment returns `0` and the entire group retains its previous positions and orders. `order(ids, 'deploy', options)` is an alias for deployment.

## Results and rules

- `battle.ships[id]` keeps its original index after destruction or withdrawal. Read `alive`, `escaped`, `hp`, `shield`, `kills` and `dealt` for settlement. Damage credit includes shields and excludes overkill.
- `x, y, vx, vy, heading` describe motion. `tx, ty` are the current goal. `order`, `target` and `focus` expose intent. Missing target indices are −1. `cooldown` counts down to a pulse. `abilityCooldown` and `abilityDuration` are remaining seconds. `recharge` is the ability's base cooldown.
- Rocks block movement and pulses. Rear hits deal 25% extra damage. Shields start restoring 5% of capacity per second after six seconds without a hit. The seed varies the initial delay on first contact. All hits within a tick resolve together.
- Uncontested occupation takes four seconds to claim a neutral beacon and eight to take a fully held enemy beacon. Control persists on departure. Contesting stops progress and scoring. A held beacon earns one point per second until challenged. `points[i].owner` is −1 for neutral. `progress` runs from −1 for side 1 to +1 for side 0.
- Elimination or withdrawal ends a battle immediately when a side runs out of active ships. The default goal is 60 points. Set `goal: 0` to disable early victory on points. At `duration` (default 150 seconds), score wins, then the fraction of starting hull still on the field. A remaining tie is a draw.
- `winner` is `null` during play, 0 or 1 for a victory and −1 for a draw. `reason` is `elimination`, `withdrawal`, `control` or `timeout`.
- `events` is replaced on each step. A `shot` starts at `x, y` and ends at `tx, ty`. Other events use `x, y` as the event location. `hit` and `destroy` identify both participating ships. `capture` uses the beacon index as target. `ability` and `escape` identify the source ship. The cosmetic buffer holds up to 1,024 events per step. Resolution discards cosmetics. Use ship totals for cumulative reports.

## Scout check

In the initial implementation, the first scout rushed into the opposing line and was lost in all 64 delegated four-on-four trials. The revised AI prefers nearby unsecured objectives for scouts assigned to capture duty. When a hit leaves a scout at or below a quarter shield, it can shelter behind a larger ally within 300 units for eight seconds. It remains on the board. Issuing a manual order takes control immediately.

The comparison uses identical spawns and seeds 1–32 for each row. Each side in the first two layouts has one scout, two frigates and one cruiser. The opening uses three frigates and a scout against two frigates and a scout in the Breach arena, without a commander bonus.

| Layout | Blue scouts surviving before | Blue scouts surviving after | Blue wins after |
| --- | ---: | ---: | ---: |
| Central beacon | 0/32 | 14/32 | 16/32 |
| Central and two flank beacons | 0/32 | 17/32 | 16/32 |
| Campaign opening | 0/32 | 32/32 | 32/32 |

The opening fleet's mean remaining hull rose from 310.09 to 372.50. `balance.mjs` replays the current engine and accepts an alternate WebAssembly image as its first argument. The larger Winter Crossing preset was still difficult for a fully delegated blue fleet, with zero wins across the 32 seeds in this check. These trials measure automatic play with fixed lineups. See the [individual-order comparison](../critique/tactical-checks.md) for the effects of a player's intervention.
## Archived rules

`HELM_VERSION` identifies the rules for new fights and stored order streams. Every live battle, including campaign delegation, uses `helm.wasm`. The simulator closes the distance if an Auto ship waits at a contested relay with its chosen opponent out of reach for a complete capture interval. See the [paired relay and patrol tests](../tactics-review/) for when the rule matters.

A version 1 tape still uses [the simulator shipped through 0.7](https://github.com/L3G5/awesome_4x_astras_take/tree/d2c3fbb/work/helm). The adapter loads `legacy-v1.wasm` only on demand, then caches the compiled module separately. Its SHA-256 is `fcd3e390ec0504cd017e7ec3383bc098115624a34c25fc09d3944824e94bc2fa`. The live check compares all three files to the shipped bytes. A [version 1 example](../../tests/fixtures/relay-v1.json) tests playback before and after a newer battle with the same starting ships and orders but a different result.

A version 2 tape uses [the simulator shipped in 0.8 to 0.14](https://github.com/L3G5/awesome_4x_astras_take/tree/7586c60/work/helm) as `legacy-v2.wasm`. Its SHA-256 is `e99c864b3a345d0517dd53037cd67399f3c26b3acadfc618393ec48d51d3fb89`. A replay or practice run uses the rules from that encounter, including its navigation behavior. The [passage checkpoint](../../tests/fixtures/passage.json) plays the previous version on demand.

Version 3 tracks actual displacement toward intermediate waypoints. If a moving hull gets stuck trying to reach a waypoint for one second, the navigator can look beyond the obstruction. Move, Advance and Regroup also share [a placement check](../placement-review/) that keeps clear slots in place and searches for a nearby opening if a projected destination overlaps a rock or another hull. An impossible formation returns an empty preview and leaves current orders in place. A valid destination doesn't guarantee an unobstructed route through other ships. See [movement measurements](../maneuver-review/) and [queued return regression](../../tests/formation.test.js).

```js
await initHelm(undefined, 1);
const archived = createBattleSync(config, 1);
```
