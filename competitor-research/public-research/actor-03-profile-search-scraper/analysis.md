# 03. Profile search

P1.3 · Apify Actor `pIyH7237rHZBxoO7q` · public build `0.0.38` · 2026-12-10

## Published functionality

Search by first name, last name, location and current title. A schema allows 1–5,000 results with a default of 100. The email flag is separate.

Required fields in the input schema: none declared.

Optional fields in the input schema: `firstname`, `lastname`, `max_profiles`, `location`, `current_job_title`, `include_email`.

- Pagination and limits. No caller page field. Runtime paging remains unknown.
- Bulk input. Single filtered query
- Output clues. Search result field types and ranking remain to be measured.
- Output evidence. No published result schema or row example identified. Formal result-row types and actual error and null behavior require an approved run.
- Billing. \$0.005 per published billable dataset-item event for the listed tiers. Per-result cost needs measured charges and counts.

[README](README.md) · [Input schema](input-schema.json) · [Output evidence](output-schema.json) · [OpenAPI](openapi.json) · [Pricing](pricing.json) · [Store](https://apify.com/apimaestro/linkedin-profile-search-scraper)

## Public feedback

Apify shows 4.9/5 from 4 ratings. Initial written reviews include both successful and unsuccessful experiences. [Reviews](https://apify.com/apimaestro/linkedin-profile-search-scraper/reviews)

The Issues tab shows 10 total and 0 open. Reports include no results, stalled runs, and a limit below the requested volume. [Issue sources](public-feedback.json)

## Implementation feasibility

Use a consented member directory with exact name, location and title indexing. Broad LinkedIn people search has no confirmed permitted feed.

Proposed independent design. Search index over consented member records.

Apify reports the source files as hidden. A verified official repository or commercial reuse license was not found. The generated OpenAPI documents Actor invocation. [Source investigation](../master-report.md#source-code-availability)

## Acceptance and benchmark evidence

- Check a uniquely named consented target and explicit title/location constraints. Compare returned identity to the approved record.
- Probe 03-B. Test exact authorized name, title and location with a one-result cap. Compare identity and filter behavior with A.
- Planned Tier 2 cap for 03-A is $0.02 and for 03-B is $0.01.
- Actual output completeness, independent accuracy, performance, resource usage and charges are pending the approved run.

[Input templates and invalid-input probe](benchmark-input-templates.json)
