# Reusable architecture for the 20 Actor contracts

**Status** Design proposal. The only measured competitor result structure comes from Actor 01’s historical sample. The shared components below are acceptance targets for future implementation after its authorized source is proven. [Actor 01 observed schema](actor-01-profile-detail/observed-output-schema.json) · [Parity matrix](feature-parity-matrix.md)

| Component | Applies to | Contract and acceptance test |
|---|---|---|
| Input and identifier validation | All 20 Actors | Preserve supported URL, slug and ID forms documented for that Actor. Normalize them to a typed source identifier while retaining the submitted identity for attribution. Report syntax errors separately from absent records. Verify one valid and one invalid input using each applicable schema. |
| Source adapter and provenance | Every data family | Each adapter returns source identity, authorized data scope, observed time, response status, and the allowed record fields. Only enable an adapter when the required fields and reuse rights are demonstrated on real records. |
| Batch execution | Profile sections, company details and posts, post details and engagements, job details | Preserve per-input association and bounded concurrency. Each input has its own success or error record. Verify a small batch containing distinct authorized entities and check duplicates and failure isolation. |
| Search and pagination | Profile and company search, employee roster, posts, jobs and engagements | Keep separate handling for page numbers, opaque tokens and automatic totals where documented. Scope and bound results inside the source adapter. Verify stable identifiers, filter membership, page overlap and exhaustion against an approved fixture. |
| JSON normalization | All 20 Actors | Preserve typed identifiers as strings where needed, missing versus null, empty arrays, nested media and relationships and a per-field source when available. Validate results against observed contracts and independently checked values. |
| Benchmark and usage accounting | All 20 Actors | Keep evidence by case ID with actual input, output structure, run telemetry and reconciled charges. Track the dataset-row count apart from nested logical item count. Compare cost and latency on like-for-like inputs. |

## Dependency order

1. Establish an authorized source and field coverage for one family of Actors.
2. Confirm that family’s input and observed output contracts with the corresponding benchmark cases.
3. Reuse shared validation and normalization from Actor 01 where contracts align. Add family-specific pagination, batches or relationship mapping only where observed cases require them.
4. Run side-by-side accuracy, cost and performance comparisons against the same authorized data and record independent evidence before any `VERIFIED` status.

General profile lookup and roster access remain blocked at the requested scope. A verified authorized source covering the intended fields is the prerequisite for implementing the remaining Actors. [Source feasibility](data-source-feasibility.md) · [Development roadmap](development-roadmap.md)
