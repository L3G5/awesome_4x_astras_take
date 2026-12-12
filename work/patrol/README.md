# The Bell Run

A ferry missing since last tide is ringing its brass bell into a relay microphone. The patrol gets three fights to bring Little June and her twenty-three passengers home. The first fight is forgiving. Which crews make it through matters immediately.

* Break the Warden watch at the single relay in The breach.
* Take shelter at Pilgrim Yard and repair up to 70 hull per survivor before fighting for two relays. Or take Captain Ivo’s frigate Rook straight through the Drift belt, where there are no relay points to win.
* Before Three currents, restore up to 95 hull and add 35 maximum shields per survivor, or call in Mica and Flint, two fresh scouts. The last fight has three relays.

## Standalone API

[patrol.js](patrol.js) exports four pure functions and `DEFAULT_SEED`. The host holds the run in memory. No function reads storage or accepts a 4X save.

| Call | Returned value |
|---|---|
| `newPatrol(seed = 'Bell-17')` | The initial ready state with six named ships |
| `patrolBattle(run)` | A fresh standard scenario with `patrol: true` and `campaign: false` |
| `afterFight(run, describeBattle(config,sim))` | A new state with the result archived and either a decision or an ending |
| `choose(run,id)` | The next ready state. Use `yard` or `escort` first, then `refit` or `pilots` |

Use the existing `recordBattle` and `describeBattle` flow. Pass each completed result once. A reset can recreate the current battle from the unchanged ready state. The patrol completion callback needs to run before the ordinary skirmish report opens.

* `run.title`, `name`, `arena`, `story` and `leg` describe the current briefing or debrief. Leg numbers begin at 1 and advance on choice. The first decision also sets `route`.
* `phase` is `ready`, `choice`, `won` or `lost`. A draw ends the run. Use `outcome` to distinguish `draw`, `defeat` and `victory`. It is null while ready.
* `choices` contains `id`, `name`, `detail` and `arena`. `reports` keeps the original survivor data and recording for each engagement. Use `playableTape` before offering a replay.
* `ships` keeps each crew’s stable UID, name, type, hull, shield capacity, kills, sorties and rank. A scar counts a battle that damaged the hull. Repair leaves that history intact. Destroyed ships have zero hull and retain `lostAt`. A ship that escaped can return if the patrol won. A contributing survivor who stayed in combat earns one rank per win, up to two, each adding 6% damage.

## What the default tests

I chose [Bell-17](default.json) after comparing [48 development seeds](dev.json). Delegating the opening costs Sandpiper. A forward line brings all six through with more hull damage. Both branches lead to a real decision.

To isolate that decision, deploy a line centered at (375, 500) before each of the first two battles and choose Rook. Kite, Old Salt, Pip and Rook reach the crossing with 79, 330, 27 and 21 hull respectively.

| Final orders from that same roster | Refit | Call pilots |
|---|---|---|
| Deploy the forward line and delegate | Victory | Defeat |
| Start in line, send Kite and Pip to opposing outer relays with Slipstream and delegate after six seconds | Defeat | Victory |

On [64 fresh seeds](validation.json), the eight scripted plans completed 3,262 battles. The table counts complete rescue runs out of 64 starts for each combination. Some runs end before reaching the last fight.

| Plan | Yard, refit | Yard, pilots | Rook, refit | Rook, pilots |
|---|---:|---:|---:|---:|
| Delegate every battle | 17 | 43 | 8 | 8 |
| Deploy a forward line | 60 | 60 | 25 | 35 |
| Escort the cruiser with Sextant | 34 | 36 | 34 | 42 |
| Mass on one flank at the harbor | 62 | 62 | 29 | 25 |
| Focus the first heavy ship early | 9 | 11 | 1 | 1 |

Every opening in this sample was won. Handled well, the yard is a relatively easy route. The belt can be punishing after an opening loss of ships. These figures compare repeatable orders, without estimating human win rates. The [order scripts](plans.mjs) use only Helm deployment, commands, abilities and delegation.

## Reproduction

```sh
node work/patrol/patrol.test.mjs
node work/patrol/trials.mjs plans=delegate,line,wedge,flank,screen,wings,tack,focus,line/line/wings
node work/patrol/trials.mjs n=48
node work/patrol/trials.mjs n=64 prefix=Breakwater
node work/patrol/browser.mjs
```

The seven tests cover all four rescue paths, damage, experience, permanent losses, escape, rejection of stale results, isolation and exact replay after rewind. A one-tick engine fixture exercises the draw branch separately from normal patrols. The [Chromium check](browser.json) runs the module directly, resolves all three engagements and rewinds the recordings. Its pre-existing campaign save stayed byte-identical and no key was added. The host screen and navigation need separate UI testing.
