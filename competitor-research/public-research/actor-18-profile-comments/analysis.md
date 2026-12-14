# 18. Profile comments

P4.3 · Apify Actor `7TNcROe1C2CQDO3wl` · public build `0.1.39` · 2026-12-10

## Published functionality

Batch 1–100 profiles when present. Automatic pagination to 1–3,000 comments per profile.

Required fields in the input schema: none declared.

Optional fields in the input schema: `usernames`, `limit`.

- Pagination and limits. Automatic through limit, no caller page field.
- Bulk input. Array up to 100
- Output clues. README JSON illustrates comment lists, associated posts and a pagination-token example.
- Output evidence. README JSON illustration. Formal result-row types and actual error and null behavior require an approved run.
- Billing. \$0.005 per published billable dataset-item event for the listed tiers. Per-result cost needs measured charges and counts.

[README](README.md) · [Input schema](input-schema.json) · [Output evidence](output-schema.json) · [OpenAPI](openapi.json) · [Pricing](pricing.json) · [Store](https://apify.com/apimaestro/linkedin-profile-comments)

## Public feedback

Apify shows 5.0/5 from 6 ratings. The visible written reviews give brief positive feedback. [Reviews](https://apify.com/apimaestro/linkedin-profile-comments/reviews)

The Issues tab shows 17 total and 0 open. Reports include under-collection and repeated runtime errors. [Issue sources](public-feedback.json)

## Implementation feasibility

Use scoped member exports or portability where available, retaining only approved activities and context.

Proposed independent design. Member-owned comment events with post and author provenance.

Apify reports the source files as hidden. A verified official repository or commercial reuse license was not found. The generated OpenAPI documents Actor invocation. [Source investigation](../master-report.md#source-code-availability)

## Acceptance and benchmark evidence

- Verify comment ownership, approved post linkage and timestamps. Compare an invalid limit with an empty real result.
- Probe 18-B. Send the schema-invalid limit after approval. Keep any unexpected output isolated and record accept/reject behavior.
- Planned Tier 2 cap for 18-A is $0.02 and for 18-B is $0.01.
- Actual output completeness, independent accuracy, performance, resource usage and charges are pending the approved run.

[Input templates and invalid-input probe](benchmark-input-templates.json)
