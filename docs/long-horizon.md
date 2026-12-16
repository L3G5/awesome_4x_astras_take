# What is still worth choosing on turn 20?

In the ASTERION exploration campaign, Mara used to pick her final skill on turn 8 and finish every technology on turn 21. With the same opening in 0.22, she took promotions on turns 1, 4, 7, 12 and 22. She won by Alignment on turn 26 with 14 technologies and a sixth promotion still ahead.

## Two decisions to try

**A fourth colony or a stronger capital.** Each fourth colony adds a shared order, as does the first 12 population across the empire. On three worlds with 11.80 population, 0.20 growth is enough to reach that first threshold. A dispatcher counts as six people for orders, so even a small colony can help fund a long expedition. A dispatcher also takes a worker who could be earning credits or finishing a ship. Open Jobs to preview the next allowance. Taking the worker off that assignment changes the forecast immediately. This turn’s budget stays fixed.

**An expedition or a trading league.** After Deep relay, Star atlas rewards exploring 10, 20 or more systems. Free ports rewards having trade partners. Finishing one closes the other. A war can erode the trade route quickly. The exploration route depends on reaching new territory. The other three branches pit light fleets against heavy hulls, new colonies against mature cities, and paired civic buildings against beacons. All paths leave the victory conditions open.

## Pacing check

Each version ran 32 campaigns across eight seeds with the same four strategies. The table counts the player's empire only. On turn 10 all 32 campaigns were still running. The median of two middle values can be fractional even though issued orders are whole numbers.

| Measure | 0.21 | 0.22 |
| --- | ---: | ---: |
| Admirals at their final promotion by turn 10 | 24/32 | 0/32 |
| Campaigns with a promotion after turn 10 | 7/32 | 27/32 |
| Campaigns that exhausted all available research | 14/32 | 0/32 |
| Median technologies completed by turn 10 | 5 | 5 |
| Median orders issued on turn 10 | 4.5 | 7 |
| Median orders issued on turn 20 | 6 | 8 |
| Campaigns still running on turn 20 | 17 | 21 |
| Median final turn | 21 | 22 |
| Concord victories | 11/32 | 11/32 |

On turn 20, the eight surviving 0.22 empires with at least five colonies received a median of nine orders and spent a median of five. Several scripts had spare orders once their preferred projects were complete. There is still room to test how much a human player values the extra capacity. Wins also shifted between strategies. The investment script won five games, up from three, while exploration won two, down from five. This small sample measures pacing and flags balance questions. It cannot establish whether every strategy feels equally rewarding.

In a separate ASTERION run we gave Solace the Growth priority on turn one and followed the investment strategy. The original colony had eight workers at turns 10 and 15. It had nine, eleven, twelve and fourteen workers by turns 10, 15, 20 and 25 in 0.22. Crowding slowed new arrivals, and the tenth and fourteenth workers each opened space for a new building.

### Reproduce the comparison

Run `node work/balance/horizon.mjs` with the project’s Node version. The [script](../work/balance/horizon.mjs) emits one JSON record per run. For the baseline, copy just that script into a separate checkout of [14e3795](https://github.com/L3G5/awesome_4x_astras_take/commit/14e37958311dabab626a1471a4e21ab0272ab8de) and run it there. Keep each checkout’s own strategy code so it can pursue the corresponding beacon prerequisites and legal skills.

The seeds are ASTERION and TIDE1 through TIDE7. Admirals rotate in roster order by seed. The four scripts prioritize investment, exploration, conquest or the game AI. They delegate combat and use default species, policies and hiring. The last line is the extra Growth run, excluded from the table. The script records orders before player actions, snapshots progress after actions and validates the campaign every turn.

## Design sources

- Soren Johnson’s [Old World notes on orders](https://www.designer-notes.com/old-world-designer-notes-1-orders/) describe how a shared pool forces a choice between activities and how unit fatigue limits concentration. Asterion keeps its jump limits. Its population thresholds follow three times the squares of 2, 3, 4 and so on. A fourth colony and a second Warden mark each contribute immediately at the next refresh.
- Johnson’s [citizens and specialists](https://www.designer-notes.com/old-world-designer-notes-6-citizens-and-specialists/) and the [Stellaris population redesign](https://steamcommunity.com/games/281990/announcements/detail/543349337891012677) informed the split between continuous population and visible jobs. The game counts hundredths for orders and Legacy, and the governor assigns whole workers. Only buildings you have built reveal the four advanced professions.
- The Stellaris team [described the difficulty of explaining overlapping leader limits](https://steamcommunity.com/games/281990/announcements/detail/3663167240775122249). Asterion has one minister seat and a second at rank four. Appointments are permanent, with one hiring cost and no upkeep. Local rule can stay in effect all game.
- [Saint Ravage’s 2016 review](https://steamcommunity.com/id/saint_ravage/recommended/281990/) describes three campaigns with distinct openings and repetitive midgame management. [Unbihexium’s population discussion](https://steamcommunity.com/app/281990/discussions/0/562547980721393725/) raises the risk of growth traits feeling compulsory. These are individual player accounts. They motivated putting new choices in lasting policies, mutually exclusive research and situational species bonuses. Terrans keep standard yields on every world.
