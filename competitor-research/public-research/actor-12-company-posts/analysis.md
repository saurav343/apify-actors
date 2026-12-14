# 12. Company posts

P3.4 · Apify Actor `mrThmKLmkxJPehxCg` · public build `0.1.56` · 2026-12-10

## Published functionality

Single company name or URL. Recent/top sort, manual page and a published limit of 1–100.

Required fields in the input schema: `company_name`.

Optional fields in the input schema: `page_number`, `limit`, `sort`.

- Pagination and limits. Manual page_number and limit 1–100.
- Bulk input. Single company
- Output clues. README advertises company posts, engagement and post metadata without a typed row schema.
- Output evidence. README output descriptions. Formal result-row types and actual error and null behavior require an approved run.
- Billing. \$0.005 per published billable dataset-item event for the listed tiers. Per-result cost needs measured charges and counts.

[README](README.md) · [Input schema](input-schema.json) · [Output evidence](output-schema.json) · [OpenAPI](openapi.json) · [Pricing](pricing.json) · [Store](https://apify.com/apimaestro/linkedin-company-posts)

## Public feedback

Apify shows 4.3/5 from 18 ratings. Positive reviews include a request to retrieve more than 100 posts. [Reviews](https://apify.com/apimaestro/linkedin-company-posts/reviews)

The Issues tab shows 40 total and 1 open. An open request asks for co-authors. Closed reports mention later-page exhaustion and missing attachment data. [Issue sources](public-feedback.json)

## Implementation feasibility

Approved Community Management access to authorized organizations, with an owned content export for cross-checking.

Proposed independent design. Organization post feed and page/sort adapter.

Apify reports the source files as hidden. A verified official repository or commercial reuse license was not found. The generated OpenAPI documents Actor invocation. [Source investigation](../master-report.md#source-code-availability)

## Acceptance and benchmark evidence

- Verify organization author, selected sort, unique pages, and normalized media and engagement fields.
- Probe 12-B. Compare page 2 results and sort order with page 1 for the same authorized company.
- Planned Tier 2 cap for 12-A is $0.02 and for 12-B is $0.01.
- Actual output completeness, independent accuracy, performance, resource usage and charges are pending the approved run.

[Input templates and invalid-input probe](benchmark-input-templates.json)
