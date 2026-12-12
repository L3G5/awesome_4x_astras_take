# The third capital

> Veyr took Kharos. Now its ships are closing on Lumen. If either Lumen or Solace falls to Veyr, the war could end before our beacons align. First Light waits at Arden, two jumps from Kharos.

**Goal** — Win by turn 21.

**Optional** — Finish with Kharos under the Concord flag.

**Hint** — Open Victory to see who holds the capitals. Cancel the Veyr pact now and both sides recall visitors. War becomes possible on turn 18.

## Routes tested on 0.18.0

Start on turn 17 with Tess Arden, three active beacons, alignment at 1/5 and 563 credits.

1. **Draw Veyr away.** Diplomacy → Veyr → Cancel pact. Close and end four turns. You lose 20 credits and 4 science per turn, and Wayfarer returns to Arden. On turn 18 Veyr declares war. Its fleet heads toward Arden before resuming the campaign against the Choir. Lumen holds long enough for the Concord to win by Alignment on turn 21. Seven taps on a 390×844 emulated phone.
2. **Take Kharos.** Cancel the same pact on turn 17. End the turn once. Turn 18, Diplomacy → Veyr → Declare war → confirm. Victory → Kharos selects First Light. Jump to Nereid, Engage at Kharos, Delegate and dismiss. End three turns. The Concord wins with Kharos, and Peregrine, Sparrow and Tempest all survive. Sixteen taps total.
3. **Wait.** Veyr takes Eos, Pax and finally Lumen during turn 19. Three capitals mean immediate Dominion. Canceling the pact on turn 18 also loses in this line.

The diversion depends on the rival’s decisions. Ending a pact does not guarantee safety. The bonus provides a reason to risk a fleet while the capital is lightly defended.

## Outcome checks

Evaluate after a battle report has closed and the rival phase has resolved. Test a victory first, then time out on arrival at turn 21 if no one has won. If an action wins earlier, use its actual reason and turn.

```js
const won = s.victory?.winner === 0 && s.victory.turn <= 21
const bonus = won && s.worlds[14].owner === 0
const choirHolds = s.worlds[21].owner === 3
const veyrTookLumen = s.victory?.winner === 1 &&
  s.victory.reason === 'Dominion' && s.worlds[21].owner === 1
const fired = s.battles.some(b => b.turn >= 17)
```

Choose only the matching ending. A different result can use the normal victory text.

- Alignment win with bonus — “The beacons aligned. On Kharos, the Concord flag rose over the old Dominion yards.”
- Alignment win while the Choir holds, with no player battles — “Lumen held. Our beacons aligned without a Concord ship entering battle.”
- Veyr Dominion with Lumen — “Lumen fell. Veyr held three capitals before the last signal came through.”

## Snapshot and verification

`kharos.json` is a validated copy of `tests/fixtures/dominion.json`. It keeps every gameplay field, history from turn 14 onward, admiral deeds from turn 17 and the complete Peregrine voyage. It drops the only old battle, a turn 1 report and recording from Arden. The resulting minified save is 13,783 bytes, down from 25,934, or 2,940 instead of 4,947 bytes gzipped. Keep the empty battles array. Start a fresh clone per attempt.

Run from this directory with repository dependencies installed.

```sh
sh release.sh
node verify.mjs
TMPDIR=$PWD/dist/tmp node browser.mjs
```

`verify.mjs` replays the two wins and both losses on original and compact states. It validates and deep-compares every retained field after each command and battle transition. `evidence.json` includes API steps and turn traces. `browser.json` records touch actions through the original 0.18.0 campaign UI. The browser used fresh disposable storage for each route. The [integrated scenario](https://l3g5.github.io/awesome_4x_astras_take/#scenario=kharos) has separate [checks for preserving a campaign’s current turn and undo history](../../tests/play.spec.js).
