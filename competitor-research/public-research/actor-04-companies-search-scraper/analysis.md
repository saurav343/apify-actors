# 04. Company search

P1.4 · Apify Actor `QwLfX9hYQXhA84LY3` · public build `0.1.14` · 2026-12-10

## Published functionality

Keyword required. Optional location IDs and industry IDs are comma-separated strings. Company-size filters use documented range labels.

Required fields in the input schema: `keyword`.

Optional fields in the input schema: `page_number`, `location_ids`, `industry_ids`, `company_sizes`, `limit`.

- Pagination and limits. Manual page_number. limit 1–50, default 50.
- Bulk input. Single query with multi-value filters
- Output clues. README advertises company matches. No published row schema or structured output example identified.
- Output evidence. No published result schema or row example identified. Formal result-row types and actual error and null behavior require an approved run.
- Billing. \$0.005 per published billable dataset-item event for the listed tiers. Per-result cost needs measured charges and counts.

[README](README.md) · [Input schema](input-schema.json) · [Output evidence](output-schema.json) · [OpenAPI](openapi.json) · [Pricing](pricing.json) · [Store](https://apify.com/apimaestro/linkedin-companies-search-scraper)

## Public feedback

Apify shows 5.0/5 from 6 ratings. One visible written review discusses the cost of obtaining additional detail. [Reviews](https://apify.com/apimaestro/linkedin-companies-search-scraper/reviews)

The Issues tab shows 9 total and 0 open. Reports flag upstream response parsing, empty-result charges and the per-page ceiling. [Issue sources](public-feedback.json)

## Implementation feasibility

Search a company corpus from appropriately licensed registries, sanctioned company directories, or first-party organization data. LinkedIn-specific completeness and stable IDs remain conditional.

Proposed independent design. Organization search index with source ID mapping.

Apify reports the source files as hidden. A verified official repository or commercial reuse license was not found. The generated OpenAPI documents Actor invocation. [Source investigation](../master-report.md#source-code-availability)

## Acceptance and benchmark evidence

- Compare result membership and filter values against the authorized company set. Check page progression and dedupe by organization ID.
- Probe 04-B. Use only an approved narrow query. Compare page 2 identity, rank, and end-of-results behavior with page 1.
- Planned Tier 2 cap for 04-A is $0.02 and for 04-B is $0.01.
- Actual output completeness, independent accuracy, performance, resource usage and charges are pending the approved run.

[Input templates and invalid-input probe](benchmark-input-templates.json)
