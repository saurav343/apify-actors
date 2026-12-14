# Profile and cross-Actor audit

## Authorization and acquisition

The registry records one prior controlled authorization and three pending confirmations. The four selectors were checked locally for URL/username equivalence and the fail-closed response when the authorized source is missing. The linked tests used synthetic data. No requests were sent to LinkedIn or Apify. Live acquisition remains `BLOCKED`. [Fixture registry](fixtures/registry.json) · [Acquisition feasibility](../competitor-research/public-research/data-source-feasibility.md)

## Processing regressions

| Check | Before | After |
|---|---|---|
| Profile identity | Dotted profile URLs failed Studio validation. Scheme-less URL records could lose their only identity during projection. | Studio and profile handlers use shared parsing. Equivalent mobile, encoded, dotted and bare selectors reach the same record. |
| Batch attribution | A conflicting secondary alias could abort the batch. Source order could select a conflicting record. | Conflicts produce per-item errors. Exact duplicate records deduplicate, and different aliases for a matched profile link to the first result in Actor 05. The results and failure maps distinguish URN selectors from slugs. |
| Search contract | Flat output was undeclared. Accent, postal code and secondary job title cases were missed. | Output schema matches the emitted fields. The checked Latin names, location fields and explicit current roles match locally. |
| Supplied HTML | Structured sections were omitted, and some mobile URLs, encoded identifiers and fallbacks failed. | The tested address, employment, education, skills, certification and language fields are projected from supplied JSON-LD. No dates or sections are inferred from missing input. |
| Email authorization | A root permission flag could override explicit nested denial. | Nested denial takes precedence and supplied authorized addresses are trimmed before validation. |
| Studio partial status | The UI displayed `Succeeded` whenever the batch request returned HTTP 200. | A mixed batch displays `Partial`. An all-failed batch displays `Failed`. Returned rows and logs remain accessible. |

The profile suite reproduced five failing regression groups. The Studio test reproduced the sixth. The updated targeted suites and the 140-test workspace suite passed. The measured coverage scope reached 96.67% lines and 84.11% branches. [Processing before](../test-results/profile-audit/before.json) · [Studio before](../test-results/profile-audit/studio-before.json) · [After](../test-results/profile-audit/after.json) · [Coverage](../test-results/coverage/coverage-summary.json) · [Partial batch screenshot](../test-results/actor-studio/partial-batch.png)

## Cross-Actor and competitor comparison

All 20 handlers returned the expected fixture output. The linked scenario reused a synthetic profile through Actors 01, 03, 05, 06, 09, 10, 16 and 18, then passed the explicit synthetic post ID to 13, 17 and 19. Separate synthetic inputs covered company and job cases. [Measurements and cross-Actor checks](../test-results/profile-audit/cross-actor.json) · [Actual synthetic results](../test-results/profile-audit/synthetic-results.json)

Actor 01 matched the six top-level sections in the saved redacted competitor output. Of 82 compared structural paths, 81 shared a type after interpreting the saved redaction markers. The remaining path is email, which was disabled in the local run. This establishes structural overlap for those samples. Mapping of live values, search semantics and portfolio-wide competitor parity remain unverified. [Field comparison](../test-results/profile-audit/field-comparison.json) · [Updated capability matrix](capability-matrix.json)

## Load and exports

Across 12 measured runs with 1,000 small synthetic profiles each, Actor 05 processed every profile with zero failed lookups. Handler timing was 12.99 ms median and 15.52 ms p95. Peak RSS for the whole audit Node process was about 132 MiB. A separate rich 1,000-profile input hit the 8 MiB limit and returned `DATA_LIMIT`. [Raw timings and RSS](../test-results/profile-audit/cross-actor.json)

The six Chrome downloads were independently parsed for counts, field values, nesting, Unicode, quotes/newlines, and exact preservation of a 19-digit string identifier. The batch has one dataset row containing two profiles. Excel puts the two profiles in a linked worksheet. [Export validation](../test-results/profile-audit/export-validation.json) · [JSON](../test-results/actor-studio/05-profile-batch-results.json) · [JSONL](../test-results/actor-studio/05-profile-batch-results.jsonl) · [CSV](../test-results/actor-studio/05-profile-batch-results.csv) · [TSV](../test-results/actor-studio/05-profile-batch-results.tsv) · [XLSX](../test-results/actor-studio/05-profile-batch-results.xlsx) · [XML](../test-results/actor-studio/05-profile-batch-results.xml)

```powershell
npm run verify
npm run test:coverage
npm run test:studio:browser
node scripts/profile-audit.ts
python scripts/verify-audit-exports.py
```
