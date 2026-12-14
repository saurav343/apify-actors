# 20. Post reshares

P4.5 · Apify Actor `WTiV7eppiChuBc8Xq` · public build `0.1.26` · 2026-12-10

## Published functionality

Batch 1–1,000 post URLs or IDs when present. Shared page and limit 1–100 per post.

Required fields in the input schema: none declared.

Optional fields in the input schema: `post_urls`, `page_number`, `limit`.

- Pagination and limits. Manual shared page_number with a per-post limit of 1–100.
- Bulk input. Array up to 1,000
- Output clues. README describes reposts and related context. Availability of timestamps and engagement needs measurement.
- Output evidence. README output descriptions. Formal result-row types and actual error and null behavior require an approved run.
- Billing. \$0.005 per published billable dataset-item event for the listed tiers. Per-result cost needs measured charges and counts.

[README](README.md) · [Input schema](input-schema.json) · [Output evidence](output-schema.json) · [OpenAPI](openapi.json) · [Pricing](pricing.json) · [Store](https://apify.com/apimaestro/linkedin-post-reshares)

## Public feedback

Apify shows 5.0/5 from 1 ratings. One visible written review gives general praise. [Reviews](https://apify.com/apimaestro/linkedin-post-reshares/reviews)

The Issues tab shows 4 total and 0 open. Public reports cite missing reposts, timestamps and engagement metrics. [Issue sources](public-feedback.json)

## Implementation feasibility

Use organization analytics or own/opt-in reshare activity where permitted. Aggregate metrics and a complete resharer list have different source requirements.

Proposed independent design. Authorized reshare records linked to original posts and optional aggregate metrics.

Apify reports the source files as hidden. A verified official repository or commercial reuse license was not found. The generated OpenAPI documents Actor invocation. [Source investigation](../master-report.md#source-code-availability)

## Acceptance and benchmark evidence

- Check known participant reshare, relation to original post, timestamps if present, and page exhaustion.
- Probe 20-B. On the same controlled post, compare the second page or explicit exhaustion.
- Planned Tier 2 cap for 20-A is $0.02 and for 20-B is $0.01.
- Actual output completeness, independent accuracy, performance, resource usage and charges are pending the approved run.

[Input templates and invalid-input probe](benchmark-input-templates.json)
