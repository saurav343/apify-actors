# Actor Studio batch automation and live source evidence

## Live acquisition

All 20 Actor HTTP endpoints returned 422 `LIVE_SOURCE_BLOCKED` when run without supplied source data. Their shared source loader requires authorized records, or caller-supplied profile HTML for Actor 01. There is no connected upstream resolver in this workspace. The probe submitted the controlled profile URL to the loopback endpoints whose input schemas accept a profile URL directly. Other endpoints used contract-only selectors and no source records. The registry has four profile URLs, one controlled fixture and three pending confirmations. No fifth URL appears in the latest brief or registry. [Per-Actor HTTP evidence](../test-results/batch-automation/live-source-gate.json) · [Fixture registry](fixtures/registry.json)

The Development tier of `/identityMe` supports a limited app-administrator pilot with member OAuth. It does not resolve an arbitrary target URL. A live pilot needs an approved app, the consenting member's grant, an approved way to bind the response to the supplied URL, and permission for the intended use and export. Live post, reaction, company, and job capabilities require sources and scoped fixtures for those entities. [Official API documentation](https://learn.microsoft.com/en-us/linkedin/consumer/integrations/verified-on-linkedin/api-reference/identity-me) · [P0 source decision](../research/data-acquisition/p0-actor-01.md)

## Batch fix

The regression originally stopped a 9,091,823-byte Profile Batch upload at Studio preflight. Actor 05 now splits oversized Studio requests by serialized UTF-8 size. The planner uses the same profile keys as the Actor and keeps linked aliases and source rows in the same request. Results merge in the submitted selector order. Lookup failures keep their Actor error codes. Selectors in a failed transport request are marked unresolved, with their own count.

Chrome uploaded the original rich synthetic dataset through Studio. It issued requests of 7,337,067 and 1,754,799 bytes, both returning HTTP 200. The downloaded JSON contained one batch result with all 1,000 matched profiles and zero failed lookups. Each record's identifier and profile value were checked against the input. Direct HTTP requests retain the 8 MiB boundary. Studio applies a 32 MiB combined input cap and rejects a linked profile group that cannot fit in one request. [Failing regression](../test-results/batch-automation/before.json) · [Three passing regressions](../test-results/batch-automation/after.json) · [Chrome result and request sizes](../test-results/batch-automation/browser.json) · [Screenshot](../test-results/batch-automation/rich-batch.png) · [JSON download](../test-results/batch-automation/rich-batch-results.json)

## Regression and dependency checks

Typecheck and 143 workspace tests passed, including the previous 140. All 20 standalone bundles ran locally and the independent parser rechecked 120 export files across six formats and 20 Actors. [Vitest](../test-results/vitest.json) · [Coverage](../test-results/coverage/coverage-summary.json) · [Standalone results](../test-results/standalone-summary.json) · [Exports](../test-results/p0-portfolio/export-validation.json)

The local HTML parser now uses parse5 directly. The Apify SDK remains in the development and standalone paths that use it. The production workspace audit reported zero advisories. The full workspace audit still reported eight moderate findings in the standalone SDK dependency chain. [Audit comparison](../test-results/batch-automation/dependencies.json)
