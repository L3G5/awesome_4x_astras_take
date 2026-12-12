# Can the player still recover?

Tested before population jobs. The two proposed patches add no save fields and charge the same costs to players and rivals. All edits ran in disposable copies. Both fixes together left all twelve aggregate profiles in the ordinary campaign trials unchanged.

## Two narrow corrections

1. **Let a surviving ark land after the last colony falls.** In 96 deliberate home-loss trials, 37 ended without a colony. Twenty reached a turn with a surviving ark and under 15 credits. The actual `stranded.json` save starts turn 19 on TENDER-8 with 0 credits, 268 alloy, four orders and Haven over habitable Carina. With no orders issued, unpaid crews leave until only Haven remains on turn 24. The Choir wins on turn 26. `fees.patch` waives the landing fee while the owner has zero colonies. The ark, order, climate and safety requirements still apply. Settling immediately loses Carina to invasion under delegation. Waiting until turn 20 makes an Academy viable, with 20 credits at the start of turn 24. Khar then wins Dominion. The waiver restores a decision without granting protection.
2. **Only replace a building when the finished project still needs its slot.** On ASTERION, Mara starts Living domes and a Laboratory on turn 1, then commissions an Exchange over the Shipyard on turn 6. Population rises from five to six as the Exchange opens on turn 8. The original code destroys the yard, leaves an empty slot and blocks frigates. `slots.patch` keeps the yard. A project finishing at five people with three full slots still replaces its target. The patch updates the beacon forecast and confirmation text. For a new growth model, use the same projection for population, work and available slots in the forecast and in turn resolution.

## Feedback worth fixing

- **Warn before losing a named crew.** In `crew.json`, turn 13 starts at 1 credit and −4 income. Ending the turn retires Peregrine, a veteran carrying the Keeper post. Detach Peregrine and Daybreak leaves instead. Show the 3-credit shortfall, the ship at risk and upkeep per new hull after benefits. Base the warning on revenue minus upkeep before any optional beacon payment. Rival actions can still change the result.
- **Show actual yields.** On ASTERION, Iris with an Academy and First Light defending it gives +9 science from an upgraded Laboratory on turn 4 and +12 credits from an upgraded Exchange on turn 9. The build cards still quote +5 and +8. A staffed building should preview its current gain, staffing requirement and the income forgone when moving workers. Mark turn counts as estimates. 204 of 3,188 completed projects beat their starting estimate. Canceling the example Exchange immediately lost four credits, four alloy and an order as advertised.
- **Avoid a forced fleet sacrifice.** A deliberate two-yard scout rush filled all 24 hull slots on turn 14, with 104 credits, 123 alloy and no ark. A replacement ark is blocked until a hull leaves. A voluntary retirement at a yard or a warning on the last free berth would help. No ordinary trial reached the cap or missed payroll, so this is lower priority.

## Checks and limits

The 192 Commander trials paired 16 seeds with four order policies from `work/balance/style.mjs` and three charter policies. Some combinations make identical choices. These scripted outcomes measure sensitivity, not human win rates. In order of default, always Foundry and always Academy, the investment script won 10/8/10, exploration 13/9/12, offensive play 3/3/4 and delegated planning 3/7/6. There is no consistent charter winner. In 244 of 3,820 player turns the full technology tree was already complete. Keep the free research switch and banked science. A manual way to reassign scientists at that point would give the stockpile a natural stopping point.

The pre-turn cash estimate differed from final cash in 744 of 3,748 resolved updates. A probe after rival actions matched cash and completed beacon counts in all 3,748. Explain changed trade and colony income in the turn report. The probe observes only actual update boundaries.

Run from the repository root with Node 22. The two saves are raw campaign states checked by the real save validator. Historical output includes source fingerprints. `current.json` and `candidate.json` are the paired runs. `survey.json` records the earlier snapshot.

```sh
# After integrating both patches
node work/economy/verify.mjs --live
node work/economy/recovery.mjs --live

# On the original pre-patch tree
node work/economy/verify.mjs
node work/economy/cases.mjs
node work/economy/recovery.mjs
node work/economy/survey.mjs 16
node work/economy/candidate.mjs 16
node work/economy/forecast.mjs 16
node work/economy/refuge.mjs 12
```

`verify.mjs` without flags regenerates the local patches and runs the 11 checks in `checks.mjs` plus five existing network tests on each version. Results are in `regressions.tap`. The Solace example uses actual play. The rival, low-balance and beacon boundary tests deliberately set up specific conditions. Only the exact historical income and growth model is expected to reproduce the saved numeric timings. Recheck those after changing jobs.
