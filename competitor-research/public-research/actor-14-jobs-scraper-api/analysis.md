# 14. Job search

P3.6 · Apify Actor `KE649tixwpoRnZtJJ` · public build `0.1.84` · 2026-12-10

## Published functionality

Keyword, company ID, textual location, page, workplace, date, sort, seniority and string-valued Easy Apply/low-applicant filters. Public schema allows 1–100 per page.

Required fields in the input schema: none declared.

Optional fields in the input schema: `keywords`, `company_id`, `location`, `page_number`, `remote`, `sort`, `date_posted`, `experienceLevel`, `easy_apply`, `under_10_applicants`, `limit`.

- Pagination and limits. Manual page_number and limit 1–100.
- Bulk input. Single filtered query
- Output clues. README JSON illustrates status, search parameters and a results array. Its location_id examples differ from the schema’s location field.
- Output evidence. README JSON illustration. Formal result-row types and actual error and null behavior require an approved run.
- Billing. \$0.005 per published billable dataset-item event for the listed tiers. Per-result cost needs measured charges and counts.

[README](README.md) · [Input schema](input-schema.json) · [Output evidence](output-schema.json) · [OpenAPI](openapi.json) · [Pricing](pricing.json) · [Store](https://apify.com/apimaestro/linkedin-jobs-scraper-api)

## Public feedback

Apify shows 3.7/5 from 8 ratings. Sampled reviews report successful use and duplicate results across pages. [Reviews](https://apify.com/apimaestro/linkedin-jobs-scraper-api/reviews)

The Issues tab shows 17 total and 1 open. An open issue reports failures. Closed reports cite duplicate results and inconsistent filters. [Issue sources](public-feedback.json)

## Implementation feasibility

Index authorized employer ATS feeds or career listings with clear reuse rights. LinkedIn’s partner API is for posting rather than unrestricted search.

Proposed independent design. Job search index with dedupe by source ID and explicit filter semantics.

Apify reports the source files as hidden. A verified official repository or commercial reuse license was not found. The generated OpenAPI documents Actor invocation. [Source investigation](../master-report.md#source-code-availability)

## Acceptance and benchmark evidence

- Constrain by a controlled employer ID and verify filter and page behavior against its live ATS listings.
- Probe 14-B. Verify duplicate handling and exhaustion on page 2. Compare to employer ATS records, using the same query.
- Planned Tier 2 cap for 14-A is $0.02 and for 14-B is $0.01.
- Actual output completeness, independent accuracy, performance, resource usage and charges are pending the approved run.

[Input templates and invalid-input probe](benchmark-input-templates.json)
