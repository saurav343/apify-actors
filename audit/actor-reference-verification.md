# API MESTRO reference audit

On 12 December 2026, the workspace contained all 20 reference folders and all 40 expected files. Thirty-two files had content. Eight folders had both a readable README and a parseable JSON output example. The raw file sizes, SHA-256 digests, and per-Actor paths are in the [reference index](../API%20MESTRO/reference-index.json).

| Finding | Folder numbers under `API MESTRO/` |
| --- | --- |
| Both files readable | 1, 3, 6, 8, 10, 11, 12, 13 |
| Empty `readme.md` | 17, 18, 19, 20 |
| Empty `output_Structure.json` | 2, 4, 9, 14 |
| README prose in `output_Structure.json` | 5, 15, 16, 17, 18, 19, 20 |
| Broken JSON fragment in `output_Structure.json` | 7 |

The folder numbers differ from the implementation numbers in 18 cases. For example, folder 1 matches Profile Posts, local Actor 09. The index matches folder contents to the saved competitor catalog using distinct README lines, then checks the competitor URL, Actor metadata, runtime handler, schemas, and test file paths. For folders with empty READMEs, the prose in the JSON-named file supplies the identity evidence. All 40 originals were read without editing them.

## Contract findings

The [gap matrix](actor-reference-gap-matrix.json) compares all 20 Actors. All documented input property names in the captured schemas are present locally. Remaining schema differences include omitted example and blank defaults, stronger identifier requirements where the source needs an explicit selector, and local normalization and deduplication of batch inputs. The matrix records constraints field by field, plus documented pagination, caps, batch modes, and output examples. The JSON examples provide observed document paths and types. Actor 01 also has a [saved redacted benchmark comparison](../test-results/profile-audit/field-comparison.json). Formal output schemas and full dataset behavior remain unverified.

Where evidence disagrees, the matrix records the conflicting sources. For example, Actor 01's README member-lookup example uses a company URL, Actor 14's README uses `location_id` while the captured input uses `location`, and Actors 16 and 17 have conflicting documented result limits or defaults. Actor 16's README and Actor 18's JSON example show upstream pagination metadata. Those cursors remain unavailable in local acquisition.

## Reproduced and fixed

| Actor | Observed failure | Verified correction |
| --- | --- | --- |
| 09 Profile Posts | Studio rejected `null` and the local API returned HTTP 400 on page one. | The first page accepts `null`. Later pages still require the matching continuation token. [Before](../test-results/reference-audit/actor-09-before.json) · [After](../test-results/reference-audit/actor-09-after.json) |
| 07 Company Employees | The dataset schema omitted fields emitted by the roster handler, including `fullname`, `public_identifier`, and `company_url`. | The API contract declares the employee projection, with existing optional declarations retained. [Before](../test-results/reference-audit/dataset-before.json) · [After](../test-results/reference-audit/dataset-after.json) |
| 15 Job Details | The results included `job_input`, which was missing from the dataset schema. | The API contract declares the original job selector. [Before](../test-results/reference-audit/dataset-before.json) · [After](../test-results/reference-audit/dataset-after.json) |
| 19 Post Engagements | The handler emitted edit and pin flags, a comment URL, statistics, and attachments without advertising them. | The API contract now lists all five. Optional values retain their source representation. [Before](../test-results/reference-audit/dataset-before.json) · [After](../test-results/reference-audit/dataset-after.json) |

TypeScript typecheck, 147 automated tests, the Studio bundle, and 20 standalone synthetic Actor runs passed. The suite recorded 96.65% line coverage and 84.43% branch coverage. Earlier evidence for all six export formats remains available. [Test report](../test-results/reference-audit/suite.json) · [Coverage](../test-results/reference-audit/coverage/coverage-summary.json) · [Standalone runs](../test-results/standalone-summary.json) · [Export verification](../test-results/p0-portfolio/export-validation.json)

Live acquisition remains `BLOCKED` for all 20 because the runtime has no permitted connected source. This audit ran against local fixtures and the saved evidence. [Per-Actor source gate](../test-results/batch-automation/live-source-gate.json)
