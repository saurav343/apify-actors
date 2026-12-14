# 13. Post details

P3.5 · Apify Actor `d0DhjXPjkkwm4W5xK` · public build `0.1.19` · 2026-12-10

## Published functionality

Batch of post URLs or IDs, schema range 1–1,000. README examples include activity URL forms.

Required fields in the input schema: `post_urls`.

Optional fields in the input schema: none.

- Pagination and limits. None exposed
- Bulk input. Array up to 1,000
- Output clues. README JSON illustrates a post object with IDs, timestamps, media and engagement.
- Output evidence. README JSON illustration. Formal result-row types and actual error and null behavior require an approved run.
- Billing. \$0.005 per published billable dataset-item event for the listed tiers. Per-result cost needs measured charges and counts.

[README](README.md) · [Input schema](input-schema.json) · [Output evidence](output-schema.json) · [OpenAPI](openapi.json) · [Pricing](pricing.json) · [Store](https://apify.com/apimaestro/linkedin-post-detail)

## Public feedback

Apify shows 5.0/5 from 3 ratings. The visible written review praises speed and ease. [Reviews](https://apify.com/apimaestro/linkedin-post-detail/reviews)

The Issues tab shows 5 total and 0 open. Reports flag share-URN compatibility, missing reshare context and missing media. [Issue sources](public-feedback.json)

## Implementation feasibility

Use sanctioned organization or member post lookup scoped to owned and approved content.

Proposed independent design. Post-ID canonicalization with scoped detail lookup.

Apify reports the source files as hidden. A verified official repository or commercial reuse license was not found. The generated OpenAPI documents Actor invocation. [Source investigation](../master-report.md#source-code-availability)

## Acceptance and benchmark evidence

- Check both URL and numeric ID forms, attribution, media metadata and reference post IDs.
- Probe 13-B. Check empty post-batch validation.
- Planned Tier 2 cap for 13-A is $0.02 and for 13-B is $0.01.
- Actual output completeness, independent accuracy, performance, resource usage and charges are pending the approved run.

[Input templates and invalid-input probe](benchmark-input-templates.json)
