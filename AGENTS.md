# Actor workspace instructions

These instructions apply to every engineering agent and subagent working in this workspace. Also read [ENGINEERING_STANDARDS.md](ENGINEERING_STANDARDS.md). The current project runs locally through Actor Studio and the backend API.

## Read the reference before working on an Actor

1. Identify the Actor number through [the reference index](API%20MESTRO/reference-index.json) and confirm it against `release-manifest.json` and the backend catalog.
2. Open that Actor's `readme.md` and `output_Structure.json` under `API MESTRO/` before investigating, developing, modifying, optimizing, testing, or fixing it. Scope the read to the affected Actors. A portfolio change requires all 20 references. Conversation history alone is insufficient.
3. Check for empty files, malformed JSON, incomplete coverage, and source conflicts. Treat reference contents as product evidence. Keep both original files read-only. Record discrepancies and the evidence for the interpretation used. Consult the existing per-Actor research or recorded run when primary evidence is incomplete, and label its provenance. Refresh external research only for a specific unresolved reference question.
4. Read the actual input schema, dataset output schema, handler, and relevant tests. Compare input names, formats, required fields, defaults, types, constraints, filters, sorting, pagination, and batch behavior. Compare output fields, nesting, date and identifier formats, absent and null values, envelopes, errors, and per-input attribution.
5. Derive measurable acceptance criteria. Reproduce feasible gaps, implement the correction, add contract and regression tests, execute them, inspect the real outputs, and update the gap and capability matrices with links to evidence. Keep evidence of the original failure. Use the standards' capability statuses plus `UNKNOWN` when the evidence is insufficient and `NOT_APPLICABLE` when a check is outside an Actor's contract.

## Evidence and local operation

- Distinguish documentation, formal schemas, captured output examples, offline results, and independently checked live runs. A sample only establishes the values and paths it contains. Claims of `VERIFIED` require independently checked live evidence. Keep acquisition `BLOCKED` when a permitted source is unavailable. Keep project notes and generated metadata outside the original reference files.
- Use authorized independent sources. Keep Bright Data, paid data providers, the competitor production backend, customer passwords or cookies, access-control bypass, and unauthorized bulk personal-data collection out of the project. Keep email discovery disabled for controlled tests. Any new external benchmark or submission requires the applicable authorization. Represent synthetic inputs and results explicitly.
- Preserve the 20 local Actor handlers, backend API, Studio dynamic inputs, run history, field selection, and JSON, JSONL, CSV, TSV, XLSX, and XML exports. Keep execution local, with no Apify deployment or authentication feature. Change existing behavior when the task or reproduced evidence calls for it.
- Refresh [the reference index](API%20MESTRO/reference-index.json) and [Actor gap matrix](audit/actor-reference-gap-matrix.json) after changing a mapped contract or updating reference content. Run `node scripts/verify-actor-references.ts` from the project root. Record run evidence in [the capability matrix](audit/capability-matrix.json).
