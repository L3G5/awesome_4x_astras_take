# Campaign saves

Pass the parsed version 1 campaign to [check.js](check.js) before replacing the running game. The checks are synchronous and require neither a browser nor an initialized tactical engine.

```js
import { assertCampaign, validateCampaign } from './work/saves/check.js'

const candidate = JSON.parse(savedText)
const campaign = assertCampaign(candidate)
```

Use `assertCampaign(value)` for loading. It returns the supplied object unchanged or throws an `Error` with a player-facing explanation. Handle JSON syntax errors separately. Use `validateCampaign(value)` for a boolean check when inspecting an autosave. Additional fields and Unicode names pass through unchanged.

The checks cover map connectivity, IDs, resources, construction, diplomacy, the admiral, history and the active phase. A pending battle must reference the fleets currently in orbit. A defending colony can supply its entire garrison with no local fleet. A report stores a historical snapshot, including negative guard IDs and ships that have since disappeared. A pending campaign stores the battle's initial setup. Resuming it reconstructs the starting encounter.

Run `node --test work/saves/check.test.js` from the repository root. The tests use the local WebAssembly engine and compare three uninterrupted games with copies reloaded after every command, pending engagement and report. They also exercise manual withdrawal, garrison defense, multiple endings, extended saves and invalid records. Validation checks whether a save has a usable structure. It cannot establish the history of every move that produced it.
## Local slots

[slots.js](slots.js) stores three additional copies in the `campaigns` store of the `asterion-broken-tide` IndexedDB database. Each one holds a user label, a revision and the complete campaign. Saving and deleting verify the previously displayed revision in the same transaction as the write. The UI waits for the transaction to commit. A damaged entry can be replaced or deleted independently. A load takes a copy, so later turns cannot change the saved checkpoint. The browser can clear both forms of storage. Keep a JSON export for a permanent backup.

[autosave.js](autosave.js) preserves the existing `tide.campaign` localStorage key. An older tab checks the raw previous save before writing and pauses when it sees a newer turn. Saved campaigns → Review autosave compares the two snapshots and allows an export or a deliberate overwrite. The overwrite checks the version shown in this review. localStorage gives no atomic guarantee for truly simultaneous writes. Play a campaign in one tab.

The [browser checks](../../tests/play.spec.js) cover a changed admiral, jobs, a pending tactical battle, named copies, download and reimport, replacement, deletion, browser storage denial and two tabs acting on stale data.
