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
