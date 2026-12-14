# Deep Actor contract sprint

The audit ran all eight target Actors with rich synthetic source records. It reviewed the original 178 example-only paths and four additional paths whose smoke-fixture types differed from the examples. Before the changes, 176 of the 178 example-only paths already returned compatible values when the source supplied them. The output schemas now declare 171 additional paths among the 182 reviewed. Nested declarations describe optional fields and retain compatible source representations. [Baseline outputs](../test-results/deep-contracts/before.json) · [Final outputs](../test-results/deep-contracts/after.json) · [Path-by-path findings](../test-results/deep-contracts/adjudication.json)

| Actor | Example-only paths | Supported before the sprint | Finding |
| --- | ---: | ---: | --- |
| 09 Profile Posts | 67 | 67 | Supplied alternate date, post type, and author names needed mapping. Reshare dates and types now follow the profile-post contract. |
| 13 Post Detail | 23 | 23 | Flat posts lost supplied article, document and reshare sections. Nested detail-shaped records now resolve their own IDs, and conflicting identifiers are rejected. |
| 10 Mass Profile Posts | 18 | 18 | Shared date and type aliases now work. With an additional post, Actor 10 returns a local cursor that Actor 09 can resume with the same inputs. |
| 18 Profile Comments | 21 | 19 | Comments now retain a supplied `created_at` value. `metadata` and `metadata.pagination_token` need an upstream comment source. |
| 19 Post Engagements | 18 | 18 | An equivalent date alias is now emitted for comments and replies through the same field projection. |
| 02 Company Detail | 14 | 14 | Rich source fixtures confirmed headquarters, website, industries, specialties and count fields, including zero. |
| 05 Profile Batch | 9 | 9 | Rich source fixtures confirmed locations, education, experience duration and per-profile attribution. |
| 17 Post Reactions | 8 | 8 | A matching supplied URL in a nested post now appears in reaction metadata. A URL for a different post is omitted. |

## Regression evidence

Nine regression cases reproduced failures before their corrections. Eight cover alias handling, the Actor 13 input and output shape, and reaction metadata. The ninth proves that repeating a matching post URL cannot hide a conflicting explicit ID in a nested source record. Actor 09 uses supplied timestamps for ordering and preserves scalar, object and explicit null values in its output. The Actor 13 projection keeps its `post` envelope and media array. [Initial failed checks](../test-results/deep-contracts/tests-before.json) · [Additional failed identity check](../test-results/deep-contracts/nested-identity-before.json) · [Passing regression suite](../test-results/deep-contracts/tests-after.json)

## Reference coverage

The normalized specifications reuse the existing mappings and saved research. They record published input fields, defaults and limits, example output paths, and gaps. Actor 14 gains the field types visible in a saved Job Search fragment. Actor 15 gains a parseable Job Detail illustration from its saved README. Actor 01 uses the existing redacted runtime comparison. The originals still match all 40 recorded SHA-256 digests. Output parity is `PARTIAL` for Actors 01, 02, 05, 09, 10, 13, 14, 15, 17, 18 and 19 and `UNKNOWN` for the other nine. Complete schemas, optional-field coverage, upstream pagination and live error behavior remain unverified. [Normalized specifications](normalized-actor-contracts.json) · [Actor gap matrix](actor-reference-gap-matrix.json) · [Capability matrix](capability-matrix.json) · [Release manifest](../release-manifest.json)

## Verification

All 147 existing tests and 21 new tests passed. Coverage was 96.71% for lines and 85.01% for branches. TypeScript typecheck, standalone execution for 20 Actors and Chrome execution through all 20 Studio forms passed. Independent file readers validated 120 exports across JSON, JSONL, CSV, TSV, XLSX and XML, including output from all eight rich fixtures. [Test suite](../test-results/deep-contracts/suite.json) · [Coverage](../test-results/deep-contracts/coverage/coverage-summary.json) · [Standalone runs](../test-results/standalone-summary.json) · [Browser results](../test-results/deep-contracts/browser/browser-report.json) · [Export validation](../test-results/deep-contracts/exports/export-validation.json)

Live acquisition remains the P0 blocker for all 20 Actors. The workspace has no permitted live source configured. [Source gate](../test-results/batch-automation/live-source-gate.json)
