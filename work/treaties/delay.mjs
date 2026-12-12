import {isolate} from './isolate.mjs'
// Private AI experiment. No change to the player's options or existing truces.
const edits={'src/campaign/rivals.js':[
  ["    if (wantsWar) {", "    // Keep earning trade income until closing the border can lead to war.\n    if (wantsWar && r.truce <= s.turn + 1) {"]
]}
await isolate(edits,dir=>import(new URL('work/treaties/sweep.mjs',dir)),'delay.patch')
