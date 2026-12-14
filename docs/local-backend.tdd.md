# Local backend test evidence

## Failures reproduced before fixes

| Test | Failure observed | Correction verified |
|---|---|---|
| Actor catalog and run routes | The local HTTP service module was missing | All 20 Actors now accept their own input and return the expected result through the shared API |
| Cross-Actor schema and privacy regressions | Valid post timestamps, nested locations and numeric company IDs failed output validation. Normalized credential keys could survive filtering. Employee lookup missed equivalent company references. | The schemas accept the observed shapes, credential keys are removed and company references match across supported formats |
| Native Node startup | Node reported `ERR_MODULE_NOT_FOUND` on a relative TypeScript import | The normal Node entrypoint starts and Actor 05 processes a batch of 1,000 supplied profiles |

## Checks run

| Check | Result |
|---|---|
| `npm run verify` | TypeScript passed. 105 tests passed across eight files, including HTTP integration for all 20 Actors |
| `npm run test:coverage` | 92.37% statements, 83.00% branches, 98.03% functions and 95.90% lines across the shared processing engine, Actor domains and local API |
| Native Actor 05 batch | 1,000 synthetic profiles processed, 0 failures |
| `npm run build` | 20 fingerprinted standalone bundles built |
| `npm run verify:standalone` | All 20 bundles ran in separate Node processes with isolated local storage. Each produced its expected synthetic record and run summary |
| Production dependency audit | Eight moderate advisories were reported in the dependency tree |
| Docker | Docker Desktop's local engine was unavailable. Container runs are unverified |

[Vitest results](../test-results/vitest.json) · [Coverage](../test-results/coverage/coverage-summary.json) · [Standalone checks](../test-results/standalone-summary.json) · [Release manifest](../release-manifest.json) · [Synthetic fixtures](../packages/core/test/fixtures.ts)

## Live capability status

All 20 Actors are `SYNTHETIC_TEST_PASSED` for local processing. They accept supplied authorized JSON. Actor 01 also accepts supplied profile HTML. Live LinkedIn collection remains `BLOCKED` pending a permitted source with the required scope. Field accuracy, freshness, competitor parity, and sustainable live collection volume remain unverified. [Engineering standards](../ENGINEERING_STANDARDS.md) · [Data-source feasibility](../competitor-research/public-research/data-source-feasibility.md)
