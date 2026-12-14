# 08. Batch company posts

P2.4 · Apify Actor `eUv8d0ndjClMLtT1B` · public build `0.1.28` · 2026-12-10

## Published functionality

Company slug/URL array 1–1,000, with 1–100 posts per company. No page number in the input schema.

Required fields in the input schema: `company_names`.

Optional fields in the input schema: `limit`.

- Pagination and limits. Per-company limit. No caller page field.
- Bulk input. Array up to 1,000
- Output clues. README describes post text, engagement, metadata and batch-company attribution.
- Output evidence. README output descriptions. Formal result-row types and actual error and null behavior require an approved run.
- Billing. \$0.005 per published billable dataset-item event for the listed tiers. Per-result cost needs measured charges and counts.

[README](README.md) · [Input schema](input-schema.json) · [Output evidence](output-schema.json) · [OpenAPI](openapi.json) · [Pricing](pricing.json) · [Store](https://apify.com/apimaestro/linkedin-company-posts-batch-scraper-no-cookies)

## Public feedback

Apify shows 5.0/5 from 1 ratings. One aggregate rating, with no written entry visible. [Reviews](https://apify.com/apimaestro/linkedin-company-posts-batch-scraper-no-cookies/reviews)

The Issues tab shows 3 total and 0 open. Public reports cover a pagination request, runtime errors and export errors. [Issue sources](public-feedback.json)

## Implementation feasibility

Approved organization feeds or owned post exports support a bounded set of organizations.

Proposed independent design. Multi-company post feed with per-company caps.

Apify reports the source files as hidden. A verified official repository or commercial reuse license was not found. The generated OpenAPI documents Actor invocation. [Source investigation](../master-report.md#source-code-availability)

## Acceptance and benchmark evidence

- Confirm one result per authorized company when available, stable post IDs, source attribution, and applied caps.
- Probe 08-B. Check empty company-batch validation. Unexpected output or charge is an observed failure mode.
- Planned Tier 2 cap for 08-A is $0.02 and for 08-B is $0.02.
- Actual output completeness, independent accuracy, performance, resource usage and charges are pending the approved run.

[Input templates and invalid-input probe](benchmark-input-templates.json)
