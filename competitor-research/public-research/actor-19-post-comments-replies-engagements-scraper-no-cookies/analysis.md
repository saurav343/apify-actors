# 19. Post comments and engagements

P4.4 · Apify Actor `2XnpwxfhSW1fAWElp` · public build `0.1.53` · 2026-12-10

## Published functionality

Batch 1–500 numeric IDs or post URLs. Comments, replies and engagement metadata advertised. Page, sort and 1–100 comments per post.

Required fields in the input schema: `postIds`.

Optional fields in the input schema: `page_number`, `sortOrder`, `limit`.

- Pagination and limits. Manual page_number and limit 1–100 per post.
- Bulk input. Array up to 500
- Output clues. README JSON illustrates comment IDs, timestamps, parent_comment_id on reply examples and engagement counters.
- Output evidence. README JSON illustrations. Formal result-row types and actual error and null behavior require an approved run.
- Billing. \$0.005 per published billable dataset-item event for the listed tiers. Per-result cost needs measured charges and counts.

[README](README.md) · [Input schema](input-schema.json) · [Output evidence](output-schema.json) · [OpenAPI](openapi.json) · [Pricing](pricing.json) · [Store](https://apify.com/apimaestro/linkedin-post-comments-replies-engagements-scraper-no-cookies)

## Public feedback

Apify shows 5.0/5 from 7 ratings. Comments are positive overall with a request for more comments per call. [Reviews](https://apify.com/apimaestro/linkedin-post-comments-replies-engagements-scraper-no-cookies/reviews)

The Issues tab shows 21 total and 0 open. Reports raise missing replies, rate limits and failed posts. [Issue sources](public-feedback.json)

## Implementation feasibility

Use approved Community Management comments on controlled posts or consented activity exports. Verify which reply and reaction fields are accessible.

Proposed independent design. Post comment tree with parent-ID validation and separate engagement counts.

Apify reports the source files as hidden. A verified official repository or commercial reuse license was not found. The generated OpenAPI documents Actor invocation. [Source investigation](../master-report.md#source-code-availability)

## Acceptance and benchmark evidence

- Check known comment and reply linkage on a controlled post, sort ordering, duplicates, nesting and actual charged item count.
- Probe 19-B. Compare sorts using a controlled thread with a known reply and consenting participants. Inspect whether a nested reply consumes an extra event.
- Planned Tier 2 cap for 19-A is $0.02 and for 19-B is $0.01.
- Actual output completeness, independent accuracy, performance, resource usage and charges are pending the approved run.

[Input templates and invalid-input probe](benchmark-input-templates.json)
