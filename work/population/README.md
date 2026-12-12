# Population and colony priorities

The initial model is preserved in [the balance study](../jobs-balance/original.js). The same source served as the baseline for the production [workforce rules](../../src/campaign/workforce.js). The [employment preview](../../src/campaign/employment.js) estimates the immediate return and checks which technology finishes before construction and growth. Later decisions and future research can change longer forecasts.

A governor assigns every worker. Manual assignments record a count for each specialist. Unassigned people work as clerks. This keeps a plan intact as new people arrive, and prevents the colony from retaining positions in a building that has been replaced. A new owner takes over with a balanced workforce. A choice costs no orders and produces income only at the turn change.

## Try it

- Start a campaign, select Solace and press **J**. Growth changes the first arrival from five turns to two. Assigning the two clerks to growth manually keeps a researcher at work while cutting income further.
- Load [the third beacon example](../../tests/fixtures/pressure.json) and compare beacons in Colonies. Choose Construction in Iris's Jobs panel. The estimate falls from three turns to two and Iris rises to the top of the comparison.
- Load [the crew example](../economy/crew.json). The upkeep warning identifies Peregrine. On Solace, assigning everyone to Credits makes payroll. Moving one clerk back to research preserves science as well.
- The [job tests](../../tests/jobs.test.js) check 11,520 combinations of population, priority, charter and buildings, plus assignments under growth, replacement, payroll and research. [Browser checks](../../tests/strategic.spec.js) repeat the decisions on a touch layout and check saved games, cancellation and undo.
