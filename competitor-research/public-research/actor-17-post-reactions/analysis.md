# 17. Post reactions

P4.2 · Apify Actor `J9UfswnR3Kae4O6vm` · public build `0.1.28` · 2026-12-10

## Published functionality

Post URL/ID array 1–1,000 when present. Page and reaction-type filtering. Schema limit default 100. The README parameter list cites default 50.

Required fields in the input schema: none declared.

Optional fields in the input schema: `post_urls`, `page_number`, `reaction_type`, `limit`.

- Pagination and limits. Shared page_number across batch, limit 1–100 per post.
- Bulk input. Array up to 1,000
- Output clues. README JSON illustrates reaction_type and a reactor object.
- Output evidence. README JSON illustration. Formal result-row types and actual error and null behavior require an approved run.
- Billing. \$0.005 per published billable dataset-item event for the listed tiers. Per-result cost needs measured charges and counts.

[README](README.md) · [Input schema](input-schema.json) · [Output evidence](output-schema.json) · [OpenAPI](openapi.json) · [Pricing](pricing.json) · [Store](https://apify.com/apimaestro/linkedin-post-reactions)

## Public feedback

Apify shows 5.0/5 from 4 ratings. Visible review praises names/headlines and notes encoded profile URLs. [Reviews](https://apify.com/apimaestro/linkedin-post-reactions/reviews)

The Issues tab shows 7 total and 0 open. Reports concern page limits, inconsistent profile URL format and server errors. [Issue sources](public-feedback.json)

## Implementation feasibility

Use permissioned reactions for eligible organization posts or participant-controlled exports. Access to arbitrary reactor identities is unestablished.

Proposed independent design. Scoped post engagement adapter with stable IDs and reaction normalization.

Apify reports the source files as hidden. A verified official repository or commercial reuse license was not found. The generated OpenAPI documents Actor invocation. [Source investigation](../master-report.md#source-code-availability)

## Acceptance and benchmark evidence

- Verify known reaction type and permitted reactor representation using a controlled test post.
- Probe 17-B. Compare ALL and LIKE on a controlled owned post with authorized reactors.
- Planned Tier 2 cap for 17-A is $0.02 and for 17-B is $0.01.
- Actual output completeness, independent accuracy, performance, resource usage and charges are pending the approved run.

[Input templates and invalid-input probe](benchmark-input-templates.json)
