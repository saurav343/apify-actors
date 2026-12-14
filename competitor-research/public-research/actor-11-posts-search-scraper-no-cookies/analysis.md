# 11. Post search

P3.3 · Apify Actor `5QnEH5N71IK2mFLrP` · public build `0.1.47` · 2026-12-10

## Published functionality

Keyword, sort and date filters, company and member URNs, author attributes and manual or automatic paging. No explicit required list, so an authorized narrow query must be supplied.

Required fields in the input schema: none declared.

Optional fields in the input schema: `keyword`, `sort_type`, `page_number`, `date_filter`, `limit`, `company_urns`, `author_company_urns`, `author_industry_urns`, `author_job_title`, `member_urns`, `total_posts`.

- Pagination and limits. Manual page with limit 1–50, or automatic total_posts 1–10,000.
- Bulk input. Single query with multi-value author/company filters
- Output clues. README advertises post content, author metadata and engagement. No published dataset row example identified.
- Output evidence. README output descriptions. Formal result-row types and actual error and null behavior require an approved run.
- Billing. \$0.005 per published billable dataset-item event for the listed tiers. Per-result cost needs measured charges and counts.

[README](README.md) · [Input schema](input-schema.json) · [Output evidence](output-schema.json) · [OpenAPI](openapi.json) · [Pricing](pricing.json) · [Store](https://apify.com/apimaestro/linkedin-posts-search-scraper-no-cookies)

## Public feedback

Apify shows 4.7/5 from 36 ratings. Comments include useful monitoring workflows plus complaints about relevance and complex queries. [Reviews](https://apify.com/apimaestro/linkedin-posts-search-scraper-no-cookies/reviews)

The Issues tab shows 40 total and 0 open. Issues report unrelated results, incorrect rows for known inputs, and zero-result queries. [Issue sources](public-feedback.json)

## Implementation feasibility

Index authorized organization or member post corpora. A sitewide LinkedIn posts search feed has no confirmed permitted source.

Proposed independent design. Scoped post search index and deterministic filters.

Apify reports the source files as hidden. A verified official repository or commercial reuse license was not found. The generated OpenAPI documents Actor invocation. [Source investigation](../master-report.md#source-code-availability)

## Acceptance and benchmark evidence

- Verify a known unique phrase on test content, approved source filters, sorting and consistent page IDs.
- Probe 11-B. Run the same narrow query on page 2. Capture unique IDs or explicit exhaustion.
- Planned Tier 2 cap for 11-A is $0.02 and for 11-B is $0.01.
- Actual output completeness, independent accuracy, performance, resource usage and charges are pending the approved run.

[Input templates and invalid-input probe](benchmark-input-templates.json)
