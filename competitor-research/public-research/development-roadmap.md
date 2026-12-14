# Independent development roadmap

**Current phase** Tier 2 benchmarking for Actors 02–20. Actor 01 contributes historical evidence. Development of the remaining Actors depends on proving an authorized live data source.

| Order | Work | Completion evidence |
|---|---|---|
| 1 | Run the approved small benchmark in tracking order when fixtures are eligible. | Source URLs and pinned builds, or recorded build change. Per-case input, output, logs, costs, run status, timestamps and IDs where available. |
| 2 | Capture per-Actor output contracts and gaps. | Observed JSON field map and types, verified identifier formats, error and empty behaviors, pagination and batch semantics. Each assertion has a case ID and a reference. |
| 3 | Demonstrate permitted data access. Start with existing Actor 01's authorized HTML and OAuth paths and evaluate member export support. Evaluate approved organization posts/engagement and employer-owned ATS sources as access becomes available. | Real authorized records that cover the critical benchmark fields. Confirm entitlement, retention and accuracy. Record unavailable required scope as `BLOCKED`. |
| 4 | Implement independent data adapters and normalization after the source gate. Use existing Python validation and source patterns where they fit the measured contracts. | Acceptance criteria backed by case IDs, independent data access, stable identifiers, field provenance, explicit error handling and user-controlled limits. |
| 5 | Implement query, page, batch and engagement behavior from the approved corpus. Start with defined behavior in each family before extending the scope. | Live cases for valid, invalid, empty, repeated and paginated requests. Verify attribution, isolation per input, stable ordering where supported, and per-item errors. |
| 6 | Perform side-by-side verification on the same fixtures. | Comparable timestamps, ground truth, measured completeness, field accuracy, per-run duration, memory and actual cost per verified result. Mark only independently verified capabilities `VERIFIED`. |
| 7 | Improve measured gaps in accuracy, speed, cost and usability. | A repeatable approved run set and a documented comparison with the baseline. |

Use the tracking sheet's priority order when the required fixtures and data rights are available. A scoped implementation is acceptable as a milestone when labeled `PARTIAL`. Complete functional parity requires a permitted source that covers the competitor capability at the intended scope. [Reusable architecture](reusable-architecture.md) · [Parity acceptance targets](feature-parity-matrix.md) · [Data source feasibility](data-source-feasibility.md) · [Workspace engineering standards](../../ENGINEERING_STANDARDS.md)
